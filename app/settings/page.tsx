"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useReady } from "@/components/AppProvider";
import { ElectricityRateInput } from "@/components/forms";
import { AmountInput, Chip, ErrorText, Screen, Tabs, TopBar } from "@/components/ui";
import { peso, rate, shopOverheadPerMinute } from "@/lib/calc";
import { saveSettings } from "@/lib/data";
import { DEFAULT_ML_FULL_A4 } from "@/lib/ink";

export default function SettingsPage() {
  return (
    <Screen>
      <SettingsForm />
    </Screen>
  );
}

const MARGINS = [0.2, 0.25, 0.3, 0.35, 0.4, 0.5];

function SettingsForm() {
  const { sb, library, reload } = useReady();
  const router = useRouter();
  const s = library.settings!;
  const [hour, setHour] = useState(s.hour_value);
  const [overhead, setOverhead] = useState(s.monthly_overhead);
  const [hours, setHours] = useState(s.hours_per_month);
  const [target, setTarget] = useState(s.target_margin);
  const [fuel, setFuel] = useState(s.delivery_fuel);
  const [kwhRate, setKwhRate] = useState(s.electricity_rate);
  const [inkMl, setInkMl] = useState<number | null>(s.ink_ml_full);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const valid = hour != null && overhead != null && hours != null && hours > 0 && (inkMl == null || (inkMl > 0 && inkMl <= 20));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    setError(null);
    setMsg(null);
    try {
      await saveSettings(sb, {
        hour_value: hour,
        monthly_overhead: overhead,
        hours_per_month: hours,
        target_margin: target,
        delivery_fuel: fuel,
        electricity_rate: kwhRate,
        ink_ml_full: inkMl ?? DEFAULT_ML_FULL_A4,
      });
      await reload();
      setMsg("Saved. Every product now uses these numbers.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="app has-tabs narrow">
      <TopBar title="Settings" aside="used by every product" />
      <form className="body" onSubmit={save}>
        <AmountInput label="Value of one hour of your time" prefix="₱" suffix="per hour" value={hour} onChange={setHour} name="hour-value" />
        <AmountInput label="Shop overhead a month" prefix="₱" suffix="a month" value={overhead} onChange={setOverhead} name="monthly-overhead" />
        <p className="help">Rent, internet, lights, aircon and the like. Machines are counted on their own: their wear and power are worked out from each machine.</p>
        <AmountInput label="Working hours a month" value={hours} onChange={setHours} suffix="hours" integer name="hours-per-month" />
        {overhead != null && hours ? (
          <p className="derived">
            {peso(overhead)} ÷ {hours} hours = ₱{rate(shopOverheadPerMinute(overhead, hours))} a minute
          </p>
        ) : null}
        <div className="field">
          <span className="label">Target margin</span>
          <div className="chips">
            {MARGINS.map((m) => (
              <Chip key={m} on={Math.abs(target - m) < 1e-9} onClick={() => setTarget(m)}>
                {Math.round(m * 100)}%
              </Chip>
            ))}
          </div>
          <p className="help">Shown next to each product&apos;s margin. Margins of 30% and up show green.</p>
        </div>
        <ElectricityRateInput value={kwhRate} onChange={setKwhRate} />
        <div className="field">
          <AmountInput label="Ink for one full-page A4 photo" value={inkMl} onChange={setInkMl} suffix="ml" decimals={3} name="ink-ml-full" />
          <p className="help">
            Used with your ink bottle prices. Most inkjets use 0.5 to 1.2 ml for a full A4 photo; {DEFAULT_ML_FULL_A4} ml is the starting
            estimate. If your ink runs out sooner than the app expects, raise it a little.
          </p>
        </div>
        <AmountInput
          label="Fuel for one delivery by motorcycle"
          prefix="₱"
          value={fuel}
          onChange={setFuel}
          suffix="per trip"
          name="delivery-fuel"
        />
        <p className="help">Taken off an order&apos;s profit only when you deliver it yourselves.</p>
        <ErrorText>{error}</ErrorText>
        {msg && (
          <p className="notice good" role="status">
            {msg}
          </p>
        )}
        <button className="btn" type="submit" disabled={!valid || busy}>
          {busy ? "Saving…" : "Save settings"}
        </button>
        <button
          className="btn quiet"
          type="button"
          onClick={async () => {
            await sb.auth.signOut();
            router.replace("/login");
          }}
        >
          Sign out
        </button>
      </form>
      <Tabs />
    </div>
  );
}
