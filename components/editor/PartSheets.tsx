"use client";
// The form that opens over the materials list for one part: a paper, an amount, a counted item or a machine.
import { useId, useState } from "react";
import { peso, type ColorMode } from "@/lib/calc";
import { hasOwnName, printMinutes, startPaper } from "@/lib/editor";
import { COVERAGE_HELP, COVERAGE_LABEL, piecesThatFit, type Coverage } from "@/lib/ink";
import {
  missingFor,
  newComponentPart,
  norm,
  partCost,
  partUnitOf,
  partUnitPrice,
  piecesPerSheetOf,
  sheetYield,
  type Missing,
} from "@/lib/recipe";
import { isSheet, MACHINE_KIND_LABEL, printersOf, unitOf, type AiField, type Machine, type Material, type Part, type Product } from "@/lib/types";
import { aPack, convert, formatQty, isCounted, MEASURE_BY, measureOf, UNIT_INFO, USE_UNITS, useUnitFor } from "@/lib/units";
import { useReady } from "../AppProvider";
import { COLOR_LABEL, MachineForm } from "../forms";
import { Icon } from "../icons";
import { AmountInput, Chip, Sheet, Stepper } from "../ui";
import "./PartSheets.css";

const USES = ["Cover", "Inside pages", "Back", "Insert"];
const SHEET_CHIPS = [1, 2, 4, 6, 12, 24];
const PER_SHEET_CHIPS = [2, 4, 6, 8, 9, 10, 12, 16, 24];
const MINUTE_CHIPS = [1, 2, 5, 10, 15];
const COVERAGES: Coverage[] = ["light", "half", "full"];

/** Changes her copy of the part; `answered` are the AI's values she has now seen and settled. */
type Change = (patch: Partial<Part>, answered?: AiField[]) => void;
type Open = Set<Missing["type"]>;
/** The products whose papers tell a printing time, the first to look in first; null when the time is her own. */
type Follows = Product[] | null;

/** A time already there still follows when it is just what other papers give, as one filled in for her is. */
function followedBy(part: Part, product: Product, products: Product[]): Follows {
  const here = { ...product, parts: product.parts.filter((x) => x.key !== part.key) };
  const others = products.filter((x) => x.id !== product.id);
  return [[here, ...others], [...others, here]].find((from) => printMinutes({ parts: [] }, from, part.printer_id, part.sheets ?? 1) === part.minutes) ?? null;
}

