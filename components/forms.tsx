"use client";
import { useEffect, useState } from "react";
import { electricityCost, peso, rate, ratePerKwh, round2, shopOverheadPerMinute, unitPrice, wearPerMonth, wearPerSide } from "@/lib/calc";
import { deleteInkRate, saveInkRate, saveInks, saveMachine, saveMaterial } from "@/lib/data";
import { DEFAULT_ML_FULL_A4, INK_SETS, inkCostPerSide, inkPricePerMl, isBlackInk, sizeInMm } from "@/lib/ink";
import { groupOf, SIZE_GROUP_LABEL, SIZE_GROUPS, sizeNote, sizesOf, type SizeGroup } from "@/lib/sizes";
import { norm } from "@/lib/recipe";
import {
  BUY_UNITS,
  CONTAINER,
  defaultBuyUnit,
  measureOf,
  MEASURE_BY,
  MEASURE_LABEL,
  MEASURES,
  pricePer,
  smallerUnit,
  UNIT_INFO,
  unitSuffix,
  type Measure,
  type Unit,
} from "@/lib/units";
import {
  CATEGORY_LABEL,
  MACHINE_KIND_LABEL,
  type Category,
  type Ink,
  type InkRate,
  type Machine,
  type MachineKind,
  type Material,
} from "@/lib/types";
import type { ColorMode } from "@/lib/calc";
import { useApp } from "./AppProvider";
import { AmountInput, Chip, ErrorText } from "./ui";

const PACK_SIZES = [1, 10, 25, 50, 100, 250, 500];
/** Pack sizes one tap away, for what the pack is counted in. */
const PACK_CHIPS: Partial<Record<Unit, number[]>> = {
  m: [1, 2, 5, 10, 25, 50, 100, 200],
  ft: [3, 10, 25, 50, 100, 164],
  yd: [10, 25, 50, 100],
  cm: [50, 100, 200, 500],
  in: [12, 36, 100],
  ml: [30, 60, 100, 250, 500, 1000],
  l: [1, 2, 4, 5],
  g: [10, 50, 100, 250, 500, 1000],
  kg: [0.5, 1, 2, 5],
};

type SizeTab = SizeGroup | "other";

/**
 * Pick a size in one or two taps: a row of kinds (Paper, Photo, ID & cards,
 * Other), then the sizes of that kind. Other takes any size typed. Under it, a
 * line says what the picked size is ("5R is 5 x 7 in"), or that a typed size
 * cannot be read.
 */
export function SizeChips({
  value,
  onChange,
  label = "Paper size",
  ai,
  groups = SIZE_GROUPS.paper,
  prefer,
  suggested,
  ask,
}: {
  value: string | null;
  onChange: (s: string) => void;
  label?: string;
  ai?: boolean;
  /** The kinds of sizes offered as one tap; anything else goes under Other. */
  groups?: readonly SizeGroup[];
  /** The kind to open on while no size is picked (Photo for a photo print). */
  prefer?: SizeGroup;
  /** The AI's guesses, offered first. */
  suggested?: string[];
  /** Still to be answered: shown as a question. */
  ask?: boolean;
}) {
  const picked = groupOf(value, groups);
  const firstGuess = groupOf(suggested?.[0], groups);
  const start: SizeTab = picked ?? (value?.trim() ? "other" : (firstGuess ?? (prefer && groups.includes(prefer) ? prefer : groups[0])));
  const [tab, setTab] = useState<SizeTab>(start);
  // A size picked from outside (an AI guess) opens its kind; so does a new
  // product kind while no size is picked. Typing under Other stays there.
  const follow = picked ?? (value?.trim() ? null : prefer && groups.includes(prefer) ? prefer : null);
  useEffect(() => {
    if (follow) setTab((t) => (t === "other" ? t : follow));
  }, [follow]);

  const mm = sizeInMm(value);
  const note = sizeNote(value, mm);
  const unreadable = !!value?.trim() && !mm;
  const chips = sizesOf(groups).filter((s) => s.group === tab);

  return (
    <div className={ask ? "ask" : "field"} data-testid="size-field">
      <span className="label">{label}</span>
      {suggested && suggested.length > 0 && (
        <div className="stack" style={{ gap: 6 }}>
          <span className="help">The AI thinks it is</span>
          <div className="chips">
            {suggested.map((s) => (
              <Chip key={s} suggest on={norm(value) === norm(s)} onClick={() => onChange(s)}>
                {s}
              </Chip>
            ))}
          </div>
          <span className="help">or pick any size:</span>
        </div>
      )}
      <div className="segmented size-tabs" role="group" aria-label={`${label}: kind of size`}>
        {[...groups, "other" as const].map((g) => (
          <button
            key={g}
            type="button"
            aria-pressed={tab === g}
            className={(g === "other" ? !picked && !!value?.trim() : picked === g) ? "has-pick" : undefined}
            onClick={() => setTab(g)}
          >
            {g === "other" ? "Other" : SIZE_GROUP_LABEL[g]}
          </button>
        ))}
      </div>
      {tab === "other" ? (
        <div className="input">
          <input
            aria-label="Other paper size"
            placeholder="e.g. 8.5x13 (inches) or 10x15 cm"
            value={picked ? "" : value ?? ""}
            onChange={(e) => onChange(e.target.value.slice(0, 20))}
          />
        </div>
      ) : (
        <div className="chips">
          {chips.map((s) => (
            <Chip key={s.name} on={norm(value) === norm(s.name)} ai={ai} onClick={() => onChange(s.name)}>
              {s.name}
            </Chip>
          ))}
        </div>
      )}
      {unreadable ? (
        <span className="help text-warn" data-testid="size-note">
          The app cannot read “{value!.trim()}” as a size, so ink and pieces per sheet cannot be worked out. Type it like 8.5x13 (inches), 10x15 cm or 90x50 mm.
        </span>
      ) : (
        note && (
          <span className="help" data-testid="size-note">
            {note}
          </span>
        )
      )}
    </div>
  );
}

