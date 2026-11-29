"use client";
import { useState } from "react";
import { peso, rate, unitPrice, wearPerSide } from "@/lib/calc";
import { deleteInkRate, saveInkRate, saveMaterial, savePrinter } from "@/lib/data";
import { norm } from "@/lib/recipe";
import { CATEGORY_LABEL, PAPER_SIZES, type Category, type InkRate, type Material, type Printer } from "@/lib/types";
import type { ColorMode } from "@/lib/calc";
import { useApp } from "./AppProvider";
import { AmountInput, Chip, ErrorText } from "./ui";

const PACK_SIZES = [1, 10, 25, 50, 100, 250, 500];

export function SizeChips({
  value,
  onChange,
  label = "Paper size",
  ai,
}: {
  value: string | null;
  onChange: (s: string) => void;
  label?: string;
  ai?: boolean;
}) {
  const known = PAPER_SIZES.some((s) => norm(s) === norm(value));
  const [other, setOther] = useState(!known && !!value);
  return (
    <div className="field">
      <span className="label">{label}</span>
      <div className="chips">
        {PAPER_SIZES.map((s) => (
          <Chip key={s} on={norm(value) === norm(s)} ai={ai} onClick={() => (setOther(false), onChange(s))}>
            {s}
          </Chip>
        ))}
        <Chip on={other} onClick={() => setOther(true)}>
          Other
        </Chip>
      </div>
      {other && (
        <div className="input">
          <input
            aria-label="Other paper size"
            placeholder="e.g. 8.5x13"
            value={known ? "" : value ?? ""}
            onChange={(e) => onChange(e.target.value.slice(0, 20))}
          />
        </div>
      )}
    </div>
  );
}

