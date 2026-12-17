"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { useReady } from "@/components/AppProvider";
import { BundleMissing } from "@/components/BundleForm";
import { Fab } from "@/components/Fab";
import { OrderSheet } from "@/components/OrderSheet";
import { ErrorText, MarginPill, Screen, Tabs, TopBar } from "@/components/ui";
import { marginLevel, peso } from "@/lib/calc";
import { andList, costBundle, productsHref } from "@/lib/bundles";
import { deleteBundle } from "@/lib/data";

export default function BundlePage() {
  return (
    <Screen>
      <BundleView />
    </Screen>
  );
}

function BundleView() {
  const { id } = useParams<{ id: string }>();
  const { sb, library, products, bundles, reload } = useReady();
  const router = useRouter();
  const [logging, setLogging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const bundle = bundles?.find((b) => b.id === id);

  if (!bundle) {
    return (
      <div className="app narrow">
        <TopBar title="Not found" back={productsHref("bundles")} />
        <BundleMissing title="Bundle" back={productsHref("bundles")} />
        <Tabs desktopOnly />
      </div>
    );
  }

  const c = costBundle(bundle, products, library);
  const level = c.result ? marginLevel(c.result.margin) : "good";

  async function remove() {
    if (!bundle || !window.confirm(`Delete ${bundle.name}? Orders that sold it keep their sales, under its name.`)) return;
    setBusy(true);
    setError(null);
    try {
      await deleteBundle(sb, bundle.id);
      await reload();
      router.replace(productsHref("bundles"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete the bundle.");
      setBusy(false);
    }
  }

  return (
    <div className="app narrow has-fab">
      <TopBar
        title={bundle.name}
        aside="bundle"
        back={productsHref("bundles")}
        action={
          <button type="button" className="btn small" onClick={() => setLogging(true)}>
            + Log an order of this
          </button>
        }
      />
      <div className="body">
        {c.result ? (
          <div className={`hero${level === "good" ? "" : ` ${level}`}`}>
            <div>
              <span className="label">Profit per bundle</span>
              <b data-testid="bundle-profit">{peso(c.result.profit)}</b>
            </div>
            <div className="right">
              <span data-testid="bundle-margin">
                <MarginPill margin={c.result.margin} suffix=" margin" />
              </span>
              <small>target {Math.round((library.settings?.target_margin ?? 0.3) * 100)}%</small>
            </div>
          </div>
        ) : (
          <div className="notice warn" role="status" data-testid="bundle-needs">
            <b>{c.gone > 0 ? "A product in this bundle is no longer in your list." : "Some answers are needed before the profit can be worked out."}</b>
            {c.uncosted.length > 0 && (
              <span>
                {andList(c.uncosted.map((p) => p.name))} still {c.uncosted.length === 1 ? "needs" : "need"} answers. Open{" "}
                {c.uncosted.length === 1 ? "it" : "each one"} to fill them in.
              </span>
            )}
          </div>
        )}

        <div className="keep" data-testid="bundle-price">
          <div className="r">
            <span>Bundle price</span>
            <span>{peso(bundle.selling_price)}</span>
          </div>
          {c.separately !== null && (
            <div className="r muted">
              <span>Bought separately</span>
              <span data-testid="bundle-separately">{peso(c.separately)}</span>
            </div>
          )}
          {c.savings !== null && c.savings !== 0 && (
            <div className="r" data-testid="bundle-savings">
              {c.savings > 0 ? (
                <>
                  <span>Saves the customer</span>
                  <span className="text-good">{peso(c.savings)}</span>
                </>
              ) : (
                <>
                  <span className="text-warn">Costs more than buying separately</span>
                  <span className="text-warn">+{peso(-c.savings)}</span>
                </>
              )}
            </div>
          )}
          {c.unpriced.length > 0 && (
            <span className="help">
              Set a selling price on {andList(c.unpriced.map((p) => p.name))} to see what the bundle saves.
            </span>
          )}
        </div>

        <section className="stack" style={{ gap: 8 }} aria-labelledby="inside">
          <h2 className="section-title" id="inside">
            What&apos;s inside · {c.pieces} {c.pieces === 1 ? "piece" : "pieces"}
          </h2>
          <div className="rows" data-testid="bundle-contents">
            {c.lines.map((l) => (
              <div key={l.item.key} className="stack" style={{ gap: 2 }}>
                <div className="r head" style={{ marginTop: 4 }}>
                  <span>
                    {l.item.quantity} ×{" "}
                    {l.product ? <Link href={`/products/${l.product.id}`}>{l.product.name}</Link> : <span className="muted">a deleted product</span>}
                  </span>
                  <span>{l.separately !== null ? peso(l.separately) : "–"}</span>
                </div>
                {l.product && (
                  <div className="r sub">
                    <span>
                      {l.product.selling_price != null ? `${peso(Number(l.product.selling_price))} each` : "no selling price yet"}
                      {l.cost !== null ? `, costs you ${peso(l.cost)}` : ", needs answers"}
                    </span>
                    <span />
                  </div>
                )}
              </div>
            ))}
            {c.cost !== null && (
              <>
                <div className="r sum">
                  <span>Cost of the bundle</span>
                  <span data-testid="bundle-cost">{peso(c.cost)}</span>
                </div>
                <div className="r">
                  <span className="muted">Bundle price</span>
                  <span>{peso(bundle.selling_price)}</span>
                </div>
              </>
            )}
          </div>
          {c.result && (
            <div className="keep">
              <div className="r">
                <span>You keep, with your time</span>
                <span data-testid="bundle-you-keep">{peso(c.result.youKeep)}</span>
              </div>
            </div>
          )}
        </section>

        <ErrorText>{error}</ErrorText>
        <div className="btn-row">
          <Link className="btn ghost" href={`/bundles/${bundle.id}/edit`}>
            Edit bundle
          </Link>
          <Link className="btn ghost" href={`/bundles/new?from=${bundle.id}`}>
            Duplicate
          </Link>
        </div>
        <button className="btn quiet" type="button" style={{ color: "var(--bad)" }} disabled={busy} onClick={remove}>
          Delete bundle
        </button>
      </div>
      <Fab label="Log an order" onClick={() => setLogging(true)} noTabs />
      {logging && <OrderSheet startWithBundle={bundle} onClose={() => setLogging(false)} />}
      <Tabs desktopOnly />
    </div>
  );
}
