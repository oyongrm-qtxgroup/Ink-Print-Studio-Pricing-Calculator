"use client";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useReady } from "@/components/AppProvider";
import { Breakdown } from "@/components/Breakdown";
import { PartsStep, partsGaps } from "@/components/PartsStep";
import { AmountInput, Chip, ErrorText, Screen, Stepper, TopBar, Tabs } from "@/components/ui";
import { peso, round2 } from "@/lib/calc";
import { saveProduct, saveSettings, signedPhotoUrls } from "@/lib/data";
import { dropDraft, getDraft, putDraft, type Draft, type DraftStep } from "@/lib/draft";
import { emptyProduct, normalizeProduct, sheetYield } from "@/lib/recipe";
import type { Library, Product } from "@/lib/types";

export default function EditPage() {
  return (
    <Screen>
      <Editor />
    </Screen>
  );
}

const MINUTE_CHIPS = [5, 10, 15, 20, 30, 45, 60];

function startDraft(id: string, products: Product[], library: Library): Draft {
  // Drafts and products from before each printed part had its own printer are brought up to date here.
  const existing = getDraft(id);
  if (existing) return { ...existing, product: normalizeProduct(existing.product, library) };
  const saved = products.find((p) => p.id === id);
  if (saved) return { product: normalizeProduct(structuredClone(saved), library), meta: { source: "edit" }, step: "parts" };
  return { product: emptyProduct(id), meta: { source: "manual" }, step: "parts" };
}