/** Edits a copy: nothing changes until Done, Add or "for another part too". Give it a key, so another part starts afresh. */
export function PartSheet({
  part,
  isNew,
  product,
  onDone,
  onRemove,
  onAgain,
  onPickAnother,
  onClose,
  toast,
}: {
  part: Part;
  isNew: boolean;
  product: Product;
  onDone: (part: Part) => void;
  onRemove: () => void;
  /** Keep this one, and start another part on the same paper. */
  onAgain: (part: Part) => void;
  /** Close, and let her pick the paper for this part, as it is now, from the list. */
  onPickAnother: (part: Part) => void;
  onClose: () => void;
  toast?: React.ReactNode;
}) {
  const { library, products } = useReady();
  // Several to a sheet is always one sheet, so that number is never asked.
  const [p, setP] = useState<Part>(() => (piecesPerSheetOf(part) > 1 ? { ...part, sheets: part.sheets ?? 1 } : part));
  /** Its printing time follows the printer and the number of sheets, until she sets it herself. */
  const [follows, setFollows] = useState<Follows>(() => (isNew || part.minutes == null ? [product, ...products] : followedBy(part, product, products)));
  /** What she had on the other side of "Print on it / Use it as it is". */
  const [other, setOther] = useState<{ part: Part; follows: Follows } | null>(null);
  const change: Change = (patch, answered = []) =>
    setP((x) => ({ ...x, ...patch, ai_fields: x.ai_fields.filter((f) => !answered.includes(f)) }));

  const material = library.materials.find((m) => m.id === p.material_id);
  const machine = library.machines.find((m) => m.id === p.machine_id);
  const name = (p.kind === "machine" ? machine : material)?.name;
  const remove = !isNew && (
    <button type="button" className="btn danger" onClick={onRemove}>
      Take it off this product
    </button>
  );

  if (!name) {
    return (
      <Sheet title={p.label.trim() || "No name"} onClose={onClose} toast={toast}>
        {remove}
      </Sheet>
    );
  }

  // Without the product's own printer, which would stand in for the one still to be picked here.
  const open: Open = new Set(missingFor({ ...product, printer_id: null, parts: [p] }, library).map((m) => m.type));
  const cost = partCost(p, library);
  const pickAnother = p.kind === "printed" && !isNew && (
    <button type="button" className="btn ghost small" data-testid="pick-another-paper" onClick={() => onPickAnother(p)}>
      Pick another paper
    </button>
  );
  const amount = p.kind === "machine" ? (p.minutes != null ? `${p.minutes} min` : null) : cost != null ? peso(cost) : null;
  const finished = (): Part => ({ ...p, label: p.label.trim() || name, ai_fields: [], candidates: undefined });

  /** The other way of using a specialty sheet. It keeps its key, so it takes this part's place. */
  const switchTo = (start: () => Part) => {
    setOther({ part: p, follows });
    setP(other?.part ?? { ...start(), key: p.key });
    setFollows(other ? other.follows : [product, ...products]);
  };

  return (
    <Sheet
      title={name}
      onClose={onClose}
      toast={toast}
      footer={
        <button type="button" className="btn" onClick={() => onDone(finished())}>
          {isNew ? "Add" : "Done"}
          {amount && ` · ${amount}`}
        </button>
      }
    >
      {p.ai_fields.includes("material_id") && (
        <p className="notice ai" data-testid="ai-material">
          The AI picked this {p.kind === "printed" ? "paper" : "material"}. Check that it is the right one.
        </p>
      )}
      {material?.category === "specialty" && isSheet(material) && (
        <div className="chips" role="group" aria-label="How it is used" data-testid="print-or-not">
          <Chip on={p.kind === "printed"} onClick={() => p.kind !== "printed" && switchTo(() => startPaper(material, product, products, library))}>
            Print on it
          </Chip>
          <Chip on={p.kind === "component"} onClick={() => p.kind !== "component" && switchTo(() => newComponentPart(material))}>
            Use it as it is
          </Chip>
        </div>
      )}
      {p.kind === "printed" && material && !material.paper_size && (
        <div className="ask">
          <span>This paper has no size. Pick another.</span>
          {pickAnother}
        </div>
      )}
      {p.kind === "printed" && material && (
        <PaperFields
          part={p}
          material={material}
          product={product}
          follows={follows}
          onOwnTime={() => setFollows(null)}
          open={open}
          change={change}
        />
      )}
      {p.kind === "component" && material && (
        <ItemFields part={p} material={material} ask={open.has("part_quantity") || open.has("part_unit")} change={change} />
      )}
      {p.kind === "machine" && machine && (
        <MachineFields part={p} machine={machine} perSheet={sheetYield(product)} ask={open.has("part_minutes")} change={change} />
      )}
      {material?.paper_size && pickAnother}
      {p.kind === "printed" && (
        <button type="button" className="btn ghost small" data-testid="print-more" onClick={() => onAgain(finished())}>
          + Use this paper for another part too
        </button>
      )}
      {remove}
    </Sheet>
  );
}

/** One question of a sheet: yellow, and worded as a question, while it has no answer. */
function Question({
  label,
  asked = label,
  ask = false,
  testId,
  children,
}: {
  label: string;
  /** The words while there is no answer. */
  asked?: string;
  ask?: boolean;
  testId?: string;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <div className={ask ? "ask" : "field"} role="group" aria-labelledby={id} data-testid={testId}>
      <span className="label" id={id}>
        {ask ? asked : label}
      </span>
      {children}
    </div>
  );
}

function Minutes({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number) => void }) {
  return (
    <>
      <Stepper label={label} unit="min" value={value} min={0} onChange={onChange} />
      <div className="chips">
        {MINUTE_CHIPS.map((n) => (
          <Chip key={n} on={value === n} onClick={() => onChange(n)}>
            {n} min
          </Chip>
        ))}
      </div>
    </>
  );
}

