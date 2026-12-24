"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { money, peso, rate } from "@/lib/calc";
import type { Draft } from "@/lib/draft";
import { hasOwnName, partQuestion, startPaper } from "@/lib/editor";
import { CATEGORY_ORDER, FILTER_LABEL } from "@/lib/library";
import { pickerItems, searchItems, sizeCounts, typeCounts, usedLately, type PickerItem, type PickerType } from "@/lib/picker";
import { materialUnitPrice, newComponentPart, newMachinePart, norm, partCost, partUnitOf, pickComponentMaterial } from "@/lib/recipe";
import { groupOf, SIZE_GROUPS } from "@/lib/sizes";
import { isSheet, MACHINE_KIND_LABEL, unitOf, type Category, type Machine, type Material, type MaterialToPrice, type Part, type Product } from "@/lib/types";
import { isCounted, UNIT_INFO } from "@/lib/units";
import { useReady } from "../AppProvider";
import { MachineForm, MaterialForm } from "../forms";
import { Icon } from "../icons";
import { Picture } from "../scene/Drawing";
import { Chip, Sheet, Stepper, Swatch } from "../ui";
import "./MaterialsStep.css";
import { PartSheet } from "./PartSheets";
import { fitsPart, needsAnother, partAmount, PartLine, partTitle, PickedSheet } from "./PickedSheet";

const TYPES: PickerType[] = [...CATEGORY_ORDER, "machines"];

type Open =
  | { show: "part"; part: Part; isNew: boolean }
  /** One material used for several parts: which of them? */
  | { show: "which"; id: string; name: string }
  | { show: "material"; title: string; initial: Partial<Material> }
  | { show: "machine"; name: string };

/** The product with this part in it: in its own place when it is there already, else at the end. */
const withPart = (p: Product, part: Part): Product => ({
  ...p,
  parts: p.parts.some((x) => x.key === part.key) ? p.parts.map((x) => (x.key === part.key ? part : x)) : [...p.parts, part],
});

/** What a part is made of or runs on. */
const itemOf = (part: Part | undefined) => part && (part.kind === "machine" ? part.machine_id : part.material_id);

