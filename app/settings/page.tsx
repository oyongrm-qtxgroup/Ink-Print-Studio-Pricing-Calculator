"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useReady } from "@/components/AppProvider";
import { ElectricityRateInput } from "@/components/forms";
import { BudgetMeter, NotReady } from "@/components/ideas";
import { AmountInput, Chip, ErrorText, Screen, Tabs, TopBar } from "@/components/ui";
import { peso, rate, shopOverheadPerMinute } from "@/lib/calc";
import { saveSettings } from "@/lib/data";
import { aboutPesos, DEFAULT_MONTHLY_LIMIT, ROUGH_COST } from "@/lib/ai/usage";
import { isNotReady, monthSpend } from "@/lib/ideas-data";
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
  // Missing until the design fee's database update: then the fields are not shown.
  const designReady = s.design_fee !== undefined;
  const [designFee, setDesignFee] = useState<number | null>(s.design_fee ?? null);
  const [freeFrom, setFreeFrom] = useState<number | null>(s.design_free_from ?? null);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const valid =
    hour != null &&
    overhead != null &&
    hours != null &&
    hours > 0 &&
    (inkMl == null || (inkMl > 0 && inkMl <= 20)) &&
    (freeFrom == null || (freeFrom >= 1 && freeFrom <= 100000));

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
        ...(designReady ? { design_fee: designFee, design_free_from: freeFrom } : {}),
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
      <div className="body">
        <form className="settings-form" onSubmit={save}>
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
          {designReady && (
            <div className="field-pair" data-testid="design-rule">
              <AmountInput label="Design fee" prefix="₱" suffix="an order" value={designFee} onChange={setDesignFee} name="design-fee" />
              <AmountInput label="Design is free from" suffix="sheets" integer value={freeFrom} onChange={setFreeFrom} name="design-free-from" />
              <p className="help">
                {designFee
                  ? freeFrom
                    ? `A new order that prints fewer than ${freeFrom} sheets gets the ${peso(designFee)} fee by itself. `
                    : `Every new order gets the ${peso(designFee)} fee by itself. `
                  : "No fee is added by itself; add one on an order when it needs it. "}
                You can switch it on or off, or change it, on any order. It is all profit.
              </p>
            </div>
          )}
          <ErrorText>{error}</ErrorText>
          {msg && (
            <p className="notice good" role="status">
              {msg}
            </p>
          )}
          <button className="btn" type="submit" disabled={!valid || busy}>
            {busy ? "Saving…" : "Save settings"}
          </button>
        </form>
        <AiBudget />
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
      </div>
      <Tabs />
    </div>
  );
}

const LIMIT_MAX = 1000;

/** What the AI spent this month, and the monthly limit that keeps it inside the free credit. */
function AiBudget() {
  const { sb, library, reload } = useReady();
  const saved = library.settings?.ai_monthly_limit ?? DEFAULT_MONTHLY_LIMIT;
  const [spent, setSpent] = useState<number | null>(null);
  const [notReady, setNotReady] = useState(false);
  const [limit, setLimit] = useState<number | null>(saved);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    monthSpend(sb).then(setSpent, (e) => (isNotReady(e) ? setNotReady(true) : setError(e instanceof Error ? e.message : "Could not load the AI spending.")));
  }, [sb]);

  const valid = limit != null && limit >= 0 && limit <= LIMIT_MAX;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    setError(null);
    setMsg(null);
    try {
      await saveSettings(sb, { ai_monthly_limit: limit });
      await reload();
      setMsg(limit === 0 ? "Saved. The AI is off until you raise the limit." : "Saved.");
    } catch (err) {
      if (isNotReady(err)) setNotReady(true);
      else setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  const costs: [string, number][] = [
    ["6 season ideas, with their pictures", ROUGH_COST.season + 6 * ROUGH_COST.sketch],
    ["4 ideas for something someone asked for", ROUGH_COST.ask + 4 * ROUGH_COST.sketch],
    ["An idea's full guide and its big picture", ROUGH_COST.kit + ROUGH_COST.mockup],
    ["Pictures for every step", ROUGH_COST.steps],
    ["A print-and-cut sheet", ROUGH_COST.template],
    ["A picture to post", ROUGH_COST.post],
  ];

  return (
    <form className="settings-form" id="ai" onSubmit={save} aria-labelledby="ai-title">
      <h2 className="section-title" id="ai-title">
        AI ideas
      </h2>
      {notReady ? <NotReady /> : spent === null ? null : <BudgetMeter spent={spent} limit={library.settings?.ai_monthly_limit} />}
      <AmountInput label="Monthly limit for the AI" prefix="US$" suffix="a month" value={limit} onChange={setLimit} name="ai-limit" />
      {limit != null && limit > 0 && <p className="derived">{aboutPesos(limit)} a month at most</p>}
      <p className="help">When 80% of it is used, each AI request asks you first. At the limit, the AI rests until the 1st of the month. Set 0 to turn the AI off.</p>
      <div className="ai-costs" data-testid="ai-costs">
        <span className="label">What things cost, roughly</span>
        <div className="rows">
          {costs.map(([what, usd]) => (
            <div className="r" key={what}>
              <span>{what}</span>
              <span>{aboutPesos(usd)}</span>
            </div>
          ))}
        </div>
        <p className="help">Anything already made opens again for free. Reading a photo on New product costs a few centavos.</p>
      </div>
      <ErrorText>{error}</ErrorText>
      {msg && (
        <p className="notice good" role="status">
          {msg}
        </p>
      )}
      <button className="btn ghost" type="submit" disabled={!valid || busy || limit === saved}>
        {busy ? "Saving…" : "Save the AI limit"}
      </button>
    </form>
  );
}
