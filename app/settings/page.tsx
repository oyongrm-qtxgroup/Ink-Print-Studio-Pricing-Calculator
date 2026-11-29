"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useReady } from "@/components/AppProvider";
import { AmountInput, Chip, ErrorText, Screen, Tabs, TopBar } from "@/components/ui";
import { peso, rate, shopOverheadPerMinute } from "@/lib/calc";
import { saveSettings } from "@/lib/data";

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
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const valid = hour != null && overhead != null && hours != null && hours > 0;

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
    <div className="app has-tabs">
      <TopBar title="Settings" aside="used by every product" />
      <form className="body" onSubmit={save}>
        <AmountInput label="Value of one hour of your time" prefix="₱" suffix="per hour" value={hour} onChange={setHour} name="hour-value" />
        <AmountInput label="Shop overhead a month" prefix="₱" suffix="a month" value={overhead} onChange={setOverhead} name="monthly-overhead" />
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
