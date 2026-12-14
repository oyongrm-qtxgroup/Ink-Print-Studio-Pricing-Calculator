"use client";
import Link from "next/link";
import { useState } from "react";
import { peso, rate } from "@/lib/calc";
import type { ColorMode } from "@/lib/calc";
import { saveInkRate, saveMachineWatts, saveSettings } from "@/lib/data";
import type { Draft } from "@/lib/draft";
import { COVERAGE_HELP, COVERAGE_LABEL, piecesThatFit, type Coverage } from "@/lib/ink";
import { groupForKind, groupOf, SIZE_GROUPS } from "@/lib/sizes";
import {
  defaultPrinterFor,
  missingFor,
  newComponentPart,
  newMachinePart,
  newPart,
  norm,
  partUnitOf,
  partUnitPrice,
  pickComponentMaterial,
  piecesPerSheetOf,
  sheetYield,
  type Missing,
} from "@/lib/recipe";
import { aPack, convert, formatQty, isCounted, MEASURE_BY, measureOf, UNIT_INFO, USE_UNITS, useUnitFor } from "@/lib/units";
import {
  CATEGORY_LABEL,
  isSheet,
  itemsOf,
  MACHINE_KIND_LABEL,
  otherMachinesOf,
  PRODUCT_KINDS,
  printersOf,
  sheetsOf,
  type AiField,
  type Category,
  type Library,
  type Material,
  type Part,
  type Product,
  unitOf,
} from "@/lib/types";
import { useApp } from "./AppProvider";
import { COLOR_LABEL, ElectricityRateInput, InkCostInput, MachineForm, MaterialForm, SizeChips } from "./forms";
import { Icon } from "./icons";
import { AmountInput, Chip, ErrorText, Sheet, Stepper, Swatch, Tile } from "./ui";

// The kinds offered, in order; the list lives with the types so the AI is told the same names.
export const PRODUCT_TYPES = PRODUCT_KINDS;
const SHEET_CHIPS = [1, 2, 4, 6, 12, 24];
const PER_SHEET_CHIPS = [2, 4, 6, 8, 9, 10, 12, 16, 24];
const MINUTE_CHIPS = [1, 2, 5, 10, 15];
const COVERAGES: Coverage[] = ["light", "half", "full"];

export const without = (list: AiField[], f: AiField) => list.filter((x) => x !== f);

/** Values the AI could not see or was unsure of, still to be answered on this step. */
export function partsGaps(product: Product, lib: Library): Missing[] {
  return missingFor(product, lib).filter((m) => m.type !== "minutes" && m.type !== "price");
}

function uniqueById(list: (Material | undefined)[]): Material[] {
  const seen = new Set<string>();
  const out: Material[] = [];
  for (const m of list) if (m && !seen.has(m.id)) (seen.add(m.id), out.push(m));
  return out;
}

