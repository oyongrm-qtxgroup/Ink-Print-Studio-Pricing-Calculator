"use client";
// Prices and power the app still needs, typed once where they are missing and saved for next time.
import { useState } from "react";
import { rate } from "@/lib/calc";
import { saveInkRate, saveMachineWatts, saveSettings } from "@/lib/data";
import type { Missing } from "@/lib/recipe";
import type { Library } from "@/lib/types";
import type { useApp } from "../AppProvider";
import { COLOR_LABEL, ElectricityRateInput, InkCostInput } from "../forms";
import { AmountInput, ErrorText } from "../ui";

export function InkGap({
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

export function WattsGap({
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

export function RateGap({ onSaved, sb }: { onSaved: () => Promise<void>; sb: ReturnType<typeof useApp>["sb"] }) {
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
