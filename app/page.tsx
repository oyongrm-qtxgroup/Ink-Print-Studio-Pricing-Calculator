"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useReady } from "@/components/AppProvider";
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

  const firstPhotos = useMemo(() => products.map((p) => p.photos[0]).filter(Boolean), [products]);
  useEffect(() => {
    if (firstPhotos.length) void signedPhotoUrls(sb, firstPhotos).then(setThumbs);
  }, [sb, firstPhotos]);

  return (
    <div className="app has-tabs">
      <TopBar title="Products" aside={`${products.length} saved`} />
      <div className="body">
        {products.length > 0 && (
          <div className="stat">
            <span>Average margin</span>
            <b className={avg === null ? "" : `text-${marginLevel(avg)}`} data-testid="average-margin">
              {percent(avg)}
            </b>
          </div>
        )}
        {products.length === 0 ? (
          <div className="empty">
            <h2>No products yet</h2>
            <p>Add your first product with photos or by hand. Its profit is worked out from your saved prices.</p>
          </div>
        ) : (
          <div className="list" data-testid="product-list">
            {rows.map(({ p, cost, margin, gaps }) => {
              const thumb = p.photos[0] ? thumbs[p.photos[0]] : undefined;
              return (
                <Link key={p.id} href={`/products/${p.id}`} className="item">
                  {thumb ? (
                    <img className="sw" src={thumb} alt="" />
                  ) : (
                    <i className={`sw ${margin === null ? "none" : marginLevel(margin)}`} aria-hidden="true" />
                  )}
                  <div>
                    <span className="nm">
                      {p.name}
                      {p.is_template && <span className="tag">Template</span>}
                    </span>
                    <small>
                      {cost !== null
                        ? `${peso(cost)} cost · ${p.selling_price != null ? `${peso(p.selling_price)} price` : "no price"}`
                        : `${gaps} ${gaps === 1 ? "answer" : "answers"} needed`}
                    </small>
                  </div>
                  <MarginPill margin={margin} />
                </Link>
              );
            })}
          </div>
        )}
        <div className="spacer" />
        <Link className="btn" href="/new">
          + New product
        </Link>
      </div>
      <Tabs />
    </div>
  );
}