function PaperFields({
  part,
  material,
  product,
  follows,
  onOwnTime,
  open,
  change,
}: {
  part: Part;
  material: Material;
  product: Product;
  follows: Follows;
  /** She set the printing time herself. */
  onOwnTime: () => void;
  open: Open;
  change: Change;
}) {
  const { library, reload } = useReady();
  const [other, setOther] = useState(() => hasOwnName(part, material) && !USES.some((u) => norm(u) === norm(part.label)));
  const [addingPrinter, setAddingPrinter] = useState(false);
  const printers = printersOf(library);
  const printer = printers.find((x) => x.id === part.printer_id);
  const [unfolded, setUnfolded] = useState(!printer || part.minutes == null);
  const foldId = useId();

  const per = piecesPerSheetOf(part);
  const fits = piecesThatFit(product.size, material.paper_size);
  const fitNote = fits != null && fits > 1 && material.paper_size ? `${product.size} fits ${fits} to one ${material.paper_size} sheet` : null;
  const perSheetChips = [...new Set([...(fits != null && fits > 1 ? [fits] : []), ...PER_SHEET_CHIPS])].sort((a, b) => a - b);
  // Coverage matters when this part's ink is worked out from its printer's bottles.
  const showCoverage = printer ? printer.ink_mode === "bottles" : printers.some((x) => x.ink_mode === "bottles");

  const timeFor = (printerId: string | null, sheets: number | null): Partial<Part> =>
    follows ? { minutes: printMinutes({ parts: [] }, follows, printerId, sheets ?? 1) } : {};
  const setSheets = (sheets: number) => change({ sheets, ...timeFor(part.printer_id, sheets) }, ["sheets"]);
  const setPrinter = (id: string) => change({ printer_id: id, ...timeFor(id, part.sheets) });
  const setMinutes = (minutes: number) => {
    onOwnTime();
    change({ minutes });
  };

  return (
    <>
      <Question label="Used for · optional" testId="used-for">
        <div className="chips">
          {USES.map((u) => {
            const on = !other && norm(part.label) === norm(u);
            return (
              <Chip
                key={u}
                on={on}
                ai={part.ai_fields.includes("label")}
                onClick={() => {
                  setOther(false);
                  change({ label: on ? material.name : u }, ["label"]);
                }}
              >
                {u}
              </Chip>
            );
          })}
          <Chip
            on={other}
            ai={part.ai_fields.includes("label")}
            onClick={() => {
              setOther(!other);
              change({ label: other ? material.name : "" }, ["label"]);
            }}
          >
            Other
          </Chip>
        </div>
        {other && (
          <div className="input">
            <input
              aria-label="Used for, in your own words"
              name={`used-for-${part.key}`}
              placeholder="e.g. Tag"
              value={part.label}
              maxLength={80}
              autoComplete="off"
              enterKeyHint="done"
              onChange={(e) => change({ label: e.target.value }, ["label"])}
            />
          </div>
        )}
      </Question>

      <Question label="Paper for one piece" testId="paper-use">
        <div className="chips">
          <Chip on={per === 1} onClick={() => change({ pieces_per_sheet: 1 })}>
            Whole sheets
          </Chip>
          <Chip
            on={per > 1}
            onClick={() =>
              per === 1 && change({ pieces_per_sheet: fits != null && fits > 1 ? fits : 2, sheets: 1, ...timeFor(part.printer_id, 1) }, ["sheets"])
            }
          >
            Several on one sheet
          </Chip>
        </div>
        {per === 1 && fitNote && (
          <span className="help" data-testid="fit-hint">
            {fitNote}. Printing them together? Tap “Several on one sheet”.
          </span>
        )}
      </Question>

      {per > 1 ? (
        <Question label="Pieces from one sheet" testId="pieces-per-sheet">
          <Stepper
            label="pieces from one sheet"
            unit="pieces"
            value={per}
            min={2}
            onChange={(v) => change({ pieces_per_sheet: Math.min(v, 500) })}
          />
          <div className="chips">
            {perSheetChips.map((n) => (
              <Chip key={n} on={per === n} onClick={() => change({ pieces_per_sheet: n })}>
                {n}
              </Chip>
            ))}
          </div>
          <span className="help">
            {fitNote ? `${fitNote}, edge to edge. ` : ""}The sheet’s paper, ink and printing time are shared by its {per} pieces.
          </span>
        </Question>
      ) : (
        <Question label="Sheets in one piece" asked="How many sheets?" ask={open.has("part_sheets")} testId="sheets">
          <Stepper
            label="sheets"
            unit={part.sheets === 1 ? "sheet" : "sheets"}
            value={part.sheets}
            min={1}
            ai={part.ai_fields.includes("sheets")}
            onChange={setSheets}
          />
          <div className="chips">
            {SHEET_CHIPS.map((n) => (
              <Chip key={n} on={part.sheets === n} ai={part.ai_fields.includes("sheets")} onClick={() => setSheets(n)}>
                {n}
              </Chip>
            ))}
          </div>
        </Question>
      )}

      <Question label="Printed on" asked="Printed on · pick one" ask={open.has("part_sides")} testId="sides">
        <div className="chips">
          {([1, 2] as const).map((s) => (
            <Chip key={s} on={part.sides === s} ai={part.ai_fields.includes("sides")} onClick={() => change({ sides: s }, ["sides"])}>
              {s === 1 ? "1 side" : "Both sides"}
            </Chip>
          ))}
        </div>
      </Question>

      <Question label="Color" asked="Color · pick one" ask={open.has("part_color")} testId="color">
        <div className="chips">
          {(["color", "bw"] as ColorMode[]).map((c) => (
            <Chip key={c} on={part.color_mode === c} ai={part.ai_fields.includes("color_mode")} onClick={() => change({ color_mode: c }, ["color_mode"])}>
              {COLOR_LABEL[c]}
            </Chip>
          ))}
        </div>
      </Question>

      {showCoverage && (
        <Question
          label="How full the page is"
          asked="How full the page is · pick one"
          // With no printer yet nothing reports it missing, but it is shown, so it says it has no answer.
          ask={part.coverage == null}
          testId="coverage"
        >
          <div className="chips">
            {COVERAGES.map((c) => (
              <Chip key={c} on={part.coverage === c} ai={part.ai_fields.includes("coverage")} onClick={() => change({ coverage: c }, ["coverage"])}>
                {COVERAGE_LABEL[c]}
              </Chip>
            ))}
          </div>
          {part.coverage && <span className="help">{COVERAGE_HELP[part.coverage]}</span>}
        </Question>
      )}

      <button
        type="button"
        className={`part-fold${!unfolded && (!printer || part.minutes == null) ? " open-question" : ""}`}
        aria-expanded={unfolded}
        aria-controls={unfolded ? foldId : undefined}
        data-testid="printing"
        onClick={() => setUnfolded(!unfolded)}
      >
        <span>
          {printer?.name ?? "No printer yet"} · {part.minutes != null ? `${part.minutes} min` : "time not set"} ·{" "}
          {part.spoilage > 0 ? `${part.spoilage} spoiled` : "none spoiled"}
        </span>
        <Icon name="back" size={18} />
      </button>
      {unfolded && (
        <div className="stack" style={{ gap: 14 }} id={foldId}>
          <Question label="Printer" asked="Printer · pick one" ask={open.has("part_printer")} testId="part-printer">
            <div className="chips">
              {printers.map((pr) => (
                <Chip key={pr.id} on={part.printer_id === pr.id} onClick={() => setPrinter(pr.id)}>
                  <Icon name="printer" size={18} />
                  {pr.name}
                </Chip>
              ))}
              <Chip add onClick={() => setAddingPrinter(true)}>
                + New printer
              </Chip>
            </div>
          </Question>
          <Question
            label={per > 1 ? "Printing time for one sheet" : "Printing time for one piece"}
            asked={per > 1 ? "Printing time for one sheet?" : "Printing time for one piece?"}
            ask={open.has("part_print_minutes")}
            testId="print-time"
          >
            <Minutes label={`${part.label || "Printed part"} printing minutes`} value={part.minutes} onChange={setMinutes} />
            <span className="help">
              {per > 1
                ? `How long the printer runs for one whole sheet of ${per}, for its electricity`
                : "How long the printer runs for this part of one piece, for its electricity"}
              {printer?.watts != null ? ` · ${printer.name}, ${printer.watts} W` : ""}
            </span>
          </Question>
          <Question label="Spoiled sheets (paper only)" testId="spoiled">
            <Stepper label="spoiled sheets" value={part.spoilage} min={0} onChange={(v) => change({ spoilage: v })} />
          </Question>
        </div>
      )}

      {addingPrinter && (
        <Sheet title="New printer" onClose={() => setAddingPrinter(false)}>
          <MachineForm
            fixedKind="printer"
            submitLabel="Save to machines"
            suggestSize={product.size}
            onSaved={async (m) => {
              await reload();
              setPrinter(m.id);
              setAddingPrinter(false);
            }}
          />
        </Sheet>
      )}
    </>
  );
}

