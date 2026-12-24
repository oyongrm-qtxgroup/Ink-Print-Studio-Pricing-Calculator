"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef } from "react";
import { useReady } from "@/components/AppProvider";
import { Fab } from "@/components/Fab";
import { COLOR_LABEL, inkSwatch } from "@/components/forms";
import { CATEGORY_ICON, MACHINE_ICON } from "@/components/icons";
import { Picture } from "@/components/scene/Drawing";
import { Screen, Swatch, Tabs, Tile, TopBar } from "@/components/ui";
import "@/components/lists.css";
import { money, peso, rate, shopOverheadPerMinute } from "@/lib/calc";
import { pricePerMl } from "@/lib/ink";
import { CATEGORY_ORDER, FILTER_LABEL, libraryGroups, materialsHref, parseFilter, withFilter, type LibraryFilter } from "@/lib/library";
import { inksOf, machineMonthlyWear, machinesWearPerMonth, materialUnitPrice, printerWear } from "@/lib/recipe";
import { CATEGORY_LABEL, isSheet, MACHINE_KIND_LABEL, unitOf, type Machine, type Material } from "@/lib/types";
import { isCounted, packLabel, UNIT_INFO } from "@/lib/units";

export default function MaterialsPage() {
  return (
    <Screen>
      <Suspense>
        <Materials />
      </Suspense>
    </Screen>
  );
}

const KIND_ORDER = ["printer", "laminator", "cutter", "heat_press", "other"];