export function PartsStep({
  draft,
  library,
  update,
  photoUrl,
}: {
  draft: Draft;
  library: Library;
  update: (fn: (p: Product) => Product) => void;
  photoUrl?: string;
}) {
  const { sb, reload } = useApp();
  const p = draft.product;
  const [adding, setAdding] = useState<{ partKey?: string; category?: Category; kind: "printed" | "component" } | null>(null);
  const [addingMachine, setAddingMachine] = useState(false);
  /** The printed part a new printer is being added for. */
  const [addingPrinterFor, setAddingPrinterFor] = useState<string | null>(null);
  const gaps = partsGaps(p, library);
  // Printed parts: paper, and specialty sheets that go through the printer. Other parts: anything but paper.
  const papers = sheetsOf(library);
  const others = itemsOf(library);
  const printed = p.parts.filter((x) => x.kind === "printed");
  const components = p.parts.filter((x) => x.kind === "component");
  const machineParts = p.parts.filter((x) => x.kind === "machine");
  const printers = printersOf(library);
  const otherMachines = otherMachinesOf(library);
  const missingOf = (i: number, t: Missing["type"]) => gaps.some((g) => g.type === t && "part" in g && g.part === i);
  // Made several to a sheet: the other machines' minutes are for one whole sheet.
  const perSheet = sheetYield(p);
  const machineUnit = perSheet > 1 ? `one sheet of ${perSheet}` : "one piece";
  const idx = (part: Part) => p.parts.findIndex((x) => x.key === part.key);

  const setPart = (key: string, patch: Partial<Part>, cleared: AiField[] = []) =>
    update((prod) => ({
      ...prod,
      parts: prod.parts.map((x) =>
        x.key === key ? { ...x, ...patch, ai_fields: x.ai_fields.filter((f) => !cleared.includes(f)) } : x,
      ),
    }));
  const removePart = (key: string) => update((prod) => ({ ...prod, parts: prod.parts.filter((x) => x.key !== key) }));
  /** A material picked for a component: its unit follows the material, and an amount that no longer fits is asked again. */
  const pickFor = (key: string, m: Material) =>
    update((prod) => ({ ...prod, parts: prod.parts.map((x) => (x.key === key ? pickComponentMaterial(x, m) : x)) }));
  const addPart = (part: Part) => update((prod) => ({ ...prod, parts: [...prod.parts, part] }));

  function paperOptions(part: Part): Material[] {
    const cand = (part.candidates ?? []).map((n) => papers.find((m) => norm(m.name) === norm(n)));
    const selected = papers.find((m) => m.id === part.material_id);
    const sameSize = p.size ? papers.filter((m) => norm(m.paper_size) === norm(p.size)) : [];
    return uniqueById([selected, ...cand, ...sameSize, ...papers]);
  }

  const sourceLine =
    draft.meta.source === "ai"
      ? `${draft.meta.photoCount ?? p.photos.length} photo${(draft.meta.photoCount ?? p.photos.length) === 1 ? "" : "s"} · new recipe`
      : draft.meta.source === "template"
        ? `from template${draft.meta.templateMatch ? ` “${draft.meta.templateMatch.name}”` : ""}`
        : draft.meta.source === "edit"
          ? "saved product"
          : "entered by hand";

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="thumb-head">
        {photoUrl ? <img className="sw" src={photoUrl} alt="" /> : <i className="sw none" aria-hidden="true" />}
        <div>
          <b>
            {p.name || "New product"}
            {p.size ? ` · ${p.size}` : ""}
          </b>
          <small>{sourceLine}</small>
        </div>
      </div>

      {draft.meta.notice && <p className="notice warn">{draft.meta.notice}</p>}
      {(draft.meta.source === "ai" || draft.meta.templateMatch) && (
        <div className="ai-legend" aria-label="Legend">
          <span><i className="k-ai" />AI filled this in</span>
          <span><i className="k-ask" />Needs your answer</span>
        </div>
      )}
      {draft.meta.dropped && draft.meta.dropped.length > 0 && (
        <p className="help">
          The AI also mentioned {draft.meta.dropped.join(", ")}, which {draft.meta.dropped.length === 1 ? "is" : "are"} not in your materials yet.
        </p>
      )}

      {/* ---------- the product itself ---------- */}
      <div className="stack" style={{ gap: 14 }}>
        <div className="field">
          <label className="label" htmlFor="product-name">
            Product name
          </label>
          <div className={`input${p.ai_fields.includes("name") ? " ai" : ""}`}>
            <input
              id="product-name"
              name="product-name"
              placeholder="e.g. Wall calendar A3"
              value={p.name}
              maxLength={120}
              autoComplete="off"
              onChange={(e) => update((x) => ({ ...x, name: e.target.value, ai_fields: without(x.ai_fields, "name") }))}
            />
          </div>
        </div>
        <div className="field">
          <span className="label">Kind of product</span>
          <div className="chips">
            {[...PRODUCT_TYPES, ...(p.product_type && !PRODUCT_TYPES.includes(p.product_type) ? [p.product_type] : [])].map((t) => (
              <Chip
                key={t}
                on={p.product_type === t}
                ai={p.ai_fields.includes("product_type")}
                onClick={() => update((x) => ({ ...x, product_type: t, ai_fields: without(x.ai_fields, "product_type") }))}
              >
                {t}
              </Chip>
            ))}
          </div>
        </div>
        {draft.meta.source === "ai" && !p.size && draft.meta.sizeOptions?.length ? (
          // The AI was not sure: its guesses first, and every other size one tap away.
          <SizeChips
            ask
            label="Size · pick one"
            groups={SIZE_GROUPS.product}
            prefer={groupForKind(p.product_type)}
            suggested={draft.meta.sizeOptions}
            value={p.size}
            onChange={(s) => update((x) => ({ ...x, size: s }))}
          />
        ) : (
          <SizeChips
            label="Size"
            groups={SIZE_GROUPS.product}
            prefer={groupForKind(p.product_type)}
            value={p.size}
            ai={p.ai_fields.includes("size")}
            onChange={(s) => update((x) => ({ ...x, size: s, ai_fields: without(x.ai_fields, "size") }))}
          />
        )}
      </div>

      {/* ---------- printed parts ---------- */}
      {printed.map((part) => {
        const i = idx(part);
        const opts = paperOptions(part);
        const per = piecesPerSheetOf(part);
        const paper = papers.find((m) => m.id === part.material_id);
        const fits = piecesThatFit(p.size, paper?.paper_size);
        const fitNote = fits != null && fits > 1 && paper?.paper_size ? `${p.size} fits ${fits} to one ${paper.paper_size} sheet` : null;
        const paperChips = (
          <div className="chips">
            {opts.map((m) => (
              <Chip
                key={m.id}
                on={part.material_id === m.id}
                ai={part.ai_fields.includes("material_id")}
                suggest={part.material_id !== m.id && (part.candidates ?? []).some((c) => norm(c) === norm(m.name))}
                onClick={() => setPart(part.key, { material_id: m.id }, ["material_id"])}
              >
                {m.name}
              </Chip>
            ))}
            <Chip add onClick={() => setAdding({ partKey: part.key, category: "paper", kind: "printed" })}>
              + New paper
            </Chip>
          </div>
        );
        const sheetsField = (
          <div className="stack" style={{ gap: 8 }}>
            <Stepper
              label="sheets"
              unit={part.sheets === 1 ? "sheet" : "sheets"}
              value={part.sheets}
              min={1}
              ai={part.ai_fields.includes("sheets")}
              onChange={(v) => setPart(part.key, { sheets: v }, ["sheets"])}
            />
            <div className="chips">
              {SHEET_CHIPS.map((n) => (
                <Chip key={n} on={part.sheets === n} ai={part.ai_fields.includes("sheets")} onClick={() => setPart(part.key, { sheets: n }, ["sheets"])}>
                  {n}
                </Chip>
              ))}
            </div>
          </div>
        );
        const paperUse = (
          <div className="field" data-testid="paper-use">
            <span className="label">Paper for one piece</span>
            <div className="chips">
              <Chip on={per === 1} onClick={() => setPart(part.key, { pieces_per_sheet: 1 })}>
                Whole sheets
              </Chip>
              <Chip
                on={per > 1}
                onClick={() => per === 1 && setPart(part.key, { pieces_per_sheet: fits != null && fits > 1 ? fits : 2, sheets: 1 }, ["sheets"])}
              >
                Several on one sheet
              </Chip>
            </div>
            {per === 1 && fitNote && (
              <span className="help" data-testid="fit-hint">
                {fitNote}. Printing them together? Tap “Several on one sheet”.
              </span>
            )}
          </div>
        );
        const perSheetChips = [...new Set([...(fits != null && fits > 1 ? [fits] : []), ...PER_SHEET_CHIPS])].sort((a, b) => a - b);
        const perSheetField = (
          <div className="field" data-testid="pieces-per-sheet">
            <span className="label">Pieces from one sheet</span>
            <Stepper
              label="pieces from one sheet"
              unit="pieces"
              value={per}
              min={2}
              onChange={(v) => setPart(part.key, { pieces_per_sheet: Math.min(v, 500) })}
            />
            <div className="chips">
              {perSheetChips.map((n) => (
                <Chip key={n} on={per === n} onClick={() => setPart(part.key, { pieces_per_sheet: n })}>
                  {n}
                </Chip>
              ))}
            </div>
            <span className="help">
              {fitNote ? `${fitNote}, edge to edge. ` : ""}The sheet’s paper, ink and printing time are shared by its {per} pieces.
            </span>
          </div>
        );
        const sidesChips = (
          <div className="chips">
            {([1, 2] as const).map((s) => (
              <Chip key={s} on={part.sides === s} ai={part.ai_fields.includes("sides")} onClick={() => setPart(part.key, { sides: s }, ["sides"])}>
                {s === 1 ? "1 side" : "Both sides"}
              </Chip>
            ))}
          </div>
        );
        const coverageChips = (
          <div className="chips">
            {COVERAGES.map((c) => (
              <Chip
                key={c}
                on={part.coverage === c}
                ai={part.ai_fields.includes("coverage")}
                onClick={() => setPart(part.key, { coverage: c }, ["coverage"])}
              >
                {COVERAGE_LABEL[c]}
              </Chip>
            ))}
          </div>
        );
        const colorChips = (
          <div className="chips">
            {(["color", "bw"] as ColorMode[]).map((c) => (
              <Chip
                key={c}
                on={part.color_mode === c}
                ai={part.ai_fields.includes("color_mode")}
                onClick={() => setPart(part.key, { color_mode: c }, ["color_mode"])}
              >
                {COLOR_LABEL[c]}
              </Chip>
            ))}
          </div>
        );
        const printer = printers.find((x) => x.id === part.printer_id);
        // Coverage matters when this part's ink is worked out from its printer's bottles.
        const showCoverage = printer ? printer.ink_mode === "bottles" : printers.some((x) => x.ink_mode === "bottles");
        const printerChips = (
          <div className="chips">
            {printers.map((pr) => (
              <Chip key={pr.id} on={part.printer_id === pr.id} onClick={() => setPart(part.key, { printer_id: pr.id })}>
                <Icon name="printer" size={18} />
                {pr.name}
              </Chip>
            ))}
            <Chip add onClick={() => setAddingPrinterFor(part.key)}>
              + New printer
            </Chip>
          </div>
        );
        const askTime = missingOf(i, "part_print_minutes");
        return (
          <section key={part.key} className="part" aria-label={part.label || "Printed part"} data-testid="printed-part">
            <div className="part-head">
              <Tile kind="paper" icon="paper" small />
              <input
                className="part-title"
                aria-label="Part name"
                value={part.label}
                maxLength={80}
                onChange={(e) => setPart(part.key, { label: e.target.value }, ["label"])}
                style={{ border: 0, background: "transparent", padding: "8px 0", flex: 1, minWidth: 0 }}
              />
              <button type="button" className="link-btn" style={{ color: "var(--bad)" }} onClick={() => removePart(part.key)}>
                Remove
              </button>
            </div>
            {missingOf(i, "part_material") ? (
              <div className="ask">
                <span className="label">Paper · pick one</span>
                {paperChips}
              </div>
            ) : (
              <div className="field">
                <span className="label">Paper</span>
                {paperChips}
              </div>
            )}
            {paperUse}
            {per > 1 && perSheetField}
            {missingOf(i, "part_sheets") ? (
              <div className="ask">
                <span className="label">How many sheets?</span>
                {sheetsField}
              </div>
            ) : (
              per === 1 && (
                <div className="field">
                  <span className="label">Sheets in one piece</span>
                  {sheetsField}
                </div>
              )
            )}
            <div className="field">
              <span className="label">Spoiled sheets (paper only)</span>
              <Stepper label="spoiled sheets" value={part.spoilage} min={0} onChange={(v) => setPart(part.key, { spoilage: v })} />
            </div>
            <div className={missingOf(i, "part_sides") ? "ask" : "field"}>
              <span className="label">{missingOf(i, "part_sides") ? "Printed on · pick one" : "Printed on"}</span>
              {sidesChips}
            </div>
            <div className={missingOf(i, "part_color") ? "ask" : "field"}>
              <span className="label">{missingOf(i, "part_color") ? "Color · pick one" : "Color"}</span>
              {colorChips}
            </div>
            <div className={missingOf(i, "part_printer") ? "ask" : "field"} data-testid="part-printer">
              <span className="label">{missingOf(i, "part_printer") ? "Printer · pick one" : "Printer"}</span>
              {printerChips}
            </div>
            {showCoverage && (
              <div className={missingOf(i, "part_coverage") ? "ask" : "field"} data-testid="coverage">
                <span className="label">{missingOf(i, "part_coverage") ? "Ink on the page · pick one" : "Ink on the page"}</span>
                {coverageChips}
                {part.coverage && <span className="help">{COVERAGE_HELP[part.coverage]}</span>}
              </div>
            )}
            <div className={askTime ? "ask" : "field"} data-testid="print-time">
              <span className="label">
                {per > 1 ? "Printing time for one sheet" : "Printing time for one piece"}
                {askTime ? "?" : ""}
              </span>
              <Stepper
                label={`${part.label || "Printed part"} printing minutes`}
                unit="min"
                value={part.minutes}
                min={0}
                onChange={(v) => setPart(part.key, { minutes: v })}
              />
              <div className="chips">
                {MINUTE_CHIPS.map((n) => (
                  <Chip key={n} on={part.minutes === n} onClick={() => setPart(part.key, { minutes: n })}>
                    {n} min
                  </Chip>
                ))}
              </div>
              <span className="help">
                {per > 1
                  ? `How long the printer runs for one whole sheet of ${per}, for its electricity`
                  : "How long the printer runs for this part of one piece, for its electricity"}
                {printer?.watts != null ? ` · ${printer.name}, ${printer.watts} W` : ""}
              </span>
            </div>
          </section>
        );
      })}

      {/* ---------- binding, extras, packaging ---------- */}
      <section className="part" aria-label="Binding and extras">
        <div className="part-head" style={{ justifyContent: "flex-start" }}>
          <span className="row" style={{ gap: 3 }} aria-hidden="true">
            <Swatch kind="specialty" size="md" />
            <Swatch kind="lamination" size="md" />
            <Swatch kind="binding" size="md" />
            <Swatch kind="packaging" size="md" />
            <Swatch kind="extra" size="md" />
          </span>
          <span className="part-title">Binding and extras</span>
        </div>
        {components
          .filter((c) => !c.material_id)
          .map((c) => (
            <div key={c.key} className="ask">
              <span className="label">{c.label} · pick one</span>
              <div className="chips">
                {uniqueById([
                  ...(c.candidates ?? []).map((n) => others.find((m) => norm(m.name) === norm(n))),
                  ...others,
                ]).map((m) => (
                  <Chip
                    key={m.id}
                    suggest={(c.candidates ?? []).some((n) => norm(n) === norm(m.name))}
                    onClick={() => pickFor(c.key, m)}
                  >
                    {m.name}
                  </Chip>
                ))}
                <Chip add onClick={() => setAdding({ partKey: c.key, kind: "component" })}>
                  + New item
                </Chip>
                <Chip onClick={() => removePart(c.key)}>Not needed</Chip>
              </div>
            </div>
          ))}
        <div className="chips">
          {components
            .filter((c) => c.material_id)
            .map((c) => {
              const m = others.find((x) => x.id === c.material_id);
              return (
                <Chip key={c.key} on ai={c.ai_fields.includes("material_id")} onClick={() => removePart(c.key)} label={`Remove ${m?.name ?? c.label}`}>
                  {m && <Swatch kind={m.category} size="sm" />}
                  {m?.name ?? c.label}
                </Chip>
              );
            })}
          {others
            .filter((m) => !components.some((c) => c.material_id === m.id))
            .map((m) => (
              <Chip key={m.id} onClick={() => addPart(newComponentPart(m))}>
                <Swatch kind={m.category} size="sm" />
                {m.name}
              </Chip>
            ))}
          <Chip add onClick={() => setAdding({ kind: "component" })}>
            + Add
          </Chip>
        </div>
        {components
          .filter((c) => c.material_id)
          .map((c) => {
            const m = others.find((x) => x.id === c.material_id);
            const i = idx(c);
            // Bought by length, volume or weight, or asked again because it no longer is pieces: typed with its unit.
            if (m && (!isCounted(unitOf(m)) || missingOf(i, "part_unit"))) {
              return (
                <ComponentAmount
                  key={c.key}
                  part={c}
                  material={m}
                  ask={missingOf(i, "part_quantity") || missingOf(i, "part_unit")}
                  onChange={(patch) => setPart(c.key, patch, ["quantity"])}
                />
              );
            }
            return (
              <div key={c.key} className={missingOf(i, "part_quantity") ? "ask" : "row"} style={{ justifyContent: "space-between" }}>
                <span>{m?.name ?? c.label}</span>
                <Stepper
                  label={`${m?.name ?? c.label} quantity`}
                  value={c.quantity}
                  min={1}
                  ai={c.ai_fields.includes("quantity")}
                  onChange={(v) => setPart(c.key, { quantity: v }, ["quantity"])}
                />
              </div>
            );
          })}
        {others.length === 0 && components.length === 0 && (
          <p className="help">No binding or extras in your materials yet. Tap + Add to add one.</p>
        )}
      </section>

      <button
        type="button"
        className="btn ghost small"
        onClick={() =>
          addPart({
            ...newPart("printed", printed.length === 0 ? "Printed sheet" : "Another printed part"),
            sides: 1,
            color_mode: "color",
            printer_id: defaultPrinterFor(p, library),
          })
        }
      >
        + Add a printed part
      </button>

      {/* ---------- other machines (printers are chosen on each printed part) ---------- */}
      <section className="part" aria-label="Other machines used">
        <div className="part-head" style={{ justifyContent: "flex-start" }}>
          <Tile kind="machines" icon="registration" small />
          <span className="part-title">Other machines used</span>
        </div>
        <p className="help">
          Tap each laminator, cutter, heat press or other machine this product runs on, then how many minutes it runs for {machineUnit}. Its
          electricity is worked out from its power and your rate. Printers are chosen on each printed part above.
        </p>
        <div className="chips">
          {otherMachines.map((m) => {
            const used = machineParts.find((x) => x.machine_id === m.id);
            return (
              <Chip
                key={m.id}
                on={!!used}
                onClick={() => (used ? removePart(used.key) : addPart(newMachinePart(m)))}
                label={used ? `Remove ${m.name}` : undefined}
              >
                {m.name}
              </Chip>
            );
          })}
          <Chip add onClick={() => setAddingMachine(true)}>
            + New machine
          </Chip>
        </div>
        {machineParts.map((mp) => {
          const i = idx(mp);
          const m = library.machines.find((x) => x.id === mp.machine_id);
          if (!m) {
            return (
              <div key={mp.key} className="ask">
                <span className="label">{mp.label} · this machine was deleted</span>
                <button type="button" className="btn small ghost" onClick={() => removePart(mp.key)}>
                  Take it off this product
                </button>
              </div>
            );
          }
          return (
            <div key={mp.key} className={missingOf(i, "part_minutes") ? "ask" : "field"} data-testid="machine-part">
              <span className="label">
                {m.name} · minutes for {machineUnit}
                {missingOf(i, "part_minutes") ? "?" : ""}
              </span>
              <Stepper
                label={`${m.name} minutes`}
                unit="min"
                value={mp.minutes}
                min={0}
                onChange={(v) => setPart(mp.key, { minutes: v })}
              />
              <div className="chips">
                {MINUTE_CHIPS.map((n) => (
                  <Chip key={n} on={mp.minutes === n} onClick={() => setPart(mp.key, { minutes: n })}>
                    {n} min
                  </Chip>
                ))}
              </div>
              <span className="help">{MACHINE_KIND_LABEL[m.kind]}{m.watts != null ? ` · ${m.watts} W` : ""}</span>
            </div>
          );
        })}
      </section>

      {gaps
        .filter((g): g is Extract<Missing, { type: "machine_watts" }> => g.type === "machine_watts")
        .map((g) => (
          <WattsGap key={g.machineId} gap={g} library={library} onSaved={reload} sb={sb} />
        ))}
      {gaps.some((g) => g.type === "electricity_rate") && <RateGap onSaved={reload} sb={sb} />}

      {gaps
        .filter((g): g is Extract<Missing, { type: "printer_inks" }> => g.type === "printer_inks")
        .map((g) => (
          <div key={g.printerId} className="ask" data-testid="inks-gap">
            <span className="label">Ink bottles needed · {printers.find((x) => x.id === g.printerId)?.name}</span>
            <p>This printer works out ink from its bottles, but none are saved yet.</p>
            <Link className="btn small ghost" href={`/machines/${g.printerId}`}>
              Add its ink bottles
            </Link>
          </div>
        ))}
      {gaps
        .filter((g): g is Extract<Missing, { type: "paper_area" }> => g.type === "paper_area")
        .map((g) => (
          <div key={g.materialId} className="ask" data-testid="area-gap">
            <span className="label">Paper size not readable · “{g.paperSize}”</span>
            <p>The ink depends on the sheet size. Write it like 8.5x13 (inches) or 10x15 cm on the paper.</p>
            <Link className="btn small ghost" href={`/materials/${g.materialId}`}>
              Fix the paper size
            </Link>
          </div>
        ))}

      {/* ---------- ink prices not in the library yet ---------- */}
      {gaps
        .filter((g): g is Extract<Missing, { type: "ink_rate" }> => g.type === "ink_rate")
        .map((g) => (
          <InkGap key={`${g.printerId}|${g.paperSize}|${g.colorMode}`} gap={g} library={library} onSaved={reload} sb={sb} />
        ))}

      {addingMachine && (
        <Sheet title="New machine" onClose={() => setAddingMachine(false)}>
          <MachineForm
            noPrinter
            submitLabel="Save to machines"
            onSaved={async (m) => {
              await reload();
              addPart(newMachinePart(m));
              setAddingMachine(false);
            }}
          />
        </Sheet>
      )}

      {addingPrinterFor && (
        <Sheet title="New printer" onClose={() => setAddingPrinterFor(null)}>
          <MachineForm
            fixedKind="printer"
            submitLabel="Save to machines"
            suggestSize={p.size}
            onSaved={async (m) => {
              await reload();
              setPart(addingPrinterFor, { printer_id: m.id });
              setAddingPrinterFor(null);
            }}
          />
        </Sheet>
      )}

      {adding && (
        <Sheet
          title={adding.category === "paper" ? "New paper" : "New item"}
          onClose={() => setAdding(null)}
        >
          <MaterialForm
            fixedCategory={adding.category}
            // A new paper starts at the product's size only when that is a size paper comes in (a 2x2 ID photo is printed on 4R or A4).
            initial={adding.category === "paper" && groupOf(p.size, SIZE_GROUPS.paper) ? { paper_size: p.size } : undefined}
            submitLabel="Save to materials"
            onSaved={async (m) => {
              await reload();
              if (adding.partKey && adding.kind === "component") pickFor(adding.partKey, m);
              else if (adding.partKey) setPart(adding.partKey, { material_id: m.id }, ["material_id"]);
              else if (isSheet(m))
                addPart({ ...newPart("printed", "Printed sheet"), material_id: m.id, sides: 1, color_mode: "color", printer_id: defaultPrinterFor(p, library) });
              else addPart(newComponentPart(m));
              setAdding(null);
            }}
          />
        </Sheet>
      )}
    </div>
  );
}