/**
 * How much of a material goes into one piece, with what that costs: a number of
 * pieces, or for one bought by length, volume or weight an amount in a unit she
 * picks (25 cm of a 2 m roll, 11 in of a 164 ft roll). A part whose material is
 * now bought by another measure is asked again from empty, never converted.
 */
function ItemFields({ part, material, ask, change }: { part: Part; material: Material; ask: boolean; change: Change }) {
  const buy = unitOf(material);
  const fits = partUnitOf(part, material);
  const use = fits ?? useUnitFor(buy);
  const value = fits ? part.quantity : null;
  const measure = measureOf(buy);
  const name = material.name;
  const counted = isCounted(buy);
  // The number as typed, apart from the part's: while it is empty or 0 the part keeps the quantity it came with.
  const [before] = useState(value);
  const [typed, setTyped] = useState(value);
  const setAmount = (patch: Partial<Part>) => change(patch, ["quantity"]);
  const setCount = (v: number | null) => {
    setTyped(v);
    setAmount({ quantity: v ? v : before, unit: "piece" });
  };
  const hint =
    value != null && value > 0
      ? `${peso(value * partUnitPrice(material, use))} for one piece${
          counted ? "" : ` · ${formatQty(convert(value, use, buy), buy, 4)} of ${aPack(material.pack_size, buy)}`
        }`
      : null;
  return (
    <div className={ask ? "ask" : "field"} data-testid={counted && fits ? "component-count" : "component-amount"}>
      <span className="label">
        {!fits
          ? `${name} is now bought ${MEASURE_BY[measure]} · how much goes into one piece?`
          : counted
            ? "How many in one piece"
            : `${name} · in one piece`}
      </span>
      {counted ? (
        <>
          <AmountInput
            integer
            ariaLabel="How many in one piece"
            value={typed}
            onChange={setCount}
            ai={part.ai_fields.includes("quantity")}
            placeholder="0"
            name={`count-${part.key}`}
          />
          <Stepper label={`${name} quantity`} value={value} min={1} ai={part.ai_fields.includes("quantity")} onChange={setCount} />
        </>
      ) : (
        <>
          <AmountInput
            ariaLabel={`${name} amount`}
            value={value}
            onChange={(v) => setAmount({ quantity: v, unit: use })}
            suffix={UNIT_INFO[use].short}
            ai={part.ai_fields.includes("quantity")}
            placeholder="0"
            name={`amount-${part.key}`}
          />
          <div className="chips" role="group" aria-label={`${name} unit`}>
            {USE_UNITS[measure].map((u) => (
              <Chip key={u} on={!!fits && use === u} onClick={() => setAmount({ unit: u, quantity: fits ? part.quantity : null })}>
                {UNIT_INFO[u].short}
              </Chip>
            ))}
          </div>
        </>
      )}
      {ask && fits && <span className="help">{counted ? "How many go into one piece?" : "How much goes into one piece?"}</span>}
      {hint && (
        <span className="help" data-testid="amount-cost">
          {hint}
        </span>
      )}
    </div>
  );
}

function MachineFields({ part, machine, perSheet, ask, change }: { part: Part; machine: Machine; perSheet: number; ask: boolean; change: Change }) {
  // Made several to a sheet: the minutes are for one whole sheet.
  const label = `${machine.name} · minutes for ${perSheet > 1 ? `one sheet of ${perSheet}` : "one piece"}`;
  return (
    <Question label={label} asked={`${label}?`} ask={ask} testId="machine-part">
      <Minutes label={`${machine.name} minutes`} value={part.minutes} onChange={(minutes) => change({ minutes })} />
      <span className="help">
        {MACHINE_KIND_LABEL[machine.kind]}
        {machine.watts != null ? ` · ${machine.watts} W` : ""}
      </span>
    </Question>
  );
}
