"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useReady } from "@/components/AppProvider";
import { Fab } from "@/components/Fab";
import { Moment } from "@/components/Moment";
import { Thing } from "@/components/scene/Drawing";
import { MarginPill, Screen, Tabs, TopBar } from "@/components/ui";
import "@/components/lists.css";
import { averageMargin, marginLevel, peso, percent } from "@/lib/calc";
import { contentsLabel, costBundle, parseProductsShow, productsHref, type ProductsShow } from "@/lib/bundles";
import { signedPhotoUrls } from "@/lib/data";
import { costProduct } from "@/lib/recipe";
import { thingFor, thingUrl } from "@/lib/things";

export default function ProductsPage() {
  return (
    <Screen>
      <Suspense>
        <Products />
      </Suspense>
    </Screen>
  );
}

const SHOW_LABEL: Record<ProductsShow, string> = { all: "All", products: "Products", bundles: "Bundles" };

function Products() {
  const { sb, library, products, bundles } = useReady();
  const router = useRouter();
  const asked = parseProductsShow(useSearchParams().get("show"));
  // Bundles once the database can store them; until then the tab is products only, as before.
  const bundlesOn = bundles !== null;
  const show: ProductsShow = bundlesOn ? asked : "products";
  const [thumbs, setThumbs] = useState<Record<string, string>>({});

  const rows = useMemo(
    () =>
      products.map((p) => {
        const c = costProduct(p, library);
        return { p, cost: c.cost?.totalCost ?? null, margin: c.result?.margin ?? null, gaps: c.missing.length };
      }),
    [products, library],
  );
  const bundleRows = useMemo(() => (bundles ?? []).map((b) => ({ b, c: costBundle(b, products, library) })), [bundles, products, library]);
  const avg = averageMargin(rows.map((r) => r.margin));
  const levels = rows.map((r) => (r.margin === null ? "none" : marginLevel(r.margin)));
  const healthy = levels.filter((l) => l === "good").length;
  const thin = levels.filter((l) => l === "warn" || l === "bad").length;
  const waiting = levels.filter((l) => l === "none").length;
  const stripNote = [
    healthy ? `${healthy} at 30% or more` : "",
    thin ? `${thin} under 30%` : "",
    waiting ? `${waiting} still waiting for answers` : "",
  ]
    .filter(Boolean)
    .join(", ");

  const firstPhotos = useMemo(() => products.map((p) => p.photos[0]).filter(Boolean), [products]);
  useEffect(() => {
    if (firstPhotos.length) void signedPhotoUrls(sb, firstPhotos).then(setThumbs);
  }, [sb, firstPhotos]);

  // Rows and patches rise in once, when the screen opens; after that, or after a pill tap, nothing replays.
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSettled(true), 1000);
    return () => clearTimeout(t);
  }, []);
  const rise = (i: number) => (settled ? { className: "item" } : { className: "item al-rise", style: { animationDelay: `${Math.min(i, 8) * 0.045}s` } });
  // A full shop's patches start closer together, so the strip is still done within a second.
  const patchStep = Math.min(0.025, 0.3 / levels.length);

  const showProducts = show !== "bundles";
  // On All, bundles show under the products once there are any; the Bundles pill says how to make one.
  const showBundles = show === "bundles" || (show === "all" && bundleRows.length > 0);
  const counts: Record<ProductsShow, number> = { all: products.length + bundleRows.length, products: products.length, bundles: bundleRows.length };
  const pick = (s: ProductsShow) => {
    setSettled(true);
    router.replace(productsHref(s), { scroll: false });
  };

  return (
    <div className="app has-tabs has-fab">
      <TopBar
        place
        title="Products"
        aside={bundleRows.length > 0 ? `${products.length} products, ${bundleRows.length} ${bundleRows.length === 1 ? "bundle" : "bundles"}` : `${products.length} saved`}
        action={
          bundlesOn ? (
            <div className="btn-row">
              <Link className="btn small" href="/new">
                + New product
              </Link>
              <Link className="btn small ghost" href="/bundles/new">
                + New bundle
              </Link>
            </div>
          ) : (
            <Link className="btn small" href="/new">
              + New product
            </Link>
          )
        }
      />
      <div className="body">
        {showProducts && products.length > 0 && (
          <section className="margin-card" aria-label="Average margin">
            <div className="r">
              <span>Average margin</span>
              <b className={avg === null ? "" : `text-${marginLevel(avg)}`} data-testid="average-margin">
                {percent(avg)}
              </b>
            </div>
            {/* One patch per product, in list order, colored by its margin. */}
            <div className="margin-strip" aria-hidden="true">
              {levels.map((l, i) => (
                <i key={i} className={settled ? l : `${l} al-grow`} style={settled ? undefined : { animationDelay: `${i * patchStep}s` }} />
              ))}
            </div>
            <small>One patch per product: {stripNote}</small>
          </section>
        )}
        {bundlesOn && (
          <div className="filter-bar period-bar">
            <div className="filter-strip" role="group" aria-label="Show">
              {(["all", "products", "bundles"] as ProductsShow[]).map((s) => (
                <button key={s} type="button" className="chip" aria-pressed={show === s} onClick={() => pick(s)}>
                  {SHOW_LABEL[s]} <span className="count">{counts[s]}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {showProducts &&
          (products.length === 0 ? (
            <Moment art="box" title="No products yet">
              <p>Add your first product with photos or by hand. Its profit is worked out from your saved prices.</p>
            </Moment>
          ) : (
            <div className="list product-grid" data-testid="product-list">
              {rows.map(({ p, cost, margin, gaps }, i) => (
                <Link key={p.id} href={`/products/${p.id}`} {...rise(i)}>
                  <Pic photo={p.photos[0] ? thumbs[p.photos[0]] : undefined} kind={p.product_type} name={p.name} />
                  <div>
                    <span className="nm">
                      {p.name}
                      {p.is_template && <span className="tag">Template</span>}
                    </span>
                    {cost !== null ? (
                      <small>
                        Costs {peso(cost)}, {p.selling_price != null ? `sells for ${peso(p.selling_price)}` : "no price yet"}
                      </small>
                    ) : (
                      <small className="text-warn" style={{ fontWeight: 500 }}>
                        {gaps} {gaps === 1 ? "answer" : "answers"} needed
                      </small>
                    )}
                  </div>
                  <MarginPill margin={margin} />
                </Link>
              ))}
            </div>
          ))}

        {showBundles && (
          <section className="stack" style={{ gap: 4 }} aria-labelledby="bundles-title">
            {show === "all" && (
              <h2 className="section-title" id="bundles-title">
                Bundles
              </h2>
            )}
            {show === "bundles" && (
              <h2 className="sr-only" id="bundles-title">
                Bundles
              </h2>
            )}
            {bundleRows.length === 0 ? (
              <div data-testid="no-bundles">
                <Moment art="box" title="No bundles yet">
                  <p>
                    A bundle is a set of your products sold together at one price, like 20 regular candles and 1 big main candle for ₱1,150. The
                    app shows what it saves the customer and what you make on it.
                  </p>
                  {products.length === 0 && <p>Add the products first: a bundle is made of them.</p>}
                </Moment>
              </div>
            ) : (
              <div className="list product-grid" data-testid="bundle-list">
                {bundleRows.map(({ b, c }, i) => (
                  <Link key={b.id} href={`/bundles/${b.id}`} {...rise((showProducts ? rows.length : 0) + i)} data-testid="bundle-row">
                    <Thing kind="bundle" name={b.name} size={56} className="pic" />
                    <div>
                      <span className="nm">
                        {b.name}
                        <span className="tag">Bundle</span>
                      </span>
                      <small>{contentsLabel(b, products)}</small>
                      <small>
                        {peso(b.selling_price)}
                        {c.savings !== null && c.savings > 0 ? `, saves ${peso(c.savings)}` : ""}
                        {c.cost === null ? <span className="text-warn">, answers needed</span> : ""}
                      </small>
                    </div>
                    {c.result ? <MarginPill margin={c.result.margin} /> : <span className="pill none">No profit yet</span>}
                  </Link>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
      {!bundlesOn || show === "products" ? (
        <Fab label="New product" href="/new" />
      ) : show === "bundles" ? (
        <Fab label="New bundle" href="/bundles/new" />
      ) : (
        <Fab
          label="New"
          choices={[
            { label: "New product", icon: "products", href: "/new" },
            { label: "New bundle", icon: "bundle", href: "/bundles/new" },
          ]}
        />
      )}
      <Tabs />
    </div>
  );
}

/** Her own photo, else the drawing for this kind of product; the drawing too when the photo cannot be loaded. */
function Pic({ photo, kind, name }: { photo: string | undefined; kind: string | null; name: string }) {
  const [failed, setFailed] = useState<string>();
  const [loaded, setLoaded] = useState<string>();
  if (!photo || photo === failed) return <Thing kind={kind} name={name} size={56} className="pic" />;
  // The drawing stays behind until the photo is in, then goes: it must not show through a transparent one.
  const behind = photo === loaded ? undefined : { backgroundImage: `url(${thingUrl(thingFor(kind, name))})` };
  return <img className="pic" src={photo} alt="" style={behind} onLoad={() => setLoaded(photo)} onError={() => setFailed(photo)} />;
}