/** Step 2: every paper, item and machine, tapped to pick. */
export function MaterialsStep({
  draft,
  update,
  say,
  toast,
  openPart,
  onPartOpened,
  listOpen,
  onListClose,
}: {
  draft: Draft;
  update: (fn: (p: Product) => Product) => void;
  /** From useToast. */
  say: (text: string, undo?: () => void, onGone?: () => void) => void;
  toast: React.ReactNode;
  /** The key of a part to open, from another step. */
  openPart?: string | null;
  onPartOpened: () => void;
  listOpen: boolean;
  /** stay: it closed to go on with something here. */
  onListClose: (stay?: boolean) => void;
}) {
  const { library, products, reload } = useReady();
  const product = draft.product;
  const [query, setQuery] = useState("");
  const [type, setType] = useState<PickerType | "all">("all");
  const [size, setSize] = useState<string | null>(null);
  const [open, setOpen] = useState<Open | null>(null);
  /** The picked list, opened from here for a part that has no material yet. */
  const [listHere, setListHere] = useState(false);
  /** Her copy of the part that the next tap picks a material for. */
  const [picking, setPicking] = useState<Part | null>(null);
  // Not for a part taken off meanwhile: picking for it would bring it back.
  const target = picking && product.parts.some((x) => x.key === picking.key) ? picking : null;
  const targetKind = target?.kind;

  // ---------- what the list shows ----------
  const items = useMemo(() => {
    const all = pickerItems(library);
    if (!targetKind) return all;
    return all.filter((i) => {
      const m = i.material ?? i.toPrice;
      return m ? fitsPart({ kind: targetKind } as Part, m) : targetKind === "machine";
    });
  }, [library, targetKind]);
  const lately = useMemo(() => usedLately(products, items), [products, items]);
  const found = useMemo(() => searchItems(items, query), [items, query]);
  const counts = typeCounts(found);
  const types = target ? TYPES.filter((t) => items.some((i) => i.type === t)) : TYPES;
  // Every size she has, so a pill stays where it is while she searches.
  const sizes = useMemo(() => sizeCounts(items), [items]);
  const foundSizes = new Map(sizeCounts(found).map((s) => [s.size.toLowerCase(), s.count]));
  const sizeOn = type === "paper" && sizes.some((s) => s.size.toLowerCase() === size) ? size : null;
  const shown = found.filter((i) => (type === "all" || i.type === type) && (!sizeOn || i.size?.toLowerCase() === sizeOn));
  const typed = query.trim();

  const partsOf = (id: string) => product.parts.filter((x) => itemOf(x) === id);
  const questions = useMemo(() => new Map(product.parts.map((x) => [x.key, partQuestion(product, library, x.key)])), [product, library]);

  // ---------- the bar on top, and the scroll ----------
  const root = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const measure = () => root.current?.style.setProperty("--bar-h", `${bar.current!.offsetHeight}px`);
  useEffect(() => {
    const resized = new ResizeObserver(measure);
    resized.observe(bar.current!);
    return () => resized.disconnect();
  }, []);
  // Another search or pill: its first row comes into view, unless the list's start already is.
  useEffect(() => {
    // The size pills may just have come or gone, and the scroll below counts on the bar's height.
    measure();
    for (const on of bar.current!.querySelectorAll('[aria-pressed="true"]')) on.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (list.current!.getBoundingClientRect().top < bar.current!.getBoundingClientRect().bottom) list.current!.scrollIntoView({ block: "start" });
  }, [query, type, size]);

  // ---------- changes to the product ----------
  /** What was just removed, while its Undo is on screen. */
  const undoable = useRef<string | null>(null);
  /** When the rows last moved: a quick second tap would land on what slid under her finger. */
  const movedAt = useRef(0);
  const tooSoon = () => Date.now() - movedAt.current < 400;

  function put(part: Part) {
    update((p) => withPart(p, part));
    const id = itemOf(part);
    // Picked again: Undo would now give her two of it, so this message takes its place.
    if (id && id === undoable.current && id !== itemOf(product.parts.find((x) => x.key === part.key))) say(`${partTitle(part, library)} is picked again.`);
  }

  function remove(key: string) {
    if (tooSoon()) return;
    const at = product.parts.findIndex((x) => x.key === key);
    const gone = product.parts[at];
    if (!gone) return;
    movedAt.current = Date.now();
    const id = itemOf(gone);
    const before = new Set(product.parts.map((x) => x.key));
    update((p) => ({ ...p, parts: p.parts.filter((x) => x.key !== key) }));
    say(
      `${partTitle(gone, library)} removed.`,
      () => {
        undoable.current = null;
        movedAt.current = 0;
        update((p) =>
          // Also when it was picked again after a visit to another step, which forgets undoable.
          p.parts.some((x) => x.key === key || (id && itemOf(x) === id && !before.has(x.key)))
            ? p
            : { ...p, parts: [...p.parts.slice(0, at), gone, ...p.parts.slice(at)] },
        );
        // She was about to add it again: with the old one back, that would make two.
        setOpen((o) => (o?.show === "part" && o.isNew && itemOf(o.part) === id ? null : o));
      },
      () => {
        undoable.current = null;
      },
    );
    // After say, which ends the message before this one.
    undoable.current = id ?? null;
  }

  const setCount = (key: string, quantity: number) =>
    update((p) => ({
      ...p,
      parts: p.parts.map((x) => (x.key === key ? { ...x, quantity, ai_fields: x.ai_fields.filter((f) => f !== "quantity") } : x)),
    }));

  // ---------- picking ----------
  /** Puts a material in the place of the part's own. True when its sheet opens; the product changes only on Done there. */
  function fill(part: Part, m: Material): boolean {
    if (part.kind === "component") {
      const next = pickComponentMaterial(part, m);
      // Only a count: how much of a roll or bottle the AI guessed is for her to see first.
      if (next.quantity != null && isCounted(unitOf(m))) {
        put(next);
        movedAt.current = Date.now();
        setPicking(null);
        setOpen(null);
        say(`${m.name} picked.`);
        return false;
      }
      setOpen({ show: "part", part: next, isNew: false });
      return true;
    }
    const old = library.materials.find((x) => x.id === part.material_id);
    const label = hasOwnName(part, old) ? part.label : m.name;
    setOpen({ show: "part", part: { ...part, material_id: m.id, label, ai_fields: part.ai_fields.filter((f) => f !== "material_id") }, isNew: false });
    return true;
  }

  function pickMaterial(m: Material) {
    if (target) {
      if (fitsPart(target, m)) return void fill(target, m);
      // Only a material just added or priced can be of another kind: the list shows none.
      setOpen(null);
      return say(`${m.name} is saved, but it cannot be used for this part. Pick another.`);
    }
    if (openUsed(m)) return;
    if (isSheet(m)) setOpen({ show: "part", part: startPaper(m, product, products, library), isNew: true });
    else if (!isCounted(unitOf(m))) setOpen({ show: "part", part: newComponentPart(m), isNew: true });
    else {
      put(newComponentPart(m));
      setOpen(null);
    }
  }

  function pickMachine(m: Machine) {
    if (target?.kind === "machine") return setOpen({ show: "part", part: { ...target, machine_id: m.id, label: m.name }, isNew: false });
    if (!openUsed(m)) setOpen({ show: "part", part: newMachinePart(m), isNew: true });
  }

  /** Already on the product: opens that part, or asks which one. */
  function openUsed({ id, name }: { id: string; name: string }): boolean {
    const used = partsOf(id);
    if (used.length === 0) return false;
    setOpen(used.length === 1 ? { show: "part", part: used[0], isNew: false } : { show: "which", id, name });
    return true;
  }

  const addPrice = (m: MaterialToPrice) => setOpen({ show: "material", title: `Add a price · ${m.name}`, initial: m });

  function tap(i: PickerItem) {
    if (tooSoon()) return;
    if (i.material) pickMaterial(i.material);
    else if (i.machine) pickMachine(i.machine);
    else addPrice(i.toPrice!);
  }

  function pickAnotherFor(part: Part) {
    setPicking(part);
    setOpen(null);
    setQuery("");
    setType(part.kind === "machine" ? "machines" : "all");
    setSize(null);
  }

  /** Once it is saved she goes straight on to using it, unless she closed the form meanwhile. */
  const [saved, setSaved] = useState<{ item: Material | Machine; form: Open | null } | null>(null);
  const onSaved = async (item: Material | Machine) => {
    await reload();
    setSaved({ item, form: open });
  };
  // In an effect, to see the reloaded library.
  useEffect(() => {
    if (!saved) return;
    setSaved(null);
    if (open !== saved.form) return;
    const { item } = saved;
    if (![...library.materials, ...library.machines].some((x) => x.id === item.id)) {
      setOpen(null);
      say(`${item.name} is saved. Open this page again to use it.`);
    } else if ("kind" in item) pickMachine(item);
    else pickMaterial(item);
  }, [saved]);

  function addMaterial(name: string, category?: Category) {
    // Already on her list without a price: a new one would overwrite its kind, size and unit.
    const waiting = library.toPrice?.find((m) => norm(m.name) === norm(name));
    if (waiting) return addPrice(waiting);
    // A new paper starts at the size shown, else at the product's when that is a size paper comes in.
    const ofPill = sizes.find((s) => s.size.toLowerCase() === sizeOn)?.size;
    const ofProduct = groupOf(product.size, SIZE_GROUPS.paper) ? product.size : null;
    setOpen({ show: "material", title: "New material", initial: { name, category, paper_size: category === "paper" ? (ofPill ?? ofProduct) : null } });
  }

  // ---------- the picked list ----------
  const closeList = (stay?: boolean) => {
    setListHere(false);
    onListClose(stay);
  };

  useEffect(() => {
    if (!openPart) return;
    const part = product.parts.find((x) => x.key === openPart);
    if (part) {
      setPicking(null);
      if (needsAnother(part, library)) {
        setOpen(null);
        setListHere(true);
      } else setOpen({ show: "part", part, isNew: false });
    }
    onPartOpened();
    // Only when another step asks for a part.
  }, [openPart]);

  const known = new Set(library.materials.map((m) => norm(m.name)));
  const dropped = (draft.meta.dropped ?? []).filter((n) => !known.has(norm(n)));
  const noun = type === "machines" || target?.kind === "machine" ? "machine" : "material";

  const row = (i: PickerItem) => (
    <Row
      key={i.id}
      item={i}
      // While picking for a part, a row says only what it is: a tap picks it, whatever it is used for.
      parts={target ? [] : partsOf(i.id)}
      questions={questions}
      onTap={() => tap(i)}
      onCount={setCount}
      onRemove={remove}
    />
  );
  const section = (key: PickerType | "lately", title: string, rows: PickerItem[]) =>
    rows.length > 0 && (
      <section key={key} aria-label={title}>
        <h2 className="mat-head">
          {key !== "lately" && <Swatch kind={key} size="md" />}
          {title}
        </h2>
        <ul>{rows.map(row)}</ul>
      </section>
    );

  return (
    <div className="mat-step" ref={root}>
      {(draft.meta.source === "ai" || draft.meta.templateMatch) && (
        <div className="ai-legend" aria-label="Legend">
          <span><i className="k-ai" />AI filled this in</span>
          <span><i className="k-ask" />Needs your answer</span>
        </div>
      )}
      {dropped.length > 0 && (
        <div className="notice ai" data-testid="dropped">
          <span>The AI also saw these, which are not in your materials yet. Tap one to add it.</span>
          <div className="chips">
            {dropped.map((n) => (
              <Chip key={n} add onClick={() => addMaterial(n)}>
                + {n}
              </Chip>
            ))}
          </div>
        </div>
      )}

      <div className="mat-bar" ref={bar}>
        {target && (
          <div className="ask mat-picking" role="status" data-testid="picking">
            <span>
              Pick {target.kind === "printed" ? "the paper" : target.kind === "machine" ? "the machine" : "the material"} for “{partTitle(target, library)}”
            </span>
            <button type="button" className="link-btn" onClick={() => setPicking(null)}>
              Cancel
            </button>
          </div>
        )}
        <div className="input mat-search">
          <input
            ref={search}
            type="search"
            aria-label="Search your materials"
            name="material-search"
            placeholder="Search name, type or size"
            value={query}
            autoComplete="off"
            enterKeyHint="search"
            onChange={(e) => setQuery(e.target.value)}
            // Puts the phone's keyboard away.
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          />
          {query && (
            <button
              type="button"
              className="link-btn"
              aria-label="Clear search"
              onClick={() => {
                setQuery("");
                search.current?.focus();
              }}
            >
              Clear
            </button>
          )}
        </div>
        <div className="filter-strip" role="group" aria-label="Type">
          {(["all", ...types] as const).map((t) => (
            <button key={t} type="button" className="chip" aria-pressed={type === t} onClick={() => setType(t)}>
              <Swatch kind={t} />
              {FILTER_LABEL[t]} <span className="count">{counts[t]}</span>
            </button>
          ))}
        </div>
        {type === "paper" && sizes.length > 0 && (
          <div className="filter-strip" role="group" aria-label="Paper size">
            <button type="button" className="chip" aria-pressed={!sizeOn} onClick={() => setSize(null)}>
              All sizes <span className="count">{counts.paper}</span>
            </button>
            {sizes.map(({ size: s }) => (
              <button key={s} type="button" className="chip" aria-pressed={sizeOn === s.toLowerCase()} onClick={() => setSize(s.toLowerCase())}>
                {s} <span className="count">{foundSizes.get(s.toLowerCase()) ?? 0}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mat-list" ref={list}>
        {type === "all" && !typed && section("lately", "Used lately", lately)}
        {TYPES.map((t) => section(t, FILTER_LABEL[t], shown.filter((i) => i.type === t)))}
        {shown.length === 0 && (
          <div className="stack" role="status">
            {typed && <Picture art="lost" width={120} />}
            <p className="help">
              {typed ? `Nothing ${type === "all" ? "" : "here "}matches “${typed}”.` : `No ${noun}s here yet.`}
            </p>
            {typed && counts.all > 0 && (
              <button
                type="button"
                className="btn ghost small mat-add"
                onClick={() => {
                  setType("all");
                  setSize(null);
                }}
              >
                Show the {counts.all} found in all types
              </button>
            )}
          </div>
        )}
        <button
          type="button"
          className="btn ghost small mat-add"
          data-testid="add-new"
          onClick={() => {
            if (noun === "machine") setOpen({ show: "machine", name: typed });
            else addMaterial(typed, type !== "all" && type !== "machines" ? type : target?.kind === "printed" ? "paper" : undefined);
          }}
        >
          {shown.length === 0 && typed ? `+ Add “${typed}” as a new ${noun}` : `Not here? Add a new ${noun}`}
        </button>
      </div>

      {open?.show === "part" ? (
        <PartSheet
          key={open.part.key}
          part={open.part}
          isNew={open.isNew}
          product={product}
          toast={toast}
          onClose={() => setOpen(null)}
          onDone={(part) => {
            put(part);
            setPicking(null);
            setOpen(null);
          }}
          onRemove={() => {
            remove(open.part.key);
            setPicking(null);
            setOpen(null);
          }}
          onAgain={(part) => {
            put(part);
            setPicking(null);
            const material = library.materials.find((m) => m.id === part.material_id)!;
            setOpen({ show: "part", part: startPaper(material, withPart(product, part), products, library), isNew: true });
            say(`${partTitle(part, library)} is kept. This is the next part.`);
          }}
          onPickAnother={pickAnotherFor}
        />
      ) : open?.show === "which" ? (
        <Sheet title={open.name} onClose={() => setOpen(null)} toast={toast}>
          <p className="help">Used for {partsOf(open.id).length} parts. Which one do you want to change?</p>
          <div>
            {partsOf(open.id).map((part) => (
              <PartLine key={part.key} part={part} question={questions.get(part.key) ?? null} onClick={() => setOpen({ show: "part", part, isNew: false })} />
            ))}
          </div>
        </Sheet>
      ) : open?.show === "material" ? (
        <Sheet title={open.title} onClose={() => setOpen(null)} toast={toast}>
          <MaterialForm initial={open.initial} submitLabel="Save to materials" onSaved={onSaved} />
        </Sheet>
      ) : open?.show === "machine" ? (
        <Sheet title="New machine" onClose={() => setOpen(null)} toast={toast}>
          <MachineForm noPrinter initial={{ name: open.name }} submitLabel="Save to machines" onSaved={onSaved} />
        </Sheet>
      ) : listOpen || listHere ? (
        <PickedSheet
          product={product}
          toast={toast}
          onClose={() => closeList()}
          onRemove={remove}
          onOpen={(key) => {
            if (tooSoon()) return;
            closeList(true);
            setPicking(null);
            setOpen({ show: "part", part: product.parts.find((x) => x.key === key)!, isNew: false });
          }}
          onChoose={(part, m) => {
            if (!tooSoon() && fill(part, m)) closeList(true);
          }}
          onPickAnother={(part) => {
            if (tooSoon()) return;
            closeList(true);
            pickAnotherFor(part);
          }}
        />
      ) : (
        toast
      )}
    </div>
  );
}

/** One material or machine. The same buttons in every state, so the row and the focus stay where they are. */
function Row({
  item,
  parts,
  questions,
  onTap,
  onCount,
  onRemove,
}: {
  item: PickerItem;
  /** The parts it is used for. */
  parts: Part[];
  questions: Map<string, string | null>;
  onTap: () => void;
  onCount: (key: string, quantity: number) => void;
  onRemove: (key: string) => void;
}) {
  const { library } = useReady();
  const main = useRef<HTMLButtonElement>(null);
  const part = parts.length === 1 ? parts[0] : null;
  const asks = parts.map((p) => questions.get(p.key)).find(Boolean);
  const byAi = parts.some((p) => p.ai_fields.length > 0);
  // Counted right here; asked in its sheet when it was bought by another measure before.
  const counter = item.how === "count" && part?.kind === "component" && partUnitOf(part, item.material!) ? part : null;

  let about = describe(item);
  if (asks) about = parts.length > 1 ? `used for ${parts.length} parts · needs an answer` : asks;
  else if (parts.length > 1) about = `used for ${parts.length} parts`;
  else if (part) {
    const cost = partCost(part, library);
    const title = partTitle(part, library);
    about = [partAmount(part, library), cost != null && peso(cost), title !== item.name && title].filter(Boolean).join(" · ");
  }

  return (
    <li className={`mat-row${item.how === "count" ? " counted" : ""}`} data-testid="material-row" data-state={asks ? "ask" : parts.length > 0 ? "on" : undefined}>
      <button type="button" className="mat-main" ref={main} onClick={onTap}>
        <b>{item.name}</b>
        <small>
          {byAi && (
            // In a few words; the legend and the picked list say it in full.
            <>
              <em className="ai-mark">AI</em>
              <span className="sr-only"> filled this in,</span> check it ·{" "}
            </>
          )}
          {about}
        </small>
        {!counter && (
          <span className="mat-end">
            {item.how === "unpriced" ? (
              <span className="pill add-price">Add price</span>
            ) : asks ? (
              "Answer"
            ) : parts.length > 0 ? (
              "Change"
            ) : (
              <Icon name="plus" size={20} />
            )}
          </span>
        )}
      </button>
      {counter && (
        <div className="mat-count">
          <Stepper
            label={`${item.name} quantity`}
            value={counter.quantity}
            ai={counter.ai_fields.includes("quantity")}
            onChange={(v) => {
              if (v >= 1) return onCount(counter.key, v);
              main.current?.focus({ preventScroll: true });
              onRemove(counter.key);
            }}
          />
        </div>
      )}
    </li>
  );
}

/** What a material costs, or what kind of machine it is. */
function describe({ material: m, machine, size }: PickerItem): string {
  if (machine) return `${MACHINE_KIND_LABEL[machine.kind]}${machine.watts != null ? ` · ${money(machine.watts).replace(/\.00$/, "")} W` : ""}`;
  if (!m) return size ? `${size}, no price yet` : "No price yet";
  if (isSheet(m)) return [size, `${peso(materialUnitPrice(m))} a sheet`].filter(Boolean).join(" · ");
  const unit = unitOf(m);
  return isCounted(unit) ? `${peso(materialUnitPrice(m))} each` : `₱${rate(materialUnitPrice(m))} ${UNIT_INFO[unit].per}`;
}
