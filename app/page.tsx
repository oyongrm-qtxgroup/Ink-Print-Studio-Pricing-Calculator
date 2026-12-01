"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useReady } from "@/components/AppProvider";
import { Icon, productIcon } from "@/components/icons";
import { MarginPill, Screen, Tabs, TopBar } from "@/components/ui";
import { averageMargin, marginLevel, peso, percent } from "@/lib/calc";
import { signedPhotoUrls } from "@/lib/data";
import { costProduct } from "@/lib/recipe";

export default function ProductsPage() {
  return (
    <Screen>
      <Products />
    </Screen>
  );
}

function Products() {
  const { sb, library, products } = useReady();
  const [thumbs, setThumbs] = useState<Record<string, string>>({});

  const rows = useMemo(
    () =>
      products.map((p) => {
        const c = costProduct(p, library);
        return { p, cost: c.cost?.totalCost ?? null, margin: c.result?.margin ?? null, gaps: c.missing.length };
      }),
    [products, library],
  );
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

  return (
    <div className="app has-tabs">
      <TopBar
        title="Products"
        aside={`${products.length} saved`}
        action={
          <Link className="btn small" href="/new">
            + New product
          </Link>
        }
      />
      <div className="body">
        {products.length > 0 && (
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
                <i key={i} className={l} />
              ))}
            </div>
            <small>One patch per product: {stripNote}</small>
          </section>
        )}
        {products.length === 0 ? (
          <div className="empty">
            <span className="tile paper" aria-hidden="true">
              <Icon name="paper" size={28} />
            </span>
            <h2>No products yet</h2>
            <p>Add your first product with photos or by hand. Its profit is worked out from your saved prices.</p>
          </div>
        ) : (
          <div className="list product-grid" data-testid="product-list">
            {rows.map(({ p, cost, margin, gaps }) => {
              const thumb = p.photos[0] ? thumbs[p.photos[0]] : undefined;
              return (
                <Link key={p.id} href={`/products/${p.id}`} className="item">
                  {thumb ? (
                    <img className="sw" src={thumb} alt="" />
                  ) : (
                    <span className="sw" aria-hidden="true">
                      <Icon name={productIcon(p.product_type)} />
                    </span>
                  )}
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
              );
            })}
          </div>
        )}
        <div className="spacer" />
        <Link className="btn mobile-only" href="/new">
          + New product
        </Link>
      </div>
      <Tabs />
    </div>
  );
}