/** What a new material's name might look like, by kind. */
const NAME_EXAMPLE: Record<Category, string> = {
  paper: "e.g. Gloss paper 200gsm A3",
  specialty: "e.g. Magnetic sheet A4",
  lamination: "e.g. Laminating film - 250 microns",
  binding: "e.g. Wire-o 3:1, white",
  packaging: "e.g. OPP plastic 4x6",
  extra: "e.g. Satin ribbon 1 cm, red",
};

export function MaterialForm({
  initial,
  fixedCategory,
  onSaved,
  submitLabel = "Save material",
  usedIn = 0,
}: {
  initial?: Partial<Material>;
  fixedCategory?: Category;
  onSaved: (m: Material) => void | Promise<void>;
  submitLabel?: string;
  /** How many products use it, to say what changing its measure does. */
  usedIn?: number;
}) {
  const { sb, library } = useApp();
  const [name, setName] = useState(initial?.name ?? "");
  const [category, setCategory] = useState<Category | null>(fixedCategory ?? initial?.category ?? null);
  const [paperSize, setPaperSize] = useState<string | null>(initial?.paper_size ?? null);
  // A specialty material goes through the printer (and so needs a sheet size) only when she says so.
  const [printedOn, setPrintedOn] = useState<boolean>(!!initial?.paper_size);
  const [packPrice, setPackPrice] = useState<number | null>(initial?.pack_price ?? null);
  const [packSize, setPackSize] = useState<number | null>(initial?.pack_size ?? null);
  // What the pack is counted in: pieces, or a length, volume or weight (a 2 m roll, a 164 ft roll).
  const [unit, setUnit] = useState<Unit>(initial?.unit ?? "piece");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Paper always has a sheet size; a specialty sheet has one when it is printed on.
  const hasSize = category === "paper" || (category === "specialty" && printedOn);
  // Units are offered once the database can keep them. A sheet is always counted in sheets.
  const unitsReady = !!library?.unitsReady;
  const packUnit: Unit = hasSize || !unitsReady ? "piece" : unit;
  const measure = measureOf(packUnit);
  const counted = measure === "count";
  const container = CONTAINER[measure].one;
  const unitWord = hasSize ? "sheet" : counted ? "piece" : UNIT_INFO[packUnit].one;
  const startMeasure = measureOf(initial?.unit ?? "piece");
  const measureChanged = !!initial?.id && usedIn > 0 && measure !== startMeasure;
  const ready = name.trim() && category && packPrice != null && packSize && packSize > 0 && (!hasSize || paperSize?.trim());

  function pickMeasure(m: Measure) {
    if (m === measure) return;
    const back = m === startMeasure;
    setUnit(back && initial?.unit ? initial.unit : defaultBuyUnit(m));
    // 50 in a pack is not a 50 m roll: the size is asked again, and comes back if she switches back.
    setPackSize(back ? (initial?.pack_size ?? null) : null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      // A material on her list still waiting for a price gets this price, rather than a second one of the same name.
      const waiting = initial?.id ? undefined : library?.toPrice?.find((t) => norm(t.name) === norm(name));
      const m = await saveMaterial(sb, {
        id: initial?.id ?? waiting?.id,
        name,
        category: category!,
        pack_price: packPrice!,
        pack_size: packSize!,
        paper_size: hasSize ? paperSize!.trim() : null,
        // Left out until the database keeps units, so saving works before its update.
        ...(unitsReady ? { unit: packUnit } : {}),
      });
      // The button stays off until the screen has it.
      await onSaved(m);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="stack" style={{ gap: 16 }} onSubmit={submit}>
      <div className="field">
        <label className="label" htmlFor="mat-name">
          Name
        </label>
        <div className="input">
          <input
            id="mat-name"
            name="material-name"
            placeholder={NAME_EXAMPLE[category ?? "binding"]}
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={120}
            autoComplete="off"
          />
        </div>
      </div>
      {!fixedCategory && (
        <div className="field">
          <span className="label">Kind</span>
          <div className="chips">
            {(Object.keys(CATEGORY_LABEL) as Category[]).map((c) => (
              <Chip key={c} on={category === c} onClick={() => setCategory(c)}>
                {CATEGORY_LABEL[c]}
              </Chip>
            ))}
          </div>
        </div>
      )}
      {category === "specialty" && (
        <div className="field">
          <span className="label">Printed on?</span>
          <div className="chips">
            <Chip on={printedOn} onClick={() => setPrintedOn(true)}>
              Yes, it goes through the printer
            </Chip>
            <Chip on={!printedOn} onClick={() => setPrintedOn(false)}>
              No
            </Chip>
          </div>
          <span className="help">
            {printedOn
              ? "Printed parts can use it as their sheet, with ink worked out from its size."
              : "Used as it is, like a board or a backing. Printed sheets (magnetic, PVC, PET) say yes."}
          </span>
        </div>
      )}
      {hasSize &&
        (category === "paper" ? (
          <SizeChips label="Paper size" value={paperSize} onChange={setPaperSize} />
        ) : (
          // Specialty sheets also come in card sizes: ATM for PVC.
          <SizeChips key="specialty" label="Sheet size" groups={SIZE_GROUPS.specialty} value={paperSize} onChange={setPaperSize} />
        ))}
      {unitsReady && category && !hasSize && (
        <div className="field" data-testid="counted-in">
          <span className="label">Bought by</span>
          <div className="segmented" role="group" aria-label="Bought by">
            {MEASURES.map((m) => (
              <button key={m} type="button" aria-pressed={measure === m} onClick={() => pickMeasure(m)}>
                {MEASURE_LABEL[m]}
              </button>
            ))}
          </div>
          {!counted && (
            <div className="chips" role="group" aria-label="Unit">
              {BUY_UNITS[measure].map((u) => (
                <Chip key={u} on={packUnit === u} onClick={() => setUnit(u)}>
                  {UNIT_INFO[u].many}
                </Chip>
              ))}
            </div>
          )}
          <span className="help">
            {counted
              ? "Counted one by one: eyelets, rings, boxes, cards."
              : measure === "length"
                ? "Sold by the roll or the meter: ribbon, jute, tape, Photo Top. Products then use it by the cm or inch."
                : measure === "volume"
                  ? "Sold by the bottle: glue, resin, paint. Products then use it by the ml."
                  : "Sold by weight: glitter, beads, resin. Products then use it by the gram."}
          </span>
          {measureChanged && (
            <span className="help text-warn" data-testid="measure-changed">
              {usedIn === 1 ? "1 product uses" : `${usedIn} products use`} it {MEASURE_BY[startMeasure]}. Once saved,{" "}
              {usedIn === 1 ? "it asks" : "each one asks"} how much of it goes into one piece.
            </span>
          )}
        </div>
      )}
      <AmountInput
        label={counted ? "Pack price" : `Price of one ${container}`}
        prefix="₱"
        value={packPrice}
        onChange={setPackPrice}
        placeholder="0.00"
        name="pack-price"
      />
      <div className="field">
        <AmountInput
          label={
            hasSize
              ? "Sheets in the pack"
              : counted
                ? "Pieces in the pack"
                : measure === "length"
                  ? `Length of one ${container}`
                  : measure === "volume"
                    ? `How much is in one ${container}`
                    : `Weight of one ${container}`
          }
          value={packSize}
          onChange={setPackSize}
          suffix={hasSize ? "sheets" : unitSuffix(packUnit)}
          decimals={3}
          name="pack-size"
        />
        <div className="chips">
          {(counted ? PACK_SIZES : PACK_CHIPS[packUnit] ?? []).map((s) => (
            <Chip key={s} on={packSize === s} onClick={() => setPackSize(s)}>
              {counted ? s : `${s} ${UNIT_INFO[packUnit].short}`}
            </Chip>
          ))}
        </div>
      </div>
      {packPrice != null && packSize ? (
        <p className="derived" aria-live="polite">
          {peso(unitPrice(packPrice, packSize))} per {unitWord}
          {unitPrice(packPrice, packSize) !== Math.round(unitPrice(packPrice, packSize) * 100) / 100 &&
            ` (exactly ₱${rate(unitPrice(packPrice, packSize))})`}
          {!counted && smallerUnit(packUnit) && ` · ₱${rate(pricePer(packPrice, packSize, packUnit, smallerUnit(packUnit)!))} per ${UNIT_INFO[smallerUnit(packUnit)!].short}`}
        </p>
      ) : (
        <p className="help">
          {counted
            ? `Enter the pack price and pack size. The app works out the price per ${unitWord}.`
            : `Enter what one ${container} costs and how much is in it. The app works out the price per ${unitWord}.`}
        </p>
      )}
      <ErrorText>{error}</ErrorText>
      <button className="btn" type="submit" disabled={!ready || busy}>
        {busy ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}

const COLOR_LABEL: Record<ColorMode, string> = { color: "Full color", bw: "Black and white" };
export { COLOR_LABEL };

/** A typed ink cost per printed side, for a printer priced per side. */
export function InkCostInput({
  value,
  onChange,
  label = "Ink cost per printed side",
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  label?: string;
}) {
  return (
    <div className="field">
      <span className="label">{label}</span>
      <AmountInput prefix="₱" value={value} onChange={onChange} suffix="per side" decimals={4} placeholder="0.00" name="ink-cost" ariaLabel="Ink cost per side" />
    </div>
  );
}

interface RateDraft {
  key: string;
  id?: string;
  paper_size: string | null;
  color_mode: ColorMode | null;
  cost_per_side: number | null;
}

interface InkDraft {
  key: string;
  name: string;
  bottle_price: number | null;
  bottle_ml: number | null;
}

const KIND_ORDER: MachineKind[] = ["printer", "laminator", "cutter", "heat_press", "other"];
const NAME_HINT: Record<MachineKind, string> = {
  printer: "e.g. Epson L18050",
  laminator: "e.g. A3 laminator",
  cutter: "e.g. Cricut Maker 3",
  heat_press: "e.g. Mug press",
  other: "e.g. Electric paper cutter",
};
const YEAR_CHIPS = [2, 3, 4, 5, 7];

const inkKey = () => `ink-${Math.random().toString(36).slice(2)}`;
const inkSet = (n: number, keep: InkDraft[] = []): InkDraft[] =>
  (INK_SETS[n] ?? Array.from({ length: n }, (_, i) => `Ink ${i + 1}`)).map((name, i) => ({
    key: keep[i]?.key ?? inkKey(),
    name,
    bottle_price: keep[i]?.bottle_price ?? null,
    bottle_ml: keep[i]?.bottle_ml ?? null,
  }));
const inkComplete = (i: InkDraft) => !!i.name.trim() && i.bottle_price != null && i.bottle_ml != null && i.bottle_ml > 0;

/** One row per ink the printer takes, with the bottle price and size printed on it. */
function InkBottles({ inks, onChange, mlFullA4 }: { inks: InkDraft[]; onChange: (v: InkDraft[]) => void; mlFullA4: number }) {
  const set = (key: string, patch: Partial<InkDraft>) => onChange(inks.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  const first = inks[0];
  const complete = inks.filter(inkComplete);
  const allDone = complete.length === inks.length && inks.length > 0;
  const color = allDone ? inkPricePerMl(complete.map((i) => ({ name: i.name, bottle_price: i.bottle_price!, bottle_ml: i.bottle_ml! })), "color") : null;
  const bw = allDone ? inkPricePerMl(complete.map((i) => ({ name: i.name, bottle_price: i.bottle_price!, bottle_ml: i.bottle_ml! })), "bw") : null;
  const blacks = inks.filter((i) => isBlackInk(i.name)).map((i) => i.name.trim());
  const sameAll = inks.length > 1 && first && first.bottle_price != null && first.bottle_ml != null;

  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="field">
        <span className="label">How many inks does it take?</span>
        <div className="chips">
          {[4, 5, 6].map((n) => (
            <Chip key={n} on={inks.length === n} onClick={() => onChange(inkSet(n, inks))}>
              {n} inks
            </Chip>
          ))}
        </div>
        <p className="help">Price and size are on each bottle or the receipt. Rename an ink if yours is different.</p>
      </div>
      {inks.map((ink, i) => (
        <div key={ink.key} className="ink-row" data-testid={`ink-${i}`}>
          <div className="ink-name">
            <i className="ink-dot" style={{ background: inkSwatch(ink.name) }} aria-hidden="true" />
            <input aria-label={`Ink ${i + 1} name`} value={ink.name} maxLength={40} onChange={(e) => set(ink.key, { name: e.target.value })} />
            {inks.length > 1 && (
              <button type="button" className="link-btn" style={{ color: "var(--bad)" }} aria-label={`Remove ${ink.name || `ink ${i + 1}`}`} onClick={() => onChange(inks.filter((x) => x.key !== ink.key))}>
                Remove
              </button>
            )}
          </div>
          <div className="ink-fields">
            <AmountInput ariaLabel={`${ink.name || `Ink ${i + 1}`} bottle price`} prefix="₱" value={ink.bottle_price} onChange={(v) => set(ink.key, { bottle_price: v })} placeholder="0.00" />
            <AmountInput ariaLabel={`${ink.name || `Ink ${i + 1}`} bottle size`} value={ink.bottle_ml} onChange={(v) => set(ink.key, { bottle_ml: v })} suffix="ml" placeholder="65" decimals={1} />
          </div>
          {i === 0 && sameAll && (
            <button
              type="button"
              className="link-btn"
              style={{ alignSelf: "flex-start" }}
              onClick={() => onChange(inks.map((x) => ({ ...x, bottle_price: first.bottle_price, bottle_ml: first.bottle_ml })))}
            >
              Use {peso(first.bottle_price!)} · {first.bottle_ml} ml for every ink
            </button>
          )}
        </div>
      ))}
      <button type="button" className="btn ghost small" onClick={() => onChange([...inks, { key: inkKey(), name: "", bottle_price: null, bottle_ml: null }])}>
        + Add an ink
      </button>
      {color !== null && bw !== null ? (
        <p className="derived" aria-live="polite" data-testid="ink-estimate">
          Full-color A4 photo ≈ {peso(round2(inkCostPerSide({ mlFullA4, coverage: "full", areaInA4: 1, pricePerMl: color })))} · black text page ≈{" "}
          {peso(round2(inkCostPerSide({ mlFullA4, coverage: "light", areaInA4: 1, pricePerMl: bw })))}
        </p>
      ) : (
        <p className="help">
          Each printed part says how much of the page is covered, so a photo costs more ink than a page of text.
          {blacks.length === 0 && inks.length > 0 ? " Name the black ink “Black” so black and white prints use it." : ""}
        </p>
      )}
    </div>
  );
}

/** A small color swatch for well-known ink names. */
export function inkSwatch(name: string): string {
  const n = name.toLowerCase();
  if (isBlackInk(n)) return "var(--key)";
  if (n.includes("light cyan")) return "#7fd3ee";
  if (n.includes("light magenta")) return "#f59cc6";
  if (n.includes("cyan")) return "#00a3d9";
  if (n.includes("magenta")) return "#d6197a";
  if (n.includes("yellow")) return "#f2c200";
  if (n.includes("red")) return "#d9262c";
  if (n.includes("gray") || n.includes("grey")) return "#8a919b";
  return "var(--line-strong)";
}

export function MachineForm({
  initial,
  initialRates = [],
  initialInks = [],
  fixedKind,
  noPrinter,
  suggestSize,
  onSaved,
  submitLabel = "Save machine",
}: {
  initial?: Partial<Machine>;
  initialRates?: InkRate[];
  initialInks?: Ink[];
  fixedKind?: MachineKind;
  /** Leave out the Printer kind: printers are added on a printed part instead. */
  noPrinter?: boolean;
  suggestSize?: string | null;
  onSaved: (m: Machine) => void | Promise<void>;
  submitLabel?: string;
}) {
  const { sb, library } = useApp();
  const settings = library?.settings;
  const [kind, setKind] = useState<MachineKind>(fixedKind ?? initial?.kind ?? (noPrinter ? "laminator" : "printer"));
  const [name, setName] = useState(initial?.name ?? "");
  const isPrinter = kind === "printer";
  const legacyLifetime = initial?.wear_mode === "lifetime";
  const [wearMode, setWearMode] = useState<Machine["wear_mode"]>(initial?.wear_mode ?? "years");
  const [wearDirect, setWearDirect] = useState<number | null>(initial?.wear_per_side ?? null);
  const [price, setPrice] = useState<number | null>(initial?.printer_price ?? null);
  const [years, setYears] = useState<number | null>(initial?.years ?? null);
  const [lifetime, setLifetime] = useState<number | null>(initial?.lifetime_pages ?? null);
  const [watts, setWatts] = useState<number | null>(initial?.watts ?? null);
  const [inkMode, setInkMode] = useState<Machine["ink_mode"]>(initial?.id ? (initial.ink_mode ?? "per_side") : "bottles");
  const [inks, setInks] = useState<InkDraft[]>(
    initialInks.length
      ? initialInks.map((i) => ({ key: i.id, name: i.name, bottle_price: i.bottle_price, bottle_ml: i.bottle_ml }))
      : inkSet(4),
  );
  const [rates, setRates] = useState<RateDraft[]>(
    initialRates.length
      ? initialRates.map((r) => ({ ...r, key: r.id }))
      : [{ key: "new-0", paper_size: suggestSize ?? null, color_mode: "color", cost_per_side: null }],
  );
  const [removed, setRemoved] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const mode: Machine["wear_mode"] = isPrinter ? wearMode : "years";
  const monthly = mode === "years" && price != null && years ? wearPerMonth(price, years) : null;
  const perSide =
    mode === "direct"
      ? wearDirect
      : mode === "lifetime" && price != null && lifetime
        ? wearPerSide({ mode: "lifetime", printerPrice: price, lifetimePages: lifetime })
        : null;
  const wearReady = mode === "years" ? monthly != null : perSide != null;

  const completeRates = rates.filter((r) => r.paper_size?.trim() && r.color_mode && r.cost_per_side != null);
  const dupes = new Set<string>();
  const hasDupes = completeRates.some((r) => {
    const k = `${norm(r.paper_size)}|${r.color_mode}`;
    if (dupes.has(k)) return true;
    dupes.add(k);
    return false;
  });
  const inksReady = inks.length > 0 && inks.every(inkComplete);
  const inkReady = !isPrinter || (inkMode === "bottles" ? inksReady : completeRates.length > 0 && !hasDupes);
  const ready = !!name.trim() && wearReady && inkReady;
  const hours = Number(settings?.hours_per_month ?? 0);
  const switchingToBottles = isPrinter && initial?.id && initial.ink_mode === "per_side" && inkMode === "bottles";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      const m = await saveMachine(sb, {
        id: initial?.id,
        name,
        kind,
        wear_mode: mode,
        wear_per_side: mode === "direct" ? wearDirect : null,
        printer_price: mode === "direct" ? null : price,
        lifetime_pages: mode === "lifetime" ? lifetime : null,
        years: mode === "years" ? years : null,
        watts,
        ink_mode: isPrinter ? inkMode : "per_side",
      });
      if (isPrinter && inkMode === "bottles") {
        await saveInks(
          sb,
          m.id,
          inks.map((i) => ({ name: i.name, bottle_price: i.bottle_price!, bottle_ml: i.bottle_ml! })),
        );
      }
      if (isPrinter && inkMode === "per_side") {
        for (const id of removed) await deleteInkRate(sb, id);
        for (const r of completeRates) {
          await saveInkRate(sb, {
            printer_id: m.id,
            paper_size: r.paper_size!.trim(),
            color_mode: r.color_mode!,
            cost_per_side: r.cost_per_side!,
          });
        }
      }
      // The button stays off until the screen has it.
      await onSaved(m);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  const update = (key: string, patch: Partial<RateDraft>) =>
    setRates((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  return (
    <form className="stack" style={{ gap: 18 }} onSubmit={submit}>
      {!fixedKind && (
        <div className="field">
          <span className="label">Kind of machine</span>
          <div className="chips">
            {KIND_ORDER.filter((k) => !(noPrinter && k === "printer")).map((k) => (
              <Chip key={k} on={kind === k} onClick={() => setKind(k)} disabled={!!initial?.id && (k === "printer") !== (initial.kind === "printer")}>
                {MACHINE_KIND_LABEL[k]}
              </Chip>
            ))}
          </div>
        </div>
      )}
      <div className="field">
        <label className="label" htmlFor="machine-name">
          {isPrinter ? "Printer name" : "Machine name"}
        </label>
        <div className="input">
          <input
            id="machine-name"
            name="machine-name"
            placeholder={NAME_HINT[kind]}
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={120}
            autoComplete="off"
          />
        </div>
      </div>

      {isPrinter && (
        <div className="stack" style={{ gap: 14 }}>
          <span className="section-title">Ink</span>
          <div className="segmented" role="group" aria-label="How to price the ink">
            <button type="button" aria-pressed={inkMode === "bottles"} onClick={() => setInkMode("bottles")}>
              From the bottles
            </button>
            <button type="button" aria-pressed={inkMode === "per_side"} onClick={() => setInkMode("per_side")}>
              Per side, I know it
            </button>
          </div>
          {switchingToBottles && (
            <p className="notice warn">Products printed on this printer will ask once how much of each page is covered in ink.</p>
          )}
          {inkMode === "bottles" ? (
            <InkBottles inks={inks} onChange={setInks} mlFullA4={Number(settings?.ink_ml_full) || DEFAULT_ML_FULL_A4} />
          ) : (
            <>
              <p className="help">One price per printed side for each paper size and color.</p>
              {rates.map((r, i) => (
                <div key={r.key} className="part" data-testid={`ink-rate-${i}`}>
                  <SizeChips groups={SIZE_GROUPS.inkRate} value={r.paper_size} onChange={(s) => update(r.key, { paper_size: s })} />
                  <div className="field">
                    <span className="label">Color</span>
                    <div className="chips">
                      {(["color", "bw"] as ColorMode[]).map((c) => (
                        <Chip key={c} on={r.color_mode === c} onClick={() => update(r.key, { color_mode: c })}>
                          {COLOR_LABEL[c]}
                        </Chip>
                      ))}
                    </div>
                  </div>
                  <InkCostInput value={r.cost_per_side} onChange={(v) => update(r.key, { cost_per_side: v })} />
                  {rates.length > 1 && (
                    <button
                      type="button"
                      className="link-btn"
                      style={{ alignSelf: "flex-start", color: "var(--bad)" }}
                      onClick={() => {
                        if (r.id) setRemoved((x) => [...x, r.id!]);
                        setRates((rs) => rs.filter((x) => x.key !== r.key));
                      }}
                    >
                      Remove this ink cost
                    </button>
                  )}
                </div>
              ))}
              {hasDupes && <ErrorText>Two ink costs have the same size and color.</ErrorText>}
              <button
                type="button"
                className="btn ghost small"
                onClick={() =>
                  setRates((rs) => [
                    ...rs,
                    { key: `new-${Date.now()}`, paper_size: rs.at(-1)?.paper_size ?? null, color_mode: null, cost_per_side: null },
                  ])
                }
              >
                + Add another size or color
              </button>
            </>
          )}
        </div>
      )}

      <div className="stack" style={{ gap: 12 }}>
        <span className="section-title">Wear</span>
        {isPrinter && (
          <div className="segmented" role="group" aria-label="How to work out wear">
            <button type="button" aria-pressed={mode === "years"} onClick={() => setWearMode("years")}>
              Over the years
            </button>
            {legacyLifetime && (
              <button type="button" aria-pressed={mode === "lifetime"} onClick={() => setWearMode("lifetime")}>
                Lifetime pages
              </button>
            )}
            <button type="button" aria-pressed={mode === "direct"} onClick={() => setWearMode("direct")}>
              Per side
            </button>
          </div>
        )}
        {mode === "years" && (
          <>
            <p className="help">What it cost, spread over the years you expect to use it. No page counts needed.</p>
            <AmountInput label="What you paid for it" prefix="₱" value={price} onChange={setPrice} name="machine-price" />
            <div className="field">
              <AmountInput label="Years you expect to use it" value={years} onChange={setYears} suffix="years" decimals={1} name="machine-years" />
              <div className="chips">
                {YEAR_CHIPS.map((y) => (
                  <Chip key={y} on={years === y} onClick={() => setYears(y)}>
                    {y} years
                  </Chip>
                ))}
              </div>
            </div>
            {monthly != null && (
              <p className="derived" aria-live="polite">
                {peso(monthly)} a month
                {hours > 0 ? ` = ₱${rate(shopOverheadPerMinute(monthly, hours))} a working minute` : ""}
              </p>
            )}
          </>
        )}
        {mode === "lifetime" && (
          <>
            <AmountInput label="Printer price" prefix="₱" value={price} onChange={setPrice} name="printer-price" />
            <AmountInput label="Pages it will print in its life" value={lifetime} onChange={setLifetime} integer suffix="pages" name="lifetime-pages" />
          </>
        )}
        {mode === "direct" && (
          <AmountInput prefix="₱" value={wearDirect} onChange={setWearDirect} suffix="per side" decimals={4} name="wear-direct" ariaLabel="Wear per side" />
        )}
        {mode !== "years" && perSide != null && <p className="derived">₱{rate(perSide)} wear per side</p>}
      </div>

      <div className="stack" style={{ gap: 12 }}>
        <span className="section-title">Electricity</span>
        <AmountInput label="Power it uses" value={watts} onChange={setWatts} suffix="watts" decimals={1} name="machine-watts" />
        <p className="help">
          Look for “W” on its label, power adapter or specs.
          {isPrinter ? " Printers use little power, usually under 30 W while printing." : ""} Leave it empty if you are not sure yet; a
          product that uses it will ask.
        </p>
        {watts != null && settings?.electricity_rate != null && (
          <p className="derived">
            {peso(electricityCost(watts, 60, settings.electricity_rate))} for an hour of use at ₱{rate(settings.electricity_rate)} a kWh
          </p>
        )}
      </div>

      <ErrorText>{error}</ErrorText>
      {!ready && name.trim() && isPrinter && inkMode === "bottles" && !inksReady && (
        <p className="help">Fill in the price and size of every ink, or remove the ones it does not take.</p>
      )}
      <button className="btn" type="submit" disabled={!ready || busy}>
        {busy ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}

/** Electricity rate per kWh: typed, or worked out from the latest bill. */
export function ElectricityRateInput({
  value,
  onChange,
  label = "Electricity rate",
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  label?: string;
}) {
  const [mode, setMode] = useState<"rate" | "bill">("rate");
  const [amount, setAmount] = useState<number | null>(null);
  const [kwh, setKwh] = useState<number | null>(null);
  // Stored to four decimals, like the database column.
  const fromBill = (a: number | null, k: number | null) => onChange(a != null && k ? Math.round(ratePerKwh(a, k) * 10000) / 10000 : null);
  return (
    <div className="field">
      <span className="label">{label}</span>
      <div className="segmented" role="group" aria-label="How to enter the electricity rate">
        <button type="button" aria-pressed={mode === "rate"} onClick={() => setMode("rate")}>
          I know the rate
        </button>
        <button type="button" aria-pressed={mode === "bill"} onClick={() => setMode("bill")}>
          From my bill
        </button>
      </div>
      {mode === "rate" ? (
        <AmountInput prefix="₱" value={value} onChange={onChange} suffix="per kWh" decimals={4} name="electricity-rate" ariaLabel="Electricity rate per kWh" />
      ) : (
        <>
          <AmountInput
            label="Amount due on the bill"
            prefix="₱"
            value={amount}
            onChange={(v) => {
              setAmount(v);
              fromBill(v, kwh);
            }}
            name="bill-amount"
          />
          <AmountInput
            label="kWh used on the bill"
            value={kwh}
            onChange={(v) => {
              setKwh(v);
              fromBill(amount, v);
            }}
            suffix="kWh"
            decimals={1}
            name="bill-kwh"
          />
        </>
      )}
      {value != null ? (
        <p className="derived" aria-live="polite">
          ₱{rate(value)} per kWh
        </p>
      ) : (
        <p className="help">Rates change every month. Update this when a new bill comes.</p>
      )}
    </div>
  );
}
