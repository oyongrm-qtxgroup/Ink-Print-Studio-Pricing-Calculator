"use client";
import Link from "next/link";
import { useReady } from "@/components/AppProvider";
import { COLOR_LABEL } from "@/components/forms";
import { Screen, Tabs, TopBar } from "@/components/ui";
import { money, peso, rate, shopOverheadPerMinute } from "@/lib/calc";
import { pricePerMl } from "@/lib/ink";
import { inksOf, machineMonthlyWear, machinesWearPerMonth, materialUnitPrice, printerWear } from "@/lib/recipe";
import { CATEGORY_LABEL, MACHINE_KIND_LABEL, type Category, type Machine } from "@/lib/types";

export default function MaterialsPage() {
  return (
    <Screen>
      <Materials />
    </Screen>
  );
}

const ORDER: Category[] = ["paper", "binding", "extra", "packaging"];

function Materials() {
  const { library } = useReady();
  const s = library.settings!;
  const total = library.materials.length + library.machines.length;
  const wearMonth = machinesWearPerMonth(library);
  const kindOrder = ["printer", "laminator", "cutter", "heat_press", "other"];
  const machines = [...library.machines].sort((a, b) => kindOrder.indexOf(a.kind) - kindOrder.indexOf(b.kind) || a.name.localeCompare(b.name));

  return (
    <div className="app has-tabs">
      <TopBar title="Materials" aside="prices used everywhere" />
      <div className="body">
        <div className="btn-row">
          <Link className="btn ghost small" href="/materials/new">
            + Material
          </Link>
          <Link className="btn ghost small" href="/machines/new">
            + Machine
          </Link>
        </div>

        {ORDER.map((cat) => {
          const items = library.materials.filter((m) => m.category === cat);
          if (!items.length) return null;
          return (
            <section key={cat} className="stack" style={{ gap: 0 }} aria-label={CATEGORY_LABEL[cat]}>
              <h2 className="section-title">{CATEGORY_LABEL[cat]}</h2>
              <div className="list">
                {items.map((m) => (
                  <Link key={m.id} href={`/materials/${m.id}`} className="item two">
                    <div>
                      <span className="nm">{m.name}</span>
                      <small>
                        {m.category === "paper" ? `${m.paper_size} · ` : ""}pack of {money(m.pack_size).replace(/\.00$/, "")} at{" "}
                        {peso(m.pack_price)}
                      </small>
                    </div>
                    <span className="num">
                      {peso(materialUnitPrice(m))} / {m.category === "paper" ? "sheet" : "pc"}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          );
        })}

        <section className="stack" style={{ gap: 0 }} aria-label="Machines">
          <h2 className="section-title">Machines</h2>
          <div className="list">
            {machines.map((m) => (
              <Link key={m.id} href={`/machines/${m.id}`} className="item two">
                <div>
                  <span className="nm">{m.name}</span>
                  <small>
                    {MACHINE_KIND_LABEL[m.kind]}
                    {m.watts != null ? ` · ${money(m.watts).replace(/\.00$/, "")} W` : " · power not set"}
                  </small>
                  <MachineDetails machine={m} />
                </div>
                <span className="num">{wearLabel(m)}</span>
              </Link>
            ))}
            {machines.length === 0 && <p className="help">No machines yet. Add your printers, laminator, cutting machine and others.</p>}
          </div>
        </section>

        <section className="stack" style={{ gap: 0 }} aria-label="Time and overhead">
          <h2 className="section-title">Time and overhead</h2>
          <div className="list">
            <Link href="/settings" className="item two">
              <div>
                <span className="nm">My time</span>
                <small>what an hour is worth</small>
              </div>
              <span className="num">{peso(s.hour_value ?? 0)} / hr</span>
            </Link>
            <Link href="/settings" className="item two">
              <div>
                <span className="nm">Shop overhead</span>
                <small>
                  {peso(s.monthly_overhead ?? 0)} a month ÷ {s.hours_per_month} hours
                </small>
              </div>
              <span className="num">
                ₱{rate(shopOverheadPerMinute(s.monthly_overhead ?? 0, s.hours_per_month ?? 0))} / min
              </span>
            </Link>
            {wearMonth > 0 && (
              <div className="item two" data-testid="machine-wear-total">
                <div>
                  <span className="nm">Machine wear</span>
                  <small>
                    {peso(wearMonth)} a month ÷ {s.hours_per_month} hours
                  </small>
                </div>
                <span className="num">₱{rate(shopOverheadPerMinute(wearMonth, s.hours_per_month ?? 0))} / min</span>
              </div>
            )}
            <Link href="/settings" className="item two">
              <div>
                <span className="nm">Electricity</span>
                <small>from your latest bill</small>
              </div>
              <span className="num">{s.electricity_rate != null ? `₱${rate(s.electricity_rate)} / kWh` : "not set"}</span>
            </Link>
          </div>
        </section>

        <p className="help">
          Enter the pack price and pack size. The app works out the price per piece. When a price changes here, every saved product
          recalculates. {total === 0 ? "" : `${total} items in your library.`}
        </p>
      </div>
      <Tabs />
    </div>
  );
}

function wearLabel(m: Machine): string {
  if (m.wear_mode === "years") return `${peso(machineMonthlyWear(m))} / mo`;
  return `₱${rate(printerWear(m))} / side`;
}

function MachineDetails({ machine: m }: { machine: Machine }) {
  const { library } = useReady();
  const lines: string[] = [];
  if (m.wear_mode === "years") lines.push(`${peso(m.printer_price ?? 0)} over ${money(m.years ?? 0).replace(/\.00$/, "")} years`);
  else if (m.wear_mode === "lifetime") lines.push(`Wear ${peso(m.printer_price ?? 0)} ÷ ${money(m.lifetime_pages ?? 0).replace(/\.00$/, "")} pages`);
  else lines.push("Wear set per side");
  if (m.kind === "printer") {
    if (m.ink_mode === "bottles") {
      const inks = inksOf(library, m.id);
      lines.push(
        inks.length
          ? `${inks.length} inks: ${inks.map((i) => `${i.name} ₱${rate(pricePerMl(i))}/ml`).join(", ")}`
          : "Ink bottles not set",
      );
    } else {
      for (const r of library.inkRates.filter((x) => x.printer_id === m.id)) {
        lines.push(`Ink, ${COLOR_LABEL[r.color_mode].toLowerCase()} ${r.paper_size} side: ₱${rate(r.cost_per_side)}`);
      }
    }
  }
  return (
    <>
      {lines.map((l) => (
        <small key={l}>{l}</small>
      ))}
    </>
  );
}