/**
 * How much of a material bought by length, volume or weight goes into one
 * piece, in a unit she picks (25 cm of a 2 m roll, 11 in of a 164 ft roll),
 * with what that costs. A part whose material is now bought by another
 * measure (it was pieces) is asked again from empty, never converted.
 */
function ComponentAmount({
  part,
  material,
  ask,
  onChange,
}: {
  part: Part;
  material: Material;
  ask: boolean;
  onChange: (patch: Partial<Part>) => void;
}) {
  const buy = unitOf(material);
  const fits = partUnitOf(part, material);
  const use = fits ?? useUnitFor(buy);
  const value = fits ? part.quantity : null;
  const measure = measureOf(buy);
  const name = material.name;
  const counted = isCounted(buy);
  const hint =
    value != null && value > 0
      ? `${peso(value * partUnitPrice(material, use))} for one piece${
          counted ? "" : ` · ${formatQty(convert(value, use, buy), buy, 4)} of ${aPack(material.pack_size, buy)}`
        }`
      : null;
  return (
    <div className={ask ? "ask" : "field"} data-testid="component-amount">
      <span className="label">
        {fits ? `${name} · in one piece` : `${name} is now bought ${MEASURE_BY[measure]} · how much goes into one piece?`}
      </span>
      {counted ? (
        <Stepper label={`${name} quantity`} value={value} min={1} onChange={(v) => onChange({ quantity: v, unit: "piece" })} />
      ) : (
        <>
          <AmountInput
            ariaLabel={`${name} amount`}
            value={value}
            onChange={(v) => onChange({ quantity: v, unit: use })}
            suffix={UNIT_INFO[use].short}
            ai={part.ai_fields.includes("quantity")}
            placeholder="0"
            name={`amount-${part.key}`}
          />
          <div className="chips" role="group" aria-label={`${name} unit`}>
            {USE_UNITS[measure].map((u) => (
              <Chip key={u} on={!!fits && use === u} onClick={() => onChange({ unit: u, quantity: fits ? part.quantity : null })}>
                {UNIT_INFO[u].short}
              </Chip>
            ))}
          </div>
        </>
      )}
      {hint && (
        <span className="help" data-testid="amount-cost">
          {hint}
        </span>
      )}
    </div>
  );
}

