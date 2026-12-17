"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useReady } from "@/components/AppProvider";
import { Breakdown } from "@/components/Breakdown";
import { Fab } from "@/components/Fab";
import { OrderSheet } from "@/components/OrderSheet";
import { ErrorText, Screen, TopBar, Tabs } from "@/components/ui";
import { bundlesWith, inBundlesMessage } from "@/lib/bundles";
import type { Delivery } from "@/lib/calc";
import { deleteProduct, signedPhotoUrls, updateProductFields } from "@/lib/data";
import { putDraft } from "@/lib/draft";
import { costProduct, newKey } from "@/lib/recipe";
import { fromTemplate } from "@/lib/recipe";

export default function ProductPage() {
  return (
    <Screen>
      <ProductView />
    </Screen>
  );
}

function ProductView() {
  const { id } = useParams<{ id: string }>();
  const { sb, library, products, bundles, reload } = useReady();
  const router = useRouter();
  const saved = products.find((p) => p.id === id);
  const [local, setLocal] = useState(saved);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [logging, setLogging] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => setLocal(saved), [saved]);
  useEffect(() => {
    if (saved?.photos.length) void signedPhotoUrls(sb, saved.photos).then(setUrls);
  }, [sb, saved?.photos]);

  if (!local) {
    return (
      <div className="app narrow">
        <TopBar title="Not found" back="/" />
        <div className="body">
          <p>This product is not in your list.</p>
        </div>
        <Tabs desktopOnly />
      </div>
    );
  }
  const product = local;
  const { cost } = costProduct(product, library);
  // Bundles it is in: listed here, and it cannot be deleted until it is taken out of them.
  const inBundles = bundlesWith(product.id, bundles ?? []);

  function persist(fields: Parameters<typeof updateProductFields>[2]) {
    setLocal((p) => (p ? { ...p, ...fields } : p));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      try {
        await updateProductFields(sb, product.id, fields);
        await reload();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not save.");
      }
    }, 400);
  }

  return (
    <div className="app narrow has-fab">
      <TopBar
        title={product.name}
        aside="per piece"
        back="/"
        action={
          <button type="button" className="btn small" onClick={() => setLogging(true)}>
            + Log an order of this
          </button>
        }
      />
      <div className="body">
        {product.photos.length > 0 && (
          <div className="photos-strip" aria-label="Photos">
            {product.photos.map((path) => (urls[path] ? <img key={path} src={urls[path]} alt="" /> : null))}
          </div>
        )}
        {cost ? (
          <Breakdown
            product={product}
            library={library}
            onOrderChange={(pieces: number | null, delivery: Delivery) => persist({ order_pieces: pieces, delivery })}
            onUsePrice={(price) => persist({ selling_price: price })}
          />
        ) : (
          <div className="notice warn">
            <b>Some answers are needed again.</b>
            <span>A material, printer or ink price this product used was changed or removed. Open the recipe to pick a new one.</span>
          </div>
        )}
        <label className="row" style={{ minHeight: 48 }}>
          <input
            type="checkbox"
            checked={product.is_template}
            onChange={(e) => persist({ is_template: e.target.checked })}
            style={{ width: 24, height: 24, accentColor: "var(--cyan)" }}
          />
          <span>Template: new photos that match this product load its recipe</span>
        </label>
        {inBundles.length > 0 && (
          <p className="help" data-testid="in-bundles">
            In {inBundles.length === 1 ? "the bundle" : `${inBundles.length} bundles:`}{" "}
            {inBundles.map((b, i) => (
              <span key={b.id}>
                {i > 0 ? (i === inBundles.length - 1 ? " and " : ", ") : ""}
                <Link href={`/bundles/${b.id}`}>{b.name}</Link>
              </span>
            ))}
            . A change to its price changes what {inBundles.length === 1 ? "that bundle saves" : "those bundles save"}.
          </p>
        )}
        <ErrorText>{error}</ErrorText>
        <div className="btn-row">
          <button
            className="btn ghost"
            type="button"
            onClick={() => {
              putDraft({ product: structuredClone(product), meta: { source: "edit" }, step: "parts" });
              router.push(`/edit/${product.id}`);
            }}
          >
            Edit recipe
          </button>
          <button
            className="btn ghost"
            type="button"
            onClick={() => {
              const copy = fromTemplate(product, newKey());
              copy.name = `${product.name} (copy)`;
              putDraft({ product: copy, meta: { source: "template", templateMatch: { id: product.id, name: product.name } }, step: "parts" });
              router.push(`/edit/${copy.id}`);
            }}
          >
            Duplicate
          </button>
        </div>
        <button
          className="btn quiet"
          type="button"
          style={{ color: "var(--bad)" }}
          onClick={async () => {
            const blocked = inBundlesMessage(product.name, inBundles);
            if (blocked) {
              setError(blocked);
              return;
            }
            if (!window.confirm(`Delete ${product.name}? This cannot be undone.`)) return;
            try {
              await deleteProduct(sb, product);
              await reload();
              router.replace("/");
            } catch (e) {
              setError(e instanceof Error ? e.message : "Could not delete.");
            }
          }}
        >
          Delete product
        </button>
      </div>
      <Fab label="Log an order" onClick={() => setLogging(true)} noTabs />
      {logging && <OrderSheet startWith={saved} onClose={() => setLogging(false)} />}
      <Tabs desktopOnly />
    </div>
  );
}
