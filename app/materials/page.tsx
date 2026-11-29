"use client";
import Link from "next/link";
import { useReady } from "@/components/AppProvider";
import { COLOR_LABEL } from "@/components/forms";
import { Screen, Tabs, TopBar } from "@/components/ui";
import { money, peso, rate, shopOverheadPerMinute } from "@/lib/calc";
import { materialUnitPrice, printerWear } from "@/lib/recipe";
import { CATEGORY_LABEL, type Category } from "@/lib/types";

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
  const total = library.materials.length + library.printers.length;

  return (
    <div className="app has-tabs">
      <TopBar title="Materials" aside="prices used everywhere" />
      <div className="body">
        <div className="btn-row">
          <Link className="btn ghost small" href="/materials/new">
            + Material
          </Link>
          <Link className="btn ghost small" href="/printers/new">
            + Printer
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

        <section className="stack" style={{ gap: 0 }} aria-label="Printers and ink">
          <h2 className="section-title">Printers and ink</h2>
          <div className="list">
            {library.printers.map((p) => {
              const rates = library.inkRates.filter((r) => r.printer_id === p.id);
              return (
                <Link key={p.id} href={`/printers/${p.id}`} className="item two">
                  <div>
                    <span className="nm">{p.name}</span>
                    <small>
                      Wear ₱{rate(printerWear(p))} / side
                      {p.wear_mode === "lifetime" && p.printer_price != null && p.lifetime_pages
                        ? ` (${peso(p.printer_price)} ÷ ${money(p.lifetime_pages).replace(/\.00$/, "")} pages)`
                        : ""}
                    </small>
                    {rates.map((r) => (
                      <small key={r.id}>
                        Ink, {COLOR_LABEL[r.color_mode].toLowerCase()} {r.paper_size} side: ₱{rate(r.cost_per_side)}
                      </small>
                    ))}
                  </div>
                  <span className="num">{rates.length} ink</span>
                </Link>
              );
            })}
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