function Editor() {
  const { id } = useParams<{ id: string }>();
  const { sb, library, products, reload } = useReady();
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>(() => startDraft(id, products, library));
  const [photoUrl, setPhotoUrl] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [fuel, setFuel] = useState<number | null>(library.settings?.delivery_fuel ?? null);

  useEffect(() => putDraft(draft), [draft]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [draft.step]);
  useEffect(() => {
    const first = draft.product.photos[0];
    if (!first) return;
    void signedPhotoUrls(sb, [first]).then((m) => setPhotoUrl(m[first]));
  }, [sb, draft.product.photos]);

  const p = draft.product;
  const update = (fn: (p: Product) => Product) => setDraft((d) => ({ ...d, product: fn(d.product) }));
  const go = (step: DraftStep) => setDraft((d) => ({ ...d, step }));
  const gaps = partsGaps(p, library);
  const isSaved = products.some((x) => x.id === p.id);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await saveProduct(sb, p);
      await reload();
      dropDraft(p.id);
      router.replace(`/products/${p.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
      setSaving(false);
    }
  }

  function switchToAiDraft() {
    const alt = draft.meta.aiAlternative;
    if (!alt) return;
    setDraft({ product: normalizeProduct({ ...alt, id: p.id, photos: p.photos }, library), meta: { ...draft.meta, source: "ai", templateMatch: null, aiAlternative: null }, step: "parts" });
  }

  if (draft.step === "parts") {
    return (
      <div className="app has-bar narrow">
        <TopBar
          title={draft.meta.source === "ai" || draft.meta.templateMatch ? "Is this right?" : isSaved ? "Edit recipe" : "What is it made of?"}
          aside={gaps.length === 0 ? "all answered" : `${gaps.length} left to answer`}
          back={() => (isSaved ? router.push(`/products/${p.id}`) : router.push("/"))}
        />
        <div className="body">
          {draft.meta.templateMatch && (
            <div className="notice ai" role="status">
              <span>
                These photos look like your template <b>“{draft.meta.templateMatch.name}”</b>, so its recipe is loaded.
              </span>
              {draft.meta.aiAlternative && (
                <button type="button" className="link-btn" style={{ alignSelf: "flex-start" }} onClick={switchToAiDraft}>
                  Use the AI&apos;s draft instead
                </button>
              )}
            </div>
          )}
          <PartsStep draft={draft} library={library} update={update} photoUrl={photoUrl} />
        </div>
        <div className="actionbar">
          <button className="btn" type="button" disabled={gaps.length > 0 || !p.name.trim()} onClick={() => go("time")}>
            {gaps.length > 0 ? `Answer ${gaps.length} more` : !p.name.trim() ? "Add a product name" : "Looks right"}
          </button>
        </div>
        <Tabs desktopOnly />
      </div>
    );
  }

  if (draft.step === "time") {
    const ready = p.minutes_per_piece != null && p.selling_price != null && p.selling_price > 0;
    // Made several to a sheet: her time is for a whole sheet, and an order is printed by the sheet.
    const perSheet = sheetYield(p);
    const orderRuns = perSheet > 1 && p.order_pieces ? Math.ceil(p.order_pieces / perSheet) : null;
    const orderRoom = orderRuns != null ? orderRuns * perSheet - p.order_pieces! : 0;
    return (
      <div className="app has-bar narrow">
        <TopBar title="Time and price" aside="last step" back={() => go("parts")} />
        <div className="body">
          <div className="field">
            <span className="label">{perSheet > 1 ? `Time to make one sheet of ${perSheet}` : "Time to make one"}</span>
            <div className="timer">
              <b data-testid="minutes">{p.minutes_per_piece != null ? `${p.minutes_per_piece} min` : "– min"}</b>
              <Stepper
                label="minutes"
                value={p.minutes_per_piece}
                min={0}
                onChange={(v) => update((x) => ({ ...x, minutes_per_piece: v }))}
              />
              <div className="chips" style={{ justifyContent: "center" }}>
                {MINUTE_CHIPS.map((m) => (
                  <Chip key={m} on={p.minutes_per_piece === m} onClick={() => update((x) => ({ ...x, minutes_per_piece: m }))}>
                    {m} min
                  </Chip>
                ))}
              </div>
              <span className="help">
                {perSheet > 1
                  ? `Cutting and packing all ${perSheet} pieces from one sheet${
                      p.minutes_per_piece != null ? ` · ${round2(p.minutes_per_piece / perSheet)} min for each piece` : ""
                    }`
                  : "Assembly, cutting and packing for one piece"}{" "}
                · your hour is set at {peso(library.settings?.hour_value ?? 0)}
              </span>
            </div>
          </div>
          <AmountInput
            label="Selling price"
            prefix="₱"
            suffix="per piece"
            value={p.selling_price}
            onChange={(v) => update((x) => ({ ...x, selling_price: v }))}
            name="selling-price"
          />
          <div className="field">
            <span className="label">Pieces in this order · optional</span>
            <div className="row" style={{ flexWrap: "wrap" }}>
              <Stepper label="pieces" value={p.order_pieces} min={1} onChange={(v) => update((x) => ({ ...x, order_pieces: v }))} />
              {p.order_pieces != null && (
                <button type="button" className="link-btn" onClick={() => update((x) => ({ ...x, order_pieces: null }))}>
                  Clear
                </button>
              )}
            </div>
            {orderRuns != null && (
              <span className="help" data-testid="order-sheets-hint">
                {orderRuns} {orderRuns === 1 ? "sheet" : "sheets"} at {perSheet} to a sheet
                {orderRoom > 0 ? `, room for ${orderRoom} more on the last` : ""}
              </span>
            )}
            <div className="chips">
              {[10, 20, 50, 100].map((n) => (
                <Chip key={n} on={p.order_pieces === n} onClick={() => update((x) => ({ ...x, order_pieces: n }))}>
                  {n}
                </Chip>
              ))}
            </div>
          </div>
          <div className="field">
            <span className="label">Delivery</span>
            <div className="chips">
              <Chip on={p.delivery === "customer"} onClick={() => update((x) => ({ ...x, delivery: "customer" }))}>
                Customer pays
              </Chip>
              <Chip on={p.delivery === "we_deliver"} onClick={() => update((x) => ({ ...x, delivery: "we_deliver" }))}>
                We deliver{library.settings?.delivery_fuel != null ? ` · ${peso(library.settings.delivery_fuel)} fuel` : ""}
              </Chip>
            </div>
            {p.delivery === "we_deliver" && library.settings?.delivery_fuel == null && (
              <div className="ask">
                <AmountInput label="Fuel for one motorcycle trip" prefix="₱" value={fuel} onChange={setFuel} name="fuel" />
                <button
                  type="button"
                  className="btn small"
                  disabled={fuel == null}
                  onClick={async () => {
                    await saveSettings(sb, { delivery_fuel: fuel });
                    await reload();
                  }}
                >
                  Save fuel amount
                </button>
              </div>
            )}
          </div>
        </div>
        <div className="actionbar">
          <button className="btn" type="button" disabled={!ready} onClick={() => go("breakdown")}>
            {p.minutes_per_piece == null ? "Set the time" : !ready ? "Set the price" : "Show profit"}
          </button>
        </div>
        <Tabs desktopOnly />
      </div>
    );
  }

  return (
    <div className="app has-bar narrow">
      <TopBar title={p.name || "Breakdown"} aside="per piece" back={() => go("time")} />
      <div className="body">
        <Breakdown
          product={p}
          library={library}
          onOrderChange={(pieces, delivery) => update((x) => ({ ...x, order_pieces: pieces, delivery }))}
          onUsePrice={(price) => update((x) => ({ ...x, selling_price: price }))}
        />
        <label className="row" style={{ minHeight: 48 }}>
          <input
            type="checkbox"
            checked={p.is_template}
            onChange={(e) => update((x) => ({ ...x, is_template: e.target.checked }))}
            style={{ width: 24, height: 24, accentColor: "var(--cyan)" }}
          />
          <span>Keep as a template, so the next one like it takes two taps</span>
        </label>
        <ErrorText>{error}</ErrorText>
      </div>
      <div className="actionbar">
        <button className="btn" type="button" disabled={saving} onClick={save}>
          {saving ? "Saving…" : "Save product"}
        </button>
      </div>
      <Tabs desktopOnly />
    </div>
  );
}
