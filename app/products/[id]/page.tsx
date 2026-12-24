"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useReady } from "@/components/AppProvider";
import { Breakdown } from "@/components/Breakdown";
import { Fab } from "@/components/Fab";
import { Icon } from "@/components/icons";
import { OrderSheet } from "@/components/OrderSheet";
import { PhotoStrip } from "@/components/PhotoStrip";
import { ProductStage } from "@/components/ProductStage";
import { useToast } from "@/components/Toast";
import { ErrorText, Screen, TopBar, Tabs } from "@/components/ui";
import { bundlesWith, inBundlesMessage } from "@/lib/bundles";
import type { Delivery } from "@/lib/calc";
import { deleteProduct, removeUnusedPhotos, savePhotos, updateProductFields } from "@/lib/data";
import { dropDraft, putDraft, type Step } from "@/lib/draft";
import { PhotosChangedError, unusedPhotos } from "@/lib/photos";
import type { Tone } from "@/lib/price-note";
import { costProduct, newKey } from "@/lib/recipe";
import { fromTemplate } from "@/lib/recipe";

type Fields = Parameters<typeof updateProductFields>[2];

/** The three ways into the editor, each opening on its own step. */
const EDITS: { step: Step; label: string }[] = [
  { step: "product", label: "Name, kind and size" },
  { step: "materials", label: "Materials" },
  { step: "price", label: "Time and price" },
];

/**
 * Each product's saves run one after another: a photo change writes the whole
 * product, so it must not cross another save. Kept here and not in the page,
 * because a save goes on when she leaves, and she can be back before it ends.
 */
const turns = new Map<string, Promise<void>>();

function inTurn(id: string, work: () => Promise<void>): Promise<void> {
  const done = (turns.get(id) ?? Promise.resolve()).then(work);
  turns.set(
    id,
    done.catch(() => {}),
  );
  return done;
}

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
  const [error, setError] = useState<string | null>(null);
  const [logging, setLogging] = useState(false);
  const [photosBusy, setPhotosBusy] = useState(false);
  const [tone, setTone] = useState<Tone>();
  const { toast, say } = useToast();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Changes made here that are not saved yet. */
  const pending = useRef<Fields>({});
  /** The files the last photo change took off the product. */
  const takenOff = useRef<string[]>([]);

  useEffect(() => setLocal(saved && { ...saved, ...pending.current }), [saved]);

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

  function persist(fields: Fields) {
    setLocal((p) => (p ? { ...p, ...fields } : p));
    pending.current = { ...pending.current, ...fields };
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void inTurn(product.id, async () => ((await savePending()) ? reload() : undefined)), 400);
  }

  /** What could not be saved stays pending, and on screen, for the next save. */
  async function savePending(): Promise<boolean> {
    const fields = pending.current;
    if (Object.keys(fields).length === 0) return false;
    try {
      await updateProductFields(sb, product.id, fields);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
      return false;
    }
    setError(null);
    // Keep what she changed again while this was being saved.
    pending.current = Object.fromEntries(Object.entries(pending.current).filter(([k, v]) => v !== fields[k as keyof Fields]));
    return true;
  }

  /** Checked against what is saved by now, so a photo still in use is never removed. */
  const removeUnused = (files: string[]) => void inTurn(product.id, () => removeUnusedPhotos(sb, product.id, files));

  const changePhotos = (next: string[], undoTo: string[]) =>
    inTurn(product.id, async () => {
      await savePending();
      try {
        await savePhotos(sb, library, product.id, next, undoTo);
        // One left open in the editor (the browser's Forward opens it again) still has the old photos.
        dropDraft(product.id);
        setLocal((p) => (p ? { ...p, photos: next } : p));
      } catch (e) {
        // Try again may still need the files of the change before, and of this one unless it is refused for good.
        takenOff.current = [];
        if (e instanceof PhotosChangedError) removeUnused(unusedPhotos(next, [], undoTo));
        throw e;
      } finally {
        await reload();
      }
      // Last, right before this change's own message: until then the one on screen belongs to the change before.
      takenOff.current = unusedPhotos(undoTo, [], next);
    });

  /** A photo change's message. Once it is gone without Undo, so are the files the change took off. */
  function sayPhotos(text: string, undo?: () => void) {
    const files = takenOff.current;
    say(text, undo, () => removeUnused(files));
  }

  return (
    <div className="app narrow has-fab">
      {/* Not TopBar: the name is the page's heading below the stage, and Back is on the stage. */}
      <header className="top stage-top">
        <div className="top-end">
          <span className="aside">per piece</span>
          <div className="top-action">
            <button type="button" className="btn small" onClick={() => setLogging(true)}>
              + Log an order of this
            </button>
          </div>
        </div>
      </header>
      <div className="body">
        <ProductStage
          kind={product.product_type}
          name={product.name}
          cover={product.photos[0]}
          tone={cost ? tone : undefined}
          onBack={() => router.push("/")}
        />
        <h1 className="stage-name">{product.name}</h1>
        <PhotoStrip productId={product.id} photos={product.photos} onChange={changePhotos} onAdded={() => {}} onBusy={setPhotosBusy} say={sayPhotos} />
        {cost ? (
          <Breakdown
            product={product}
            library={library}
            onOrderChange={(pieces: number | null, delivery: Delivery) => persist({ order_pieces: pieces, delivery })}
            onUsePrice={(price) => persist({ selling_price: price })}
            onTone={setTone}
          />
        ) : (
          <div className="notice warn">
            <b>Some answers are needed again.</b>
            <span>A material, printer or ink price this product used was changed or removed. Tap Time and price below to see what is left to answer.</span>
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
        {/* Not while photos are being saved: the editor would start from, and save, the list before them. */}
        <section className="list edit-rows" aria-label="Edit">
          {EDITS.map(({ step, label }) => (
            <button
              key={step}
              className="item two"
              type="button"
              disabled={photosBusy}
              data-testid={`edit-${step}`}
              onClick={() => {
                putDraft({ product: structuredClone(product), meta: { source: "edit", fromProduct: true }, step });
                router.push(`/edit/${product.id}`);
              }}
            >
              <span className="nm">{label}</span>
              <Icon name="back" size={18} />
            </button>
          ))}
        </section>
        <button
          className="btn ghost"
          type="button"
          onClick={() => {
            const copy = fromTemplate(product, newKey());
            copy.name = `${product.name} (copy)`;
            putDraft({ product: copy, meta: { source: "template", templateMatch: { id: product.id, name: product.name } }, step: "product" });
            router.push(`/edit/${copy.id}`);
          }}
        >
          Duplicate
        </button>
        <button
          className="btn quiet"
          type="button"
          disabled={photosBusy}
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
      {toast}
      {logging && <OrderSheet startWith={saved} onClose={() => setLogging(false)} />}
      <Tabs desktopOnly />
    </div>
  );
}
