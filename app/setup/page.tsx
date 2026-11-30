"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { ElectricityRateInput, MachineForm, MaterialForm } from "@/components/forms";
import { AmountInput, Chip, ErrorText, Screen } from "@/components/ui";
import { peso, rate, shopOverheadPerMinute } from "@/lib/calc";
import { saveSettings } from "@/lib/data";

const HOURS = [80, 120, 160, 200];

export default function SetupPage() {
  return (
    <Screen requireSetup={false}>
      <Setup />
    </Screen>
  );
}

function Setup() {
  const { sb, library, reload } = useApp();
  const router = useRouter();
  const s = library!.settings;
  const firstPaper = library!.materials.find((m) => m.category === "paper");
  const firstStep = s?.hour_value == null ? 0 : s.monthly_overhead == null ? 1 : !firstPaper ? 2 : 3;
  const [step, setStep] = useState(firstStep);
  const [hour, setHour] = useState<number | null>(s?.hour_value ?? null);
  const [overhead, setOverhead] = useState<number | null>(s?.monthly_overhead ?? null);
  const [hours, setHours] = useState<number | null>(s?.hours_per_month ?? null);
  const [kwhRate, setKwhRate] = useState<number | null>(s?.electricity_rate ?? null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (library?.settings?.setup_done) router.replace("/");
  }, [library, router]);

  async function save(patch: Parameters<typeof saveSettings>[1], next: number) {
    setBusy(true);
    setError(null);
    try {
      await saveSettings(sb, patch);
      await reload();
      setStep(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  const titles = ["Your time", "Shop overhead", "Your first paper", "Your first printer"];

  return (
    <div className="app">
      <div className="hello" style={{ paddingTop: 24 }}>
        <div className="steps" aria-label={`Step ${step + 1} of 4`}>
          {titles.map((t, i) => (
            <i key={t} className={i <= step ? "on" : ""} />
          ))}
        </div>
        <span className="label">
          Setup · step {step + 1} of 4
        </span>
        <h1 style={{ fontSize: 26 }}>{titles[step]}</h1>
      </div>
      <div className="body">
        {step === 0 && (
          <form
            className="stack"
            style={{ gap: 16 }}
            onSubmit={(e) => {
              e.preventDefault();
              if (hour != null) void save({ hour_value: hour }, 1);
            }}
          >
            <p>What is one hour of your work worth? It is counted as a cost, and shown again as money you keep.</p>
            <AmountInput label="Value of one hour" prefix="₱" suffix="per hour" value={hour} onChange={setHour} autoFocus name="hour-value" />
            <ErrorText>{error}</ErrorText>
            <button className="btn" type="submit" disabled={hour == null || busy}>
              Next
            </button>
          </form>
        )}

        {step === 1 && (
          <form
            className="stack"
            style={{ gap: 16 }}
            onSubmit={(e) => {
              e.preventDefault();
              if (overhead != null && hours) void save({ monthly_overhead: overhead, hours_per_month: hours, electricity_rate: kwhRate }, 2);
            }}
          >
            <p>
              The shop&apos;s share of rent, internet, lights, aircon and the like for a month, and how many hours you work in a month.
              Machines are counted on their own, from their power and the rate on your bill.
            </p>
            <AmountInput label="Shop overhead a month" prefix="₱" suffix="a month" value={overhead} onChange={setOverhead} name="monthly-overhead" />
            <div className="field">
              <AmountInput label="Working hours a month" value={hours} onChange={setHours} suffix="hours" integer name="hours-per-month" />
              <div className="chips">
                {HOURS.map((h) => (
                  <Chip key={h} on={hours === h} onClick={() => setHours(h)}>
                    {h} hours
                  </Chip>
                ))}
              </div>
            </div>
            {overhead != null && hours ? (
              <p className="derived">
                {peso(overhead)} a month ÷ {hours} hours = ₱{rate(shopOverheadPerMinute(overhead, hours))} a minute
              </p>
            ) : null}
            <ElectricityRateInput label="Electricity rate · optional" value={kwhRate} onChange={setKwhRate} />
            <ErrorText>{error}</ErrorText>
            <div className="btn-row">
              <button className="btn ghost" type="button" onClick={() => setStep(0)}>
                Back
              </button>
              <button className="btn" type="submit" disabled={overhead == null || !hours || busy}>
                Next
              </button>
            </div>
          </form>
        )}

        {step === 2 && (
          <div className="stack" style={{ gap: 16 }}>
            <p>Add one paper you use, the way you buy it. You can add the rest later from Materials.</p>
            <MaterialForm
              fixedCategory="paper"
              initial={firstPaper}
              submitLabel="Save paper and continue"
              onSaved={async () => {
                await reload();
                setStep(3);
              }}
            />
            <button className="btn quiet" type="button" onClick={() => setStep(1)}>
              Back
            </button>
          </div>
        )}

        {step === 3 && (
          <div className="stack" style={{ gap: 16 }}>
            <p>
              Add the printer you use most: its ink bottles, what you paid, and how many years you expect to use it. Laminators, cutting
              machines and others can be added later from Materials.
            </p>
            <MachineForm
              fixedKind="printer"
              suggestSize={firstPaper?.paper_size ?? null}
              submitLabel="Finish setup"
              onSaved={async () => {
                await saveSettings(sb, { setup_done: true });
                await reload();
                router.replace("/");
              }}
            />
            <button className="btn quiet" type="button" onClick={() => setStep(2)}>
              Back
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