function Materials() {
  const { library } = useReady();
  const router = useRouter();
  const filter = parseFilter(useSearchParams().get("show"));
  const s = library.settings!;
  const toPrice = library.toPrice ?? [];
  const total = library.materials.length + toPrice.length + library.machines.length;
  const wearMonth = machinesWearPerMonth(library);
  const machines = [...library.machines].sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.name.localeCompare(b.name));
  const groups = libraryGroups(library);
  const shows = (f: LibraryFilter) => filter === "all" || filter === f;
  const isCategory = (CATEGORY_ORDER as string[]).includes(filter);

  // Keep the chosen pill in view when the page opens on a filter further along the row.
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    strip.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [filter]);

  // What can be added from this filter: a material (of the kind shown), a machine, or either from All.
  const addMaterial = filter === "all" || isCategory ? withFilter("/materials/new", filter, isCategory ? { category: filter } : {}) : null;
  const addMachine = filter === "all" || filter === "machines" ? withFilter("/machines/new", filter) : null;

  return (
    <div className={`app has-tabs${addMaterial || addMachine ? " has-fab" : ""}`}>
      <TopBar
        place
        title="Materials"
        aside="prices used everywhere"
        action={
          (addMaterial || addMachine) && (
            <div className="btn-row">
              {addMaterial && (
                <Link className="btn ghost small" href={addMaterial}>
                  + Material
                </Link>
              )}
              {addMachine && (
                <Link className="btn ghost small" href={addMachine}>
                  + Machine
                </Link>
              )}
            </div>
          )
        }
      />
      <div className="body">
        <div className="filter-bar period-bar">
          <div className="filter-strip" role="group" aria-label="Show" ref={strip}>
            {groups.map((g) => (
              <button
                key={g.key}
                type="button"
                className="chip"
                aria-pressed={filter === g.key}
                onClick={() => router.replace(materialsHref(g.key), { scroll: false })}
              >
                <Swatch kind={g.key} />
                {g.label}{" "}
                <span className="count">{g.count}</span>
              </button>
            ))}
          </div>
        </div>
        {toPrice.length > 0 && (filter === "all" || toPrice.some((t) => t.category === filter)) && (
          <div className="to-price-note help" data-testid="to-price-note">
            <Picture art="waiting" width={84} />
            <p>
              {(() => {
                const n = filter === "all" ? toPrice.length : toPrice.filter((t) => t.category === filter).length;
                return `${n} ${n === 1 ? "material is" : "materials are"} waiting for a price. Tap one to add its pack price; products can use it once it has one.`;
              })()}
            </p>
          </div>
        )}

        <div className="sections">
        {CATEGORY_ORDER.map((cat) => {
          if (!shows(cat)) return null;
          const items = library.materials.filter((m) => m.category === cat);
          const waiting = toPrice.filter((m) => m.category === cat);
          if (!items.length && !waiting.length) {
            // In All, empty kinds are left out; on their own pill they say what to add.
            if (filter === "all") return null;
            return (
              <div key={cat} className="empty" data-testid="filter-empty">
                <Tile kind={cat} icon={CATEGORY_ICON[cat]} />
                <h2>No {CATEGORY_LABEL[cat].toLowerCase()} yet</h2>
                <p>Add the {CATEGORY_LABEL[cat].toLowerCase()} you buy, with its pack price and pack size.</p>
                <Link className="btn small" href={withFilter("/materials/new", filter, { category: cat })}>
                  + Add {CATEGORY_LABEL[cat].toLowerCase()}
                </Link>
              </div>
            );
          }
          return (
            <section key={cat} className="stack" style={{ gap: 0 }} aria-label={CATEGORY_LABEL[cat]}>
              <h2 className="section-title">
                <Swatch kind={cat} size="md" />
                {CATEGORY_LABEL[cat]}
              </h2>
              <div className="list">
                {items.map((m) => (
                  <Link key={m.id} href={withFilter(`/materials/${m.id}`, filter)} className="item tiled">
                    <Tile kind={cat} icon={CATEGORY_ICON[cat]} />
                    <div>
                      <span className="nm">{m.name}</span>
                      <small>
                        {isSheet(m) ? `${m.paper_size}, ` : ""}
                        {isCounted(unitOf(m))
                          ? `${money(m.pack_size).replace(/\.00$/, "")} in a pack`
                          : packLabel(m.pack_size, unitOf(m))}{" "}
                        for {peso(m.pack_price)}
                      </small>
                    </div>
                    <UnitPrice material={m} />
                  </Link>
                ))}
                {waiting.map((m) => (
                  <Link key={m.id} href={withFilter(`/materials/${m.id}`, filter)} className="item tiled to-price" data-testid="to-price">
                    <Tile kind={cat} icon={CATEGORY_ICON[cat]} />
                    <div>
                      <span className="nm">{m.name}</span>
                      <small>{m.paper_size ? `${m.paper_size}, no price yet` : "No price yet"}</small>
                    </div>
                    <span className="price">
                      <span className="pill add-price">Add price</span>
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          );
        })}

        {shows("machines") && (
          <section className="stack" style={{ gap: 0 }} aria-label="Machines">
            <h2 className="section-title">
              <Swatch kind="machines" size="md" />
              Machines
            </h2>
            <div className="list">
              {machines.map((m) => (
                <Link key={m.id} href={withFilter(`/machines/${m.id}`, filter)} className="item tiled top-align">
                  <Tile kind="machines" icon={MACHINE_ICON[m.kind]} />
                  <div>
                    <span className="nm">{m.name}</span>
                    <small>
                      {MACHINE_KIND_LABEL[m.kind]}
                      {m.watts != null ? `, ${money(m.watts).replace(/\.00$/, "")} W` : ", power not set"}
                    </small>
                    <MachineDetails machine={m} />
                  </div>
                  <WearPrice machine={m} />
                </Link>
              ))}
              {machines.length === 0 && <p className="help">No machines yet. Add your printers, laminator, cutting machine and others.</p>}
            </div>
          </section>
        )}

        {shows("shop") && (
          <section className="stack" style={{ gap: 0 }} aria-label={FILTER_LABEL.shop}>
            <h2 className="section-title">
              <Swatch kind="shop" size="md" />
              {FILTER_LABEL.shop}
            </h2>
            <div className="list">
              <Link href="/settings" className="item tiled">
                <Tile kind="shop" icon="clock" />
                <div>
                  <span className="nm">My time</span>
                  <small>what an hour is worth</small>
                </div>
                <span className="price">
                  <b>{peso(s.hour_value ?? 0)}</b> <small>an hour</small>
                </span>
              </Link>
              <Link href="/settings" className="item tiled">
                <Tile kind="shop" icon="shop" />
                <div>
                  <span className="nm">Shop overhead</span>
                  <small>
                    {peso(s.monthly_overhead ?? 0)} a month ÷ {s.hours_per_month} hours
                  </small>
                </div>
                <span className="price">
                  <b>₱{rate(shopOverheadPerMinute(s.monthly_overhead ?? 0, s.hours_per_month ?? 0))}</b> <small>a minute</small>
                </span>
              </Link>
              {wearMonth > 0 && (
                <div className="item tiled" data-testid="machine-wear-total">
                  <Tile kind="shop" icon="wear" />
                  <div>
                    <span className="nm">Machine wear</span>
                    <small>
                      {peso(wearMonth)} a month ÷ {s.hours_per_month} hours
                    </small>
                  </div>
                  <span className="price">
                    <b>₱{rate(shopOverheadPerMinute(wearMonth, s.hours_per_month ?? 0))}</b> <small>a minute</small>
                  </span>
                </div>
              )}
              <Link href="/settings" className="item tiled">
                <Tile kind="shop" icon="power" />
                <div>
                  <span className="nm">Electricity</span>
                  <small>from your latest bill</small>
                </div>
                <span className="price">
                  {s.electricity_rate != null ? (
                    <>
                      <b>₱{rate(s.electricity_rate)}</b> <small>a kWh</small>
                    </>
                  ) : (
                    <small>not set</small>
                  )}
                </span>
              </Link>
            </div>
          </section>
        )}

        </div>

        {filter === "all" && (
          <p className="help">
            {library.materials.some((m) => !isCounted(unitOf(m)))
              ? "Enter what a pack or roll costs and how much is in it. The app works out the price per piece, meter or ml."
              : "Enter the pack price and pack size. The app works out the price per piece."}{" "}
            When a price changes here, every saved product recalculates. {total === 0 ? "" : `${total} items in your library.`}
          </p>
        )}
      </div>
      {addMaterial && addMachine ? (
        <Fab
          label="Add"
          choices={[
            { label: "New material", icon: "paper", href: addMaterial },
            { label: "New machine", icon: "printer", href: addMachine },
          ]}
        />
      ) : addMaterial ? (
        <Fab label="New material" href={addMaterial} />
      ) : addMachine ? (
        <Fab label="New machine" href={addMachine} />
      ) : null}
      <Tabs />
    </div>
  );
}

/** Price of one sheet, piece, meter or foot. A measured one keeps its small decimals (₱0.995 a meter). */
function UnitPrice({ material: m }: { material: Material }) {
  const u = unitOf(m);
  if (isCounted(u)) {
    return (
      <span className="price">
        <b>{peso(materialUnitPrice(m))}</b> <small>{isSheet(m) ? "a sheet" : "each"}</small>
      </span>
    );
  }
  return (
    <span className="price" data-testid="unit-price">
      <b>₱{rate(materialUnitPrice(m))}</b> <small>{UNIT_INFO[u].per}</small>
    </span>
  );
}

function WearPrice({ machine: m }: { machine: Machine }) {
  return m.wear_mode === "years" ? (
    <span className="price">
      <b>{peso(machineMonthlyWear(m))}</b> <small>a month</small>
    </span>
  ) : (
    <span className="price">
      <b>₱{rate(printerWear(m))}</b> <small>wear a side</small>
    </span>
  );
}

function MachineDetails({ machine: m }: { machine: Machine }) {
  const { library } = useReady();
  const lines: string[] = [];
  if (m.wear_mode === "years") lines.push(`${peso(m.printer_price ?? 0)} over ${money(m.years ?? 0).replace(/\.00$/, "")} years`);
  else if (m.wear_mode === "lifetime") lines.push(`Wear ${peso(m.printer_price ?? 0)} ÷ ${money(m.lifetime_pages ?? 0).replace(/\.00$/, "")} pages`);
  else lines.push("Wear set per side");
  const inks = m.kind === "printer" && m.ink_mode === "bottles" ? inksOf(library, m.id) : [];
  if (m.kind === "printer") {
    if (m.ink_mode === "bottles") {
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
      {inks.length > 0 && (
        <span className="ink-dots" aria-hidden="true">
          {inks.map((i) => (
            <i key={i.id} style={{ background: inkSwatch(i.name) }} />
          ))}
        </span>
      )}
      {lines.map((l) => (
        <small key={l}>{l}</small>
      ))}
    </>
  );
}