function InkGap({
  gap,
  library,
  onSaved,
  sb,
}: {
  gap: Extract<Missing, { type: "ink_rate" }>;
  library: Library;
  onSaved: () => Promise<void>;
  sb: ReturnType<typeof useApp>["sb"];
}) {
  const [cost, setCost] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const printer = library.machines.find((x) => x.id === gap.printerId);
  return (
    <div className="ask" data-testid="ink-gap">
      <span className="label">
        Ink price needed once · {gap.paperSize} {COLOR_LABEL[gap.colorMode].toLowerCase()} on {printer?.name}
      </span>
      <InkCostInput value={cost} onChange={setCost} label="Ink cost per printed side" />
      <ErrorText>{error}</ErrorText>
      <button
        type="button"
        className="btn small"
        disabled={cost == null || busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await saveInkRate(sb, { printer_id: gap.printerId, paper_size: gap.paperSize, color_mode: gap.colorMode, cost_per_side: cost! });
            await onSaved();
          } catch (e) {
            setError(e instanceof Error ? e.message : "Could not save.");
          } finally {
            setBusy(false);
          }
        }}
      >
        Save ₱{cost != null ? rate(cost) : "–"} per side for next time
      </button>
    </div>
  );
}

export { CATEGORY_LABEL };

function WattsGap({
  gap,
  library,
  onSaved,
  sb,
}: {
  gap: Extract<Missing, { type: "machine_watts" }>;
  library: Library;
  onSaved: () => Promise<void>;
  sb: ReturnType<typeof useApp>["sb"];
}) {
  const [watts, setWatts] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const machine = library.machines.find((x) => x.id === gap.machineId);
  return (
    <div className="ask" data-testid="watts-gap">
      <span className="label">Power needed once · {machine?.name}</span>
      <AmountInput label="Power it uses" value={watts} onChange={setWatts} suffix="watts" decimals={1} name="gap-watts" />
      <span className="help">Look for “W” on its label, power adapter or specs.</span>
      <ErrorText>{error}</ErrorText>
      <button
        type="button"
        className="btn small"
        disabled={watts == null || busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await saveMachineWatts(sb, gap.machineId, watts!);
            await onSaved();
          } catch (e) {
            setError(e instanceof Error ? e.message : "Could not save.");
          } finally {
            setBusy(false);
          }
        }}
      >
        Save {watts != null ? `${watts} W` : "power"} for next time
      </button>
    </div>
  );
}

function RateGap({ onSaved, sb }: { onSaved: () => Promise<void>; sb: ReturnType<typeof useApp>["sb"] }) {
  const [value, setValue] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="ask" data-testid="rate-gap">
      <span className="label">Electricity rate needed once</span>
      <ElectricityRateInput label="From your latest bill" value={value} onChange={setValue} />
      <ErrorText>{error}</ErrorText>
      <button
        type="button"
        className="btn small"
        disabled={value == null || busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await saveSettings(sb, { electricity_rate: value });
            await onSaved();
          } catch (e) {
            setError(e instanceof Error ? e.message : "Could not save.");
          } finally {
            setBusy(false);
          }
        }}
      >
        Save ₱{value != null ? rate(value) : "–"} per kWh
      </button>
    </div>
  );
}