export function MaterialForm({
  initial,
  fixedCategory,
  onSaved,
  submitLabel = "Save material",
}: {
  initial?: Partial<Material>;
  fixedCategory?: Category;
  onSaved: (m: Material) => void;
  submitLabel?: string;
}) {
  const { sb } = useApp();
  const [name, setName] = useState(initial?.name ?? "");
  const [category, setCategory] = useState<Category | null>(fixedCategory ?? initial?.category ?? null);
  const [paperSize, setPaperSize] = useState<string | null>(initial?.paper_size ?? null);
  const [packPrice, setPackPrice] = useState<number | null>(initial?.pack_price ?? null);
  const [packSize, setPackSize] = useState<number | null>(initial?.pack_size ?? null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isPaper = category === "paper";
  const unitWord = isPaper ? "sheet" : "piece";
  const ready = name.trim() && category && packPrice != null && packSize && packSize > 0 && (!isPaper || paperSize?.trim());

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      const m = await saveMaterial(sb, {
        id: initial?.id,
        name,
        category: category!,
        pack_price: packPrice!,
        pack_size: packSize!,
        paper_size: isPaper ? paperSize!.trim() : null,
      });
      onSaved(m);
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
            placeholder={isPaper ? "e.g. Gloss paper 200gsm A3" : "e.g. Wire-o 3:1, white"}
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
      {isPaper && <SizeChips value={paperSize} onChange={setPaperSize} />}
      <AmountInput label="Pack price" prefix="₱" value={packPrice} onChange={setPackPrice} placeholder="0.00" name="pack-price" />
      <div className="field">
        <AmountInput
          label={isPaper ? "Sheets in the pack" : "Pieces in the pack"}
          value={packSize}
          onChange={setPackSize}
          suffix={isPaper ? "sheets" : "pieces"}
          decimals={3}
          name="pack-size"
        />
        <div className="chips">
          {PACK_SIZES.map((s) => (
            <Chip key={s} on={packSize === s} onClick={() => setPackSize(s)}>
              {s}
            </Chip>
          ))}
        </div>
      </div>
      {packPrice != null && packSize ? (
        <p className="derived" aria-live="polite">
          {peso(unitPrice(packPrice, packSize))} per {unitWord}
          {unitPrice(packPrice, packSize) !== Math.round(unitPrice(packPrice, packSize) * 100) / 100 &&
            ` (exactly ₱${rate(unitPrice(packPrice, packSize))})`}
        </p>
      ) : (
        <p className="help">Enter the pack price and pack size. The app works out the price per {unitWord}.</p>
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

/** Ink cost per printed side: typed, or worked out from ink price ÷ pages. */
export function InkCostInput({
  value,
  onChange,
  label = "Ink cost per printed side",
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  label?: string;
}) {
  const [mode, setMode] = useState<"direct" | "work">("direct");
  const [inkPrice, setInkPrice] = useState<number | null>(null);
  const [pages, setPages] = useState<number | null>(null);
  return (
    <div className="field">
      <span className="label">{label}</span>
      <div className="segmented" role="group" aria-label="How to enter ink cost">
        <button type="button" aria-pressed={mode === "direct"} onClick={() => setMode("direct")}>
          I know it
        </button>
        <button type="button" aria-pressed={mode === "work"} onClick={() => setMode("work")}>
          Work it out
        </button>
      </div>
      {mode === "direct" ? (
        <AmountInput prefix="₱" value={value} onChange={onChange} suffix="per side" decimals={4} placeholder="0.00" name="ink-cost" ariaLabel="Ink cost per side" />
      ) : (
        <>
          <AmountInput
            label="Ink price"
            prefix="₱"
            value={inkPrice}
            onChange={(v) => {
              setInkPrice(v);
              onChange(v != null && pages ? v / pages : null);
            }}
            suffix="bottles or cartridge"
          />
          <AmountInput
            label="Pages it prints"
            value={pages}
            integer
            onChange={(v) => {
              setPages(v);
              onChange(inkPrice != null && v ? inkPrice / v : null);
            }}
            suffix="pages of this size"
          />
          {value != null && <p className="derived">₱{rate(value)} per side</p>}
        </>
      )}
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

export function PrinterForm({
  initial,
  initialRates = [],
  suggestSize,
  onSaved,
  submitLabel = "Save printer",
}: {
  initial?: Partial<Printer>;
  initialRates?: InkRate[];
  suggestSize?: string | null;
  onSaved: (p: Printer) => void;
  submitLabel?: string;
}) {
  const { sb } = useApp();
  const [name, setName] = useState(initial?.name ?? "");
  const [wearMode, setWearMode] = useState<Printer["wear_mode"]>(initial?.wear_mode ?? "lifetime");
  const [wearDirect, setWearDirect] = useState<number | null>(initial?.wear_per_side ?? null);
  const [price, setPrice] = useState<number | null>(initial?.printer_price ?? null);
  const [lifetime, setLifetime] = useState<number | null>(initial?.lifetime_pages ?? null);
  const [rates, setRates] = useState<RateDraft[]>(
    initialRates.length
      ? initialRates.map((r) => ({ ...r, key: r.id }))
      : [{ key: "new-0", paper_size: suggestSize ?? null, color_mode: "color", cost_per_side: null }],
  );
  const [removed, setRemoved] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const wear =
    wearMode === "direct"
      ? wearDirect
      : price != null && lifetime
        ? wearPerSide({ mode: "lifetime", printerPrice: price, lifetimePages: lifetime })
        : null;
  const completeRates = rates.filter((r) => r.paper_size?.trim() && r.color_mode && r.cost_per_side != null);
  const dupes = new Set<string>();
  const hasDupes = completeRates.some((r) => {
    const k = `${norm(r.paper_size)}|${r.color_mode}`;
    if (dupes.has(k)) return true;
    dupes.add(k);
    return false;
  });
  const ready = name.trim() && wear != null && completeRates.length > 0 && !hasDupes;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      const p = await savePrinter(sb, {
        id: initial?.id,
        name,
        wear_mode: wearMode,
        wear_per_side: wearMode === "direct" ? wearDirect : null,
        printer_price: wearMode === "lifetime" ? price : null,
        lifetime_pages: wearMode === "lifetime" ? lifetime : null,
      });
      for (const id of removed) await deleteInkRate(sb, id);
      for (const r of completeRates) {
        await saveInkRate(sb, {
          printer_id: p.id,
          paper_size: r.paper_size!.trim(),
          color_mode: r.color_mode!,
          cost_per_side: r.cost_per_side!,
        });
      }
      onSaved(p);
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
      <div className="field">
        <label className="label" htmlFor="printer-name">
          Printer name
        </label>
        <div className="input">
          <input
            id="printer-name"
            name="printer-name"
            placeholder="e.g. A3 tank inkjet"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={120}
            autoComplete="off"
          />
        </div>
      </div>

      <div className="stack" style={{ gap: 14 }}>
        <span className="section-title">Ink cost per printed side</span>
        <p className="help">It depends on the paper size and whether the print is full color.</p>
        {rates.map((r, i) => (
          <div key={r.key} className="part" data-testid={`ink-rate-${i}`}>
            <SizeChips value={r.paper_size} onChange={(s) => update(r.key, { paper_size: s })} />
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
      </div>

      <div className="stack" style={{ gap: 12 }}>
        <span className="section-title">Printer wear per printed side</span>
        <p className="help">What the printer itself costs you each time it prints a side.</p>
        <div className="segmented" role="group" aria-label="How to enter wear">
          <button type="button" aria-pressed={wearMode === "lifetime"} onClick={() => setWearMode("lifetime")}>
            From printer price
          </button>
          <button type="button" aria-pressed={wearMode === "direct"} onClick={() => setWearMode("direct")}>
            I know it
          </button>
        </div>
        {wearMode === "lifetime" ? (
          <>
            <AmountInput label="Printer price" prefix="₱" value={price} onChange={setPrice} name="printer-price" />
            <AmountInput
              label="Pages it will print in its life"
              value={lifetime}
              onChange={setLifetime}
              integer
              suffix="pages"
              name="lifetime-pages"
            />
          </>
        ) : (
          <AmountInput prefix="₱" value={wearDirect} onChange={setWearDirect} suffix="per side" decimals={4} name="wear-direct" ariaLabel="Wear per side" />
        )}
        {wear != null && <p className="derived">₱{rate(wear)} wear per side</p>}
      </div>

      <ErrorText>{error}</ErrorText>
      <button className="btn" type="submit" disabled={!ready || busy}>
        {busy ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}
