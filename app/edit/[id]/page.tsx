"use client";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useReady } from "@/components/AppProvider";
import { InkGap, RateGap, WattsGap } from "@/components/editor/GapForms";
import { MaterialsStep } from "@/components/editor/MaterialsStep";
import { PriceStep } from "@/components/editor/PriceStep";
import { ProductStep } from "@/components/editor/ProductStep";
import { useToast } from "@/components/Toast";
import { ErrorText, Screen, Sheet, Tabs, TopBar } from "@/components/ui";
import { useBack } from "@/components/useBack";
import { peso } from "@/lib/calc";
import { loadProduct, removePhotoFiles, removeUnusedPhotos, saveProduct } from "@/lib/data";
import { dropDraft, getDraft, keepDraft, putDraft, stepOf, type Draft, type Step } from "@/lib/draft";
import { leftToAnswer, withPrintTimes, type Left } from "@/lib/editor";
import { PhotosChangedError, photosToSave, samePhotos } from "@/lib/photos";
import { emptyProduct, materialsSoFar, normalizeProduct, type Missing } from "@/lib/recipe";
import type { Library, Product } from "@/lib/types";
import "@/components/editor/editor.css";

export default function EditPage() {
  return (
    <Screen>
      <Editor />
    </Screen>
  );
}

const STEPS: { step: Step; label: string }[] = [
  { step: "product", label: "Product" },
  { step: "materials", label: "Materials" },
  { step: "price", label: "Price" },
];
const GAP_TITLE: Partial<Record<Missing["type"], string>> = {
  ink_rate: "Ink price",
  machine_watts: "Machine power",
  electricity_rate: "Electricity rate",
};

function startDraft(id: string, userId: string | undefined, products: Product[], library: Library): Draft {
  const saved = products.find((p) => p.id === id);
  const d: Draft =
    getDraft(id, userId) ??
    (saved
      ? { product: structuredClone(saved), meta: { source: "edit" }, step: "product" }
      : { product: emptyProduct(id), meta: { source: "manual" }, step: "product" });
  // Drafts and products from before each printed part had its own printer are brought up to date here.
  const product = normalizeProduct(d.product, library);
  let { photosBasedOn } = d.meta;
  // Kept with the draft, because after a reload the saved list can be a newer one than hers started from.
  // A changed draft from before it was kept stays without: photosToSave then takes no photo off.
  if (saved && !photosBasedOn && (!d.touched || samePhotos(product.photos, saved.photos))) photosBasedOn = product.photos;
  return { ...d, meta: { ...d.meta, photosBasedOn }, step: stepOf(d), product: d.meta.source === "ai" ? withPrintTimes(product, products) : product };
}

function Editor() {
  const { id } = useParams<{ id: string }>();
  const app = useReady();
  const { sb, library, products, reload } = app;
  const userId = app.userId ?? undefined;
  const router = useRouter();
  // As it was when the editor opened: saving a new product does not turn this into an edit.
  const [existing] = useState(() => products.find((p) => p.id === id));
  const [draft, setDraft] = useState<Draft>(() => startDraft(id, userId, products, library));
  const [openPart, setOpenPart] = useState<string | null>(null);
  const [listOpen, setListOpen] = useState(false);
  /** She opened the picked list from the price: closing it goes back there. */
  const [listFromPrice, setListFromPrice] = useState(false);
  const [gap, setGap] = useState<Missing | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [photosBusy, setPhotosBusy] = useState(false);
  const { toast, say } = useToast();
  /** done: finished with this draft, saved or not. */
  const phase = useRef<"idle" | "saving" | "done">("idle");
  const gone = useRef(false);

  const p = draft.product;
  const step = stepOf(draft);
  const left = leftToAnswer(p, library);
  const partsLeft = left.filter((l) => "part" in l.go).length;

  useEffect(() => {
    if (phase.current === "done") return;
    putDraft(draft);
    // Changes to a saved product are not kept: an old copy could overwrite newer ones later.
    if (!existing && draft.touched && userId) keepDraft(userId, draft);
  }, [draft, existing, userId]);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
    };
  }, []);
  const shown = useRef(step);
  useEffect(() => {
    window.scrollTo(0, 0);
    // What had the focus went with the step before, and a sheet that closes later has nothing to give it back to.
    // Or it is on the tab of the step before, given back there by the list that closed.
    const at = document.activeElement;
    if (shown.current !== step && (at === document.body || at?.closest(".steps"))) {
      document.querySelector<HTMLElement>(".steps [aria-current]")?.focus({ preventScroll: true });
    }
    shown.current = step;
  }, [step]);

  const update = (fn: (p: Product) => Product) => setDraft((d) => ({ ...d, product: fn(d.product), touched: true }));
  const goStep = (to: Step) => setDraft((d) => ({ ...d, step: to }));

  /** She stays, for the photo that leaving now would lose. */
  const staysForPhoto = () => photosBusy && !window.confirm("A photo is still being added. Leave without it?");
  /** The same, for all her changes to a saved product. */
  const staysHere = () => (existing && (draft.touched || photosBusy) ? !window.confirm("Leave without saving your changes?") : staysForPhoto());
  /** She leaves a saved product as it was. */
  const discard = () => {
    // The product may already hold them, after a save whose answer was lost.
    void removeUnusedPhotos(sb, id, draft.meta.photosAdded ?? []);
    phase.current = "done";
    dropDraft(id, userId);
  };

  function goTo({ go }: Left) {
    if ("step" in go) {
      // She is there already: shows her where.
      if (go.step === step) ask(step, step === "product" ? "#product-name" : 'input[name="material-search"]');
      else goStep(go.step);
    } else if ("href" in go) {
      if (!staysForPhoto()) router.push(go.href);
    } else if ("gap" in go) setGap(go.gap);
    else {
      goStep("materials");
      setOpenPart(go.part);
    }
  }

  const back = () => {
    if (phase.current === "saving" || phase.current === "done") return;
    // Browsers that do not close a sheet on Back themselves.
    const sheet = [...document.querySelectorAll("dialog[open]")].at(-1);
    if (sheet) {
      sheet.dispatchEvent(new Event("cancel", { cancelable: true }));
      return;
    }
    const at = STEPS.findIndex((s) => s.step === step);
    if (!existing && at > 0) {
      goStep(STEPS[at - 1].step);
      return;
    }
    if (staysHere()) return;
    if (existing) discard();
    leave(existing ? toProduct : () => router.replace("/"));
  };
  const leave = useBack(back);
  // Back to the page it was opened from, rather than a second copy of it that the phone's Back would stop at.
  const toProduct = () => (draft.meta.fromProduct ? router.back() : router.replace(`/products/${id}`));

  async function save() {
    if (phase.current === "saving" || phase.current === "done") return;
    phase.current = "saving";
    setSaving(true);
    setError(null);
    let photos = p.photos;
    let saved: string[] | undefined;
    try {
      // Taken fresh, so a photo added on another device is not dropped by an old list here.
      if (existing) saved = (await loadProduct(sb, id))?.photos;
      if (saved) {
        // Her last Save did go through: what she changed since, such as an Undo, started from that.
        const { photosTried } = draft.meta;
        const photosBasedOn = photosTried && samePhotos(photosTried, saved) ? saved : draft.meta.photosBasedOn;
        photos = photosToSave(p.photos, photosBasedOn, saved);
        setDraft((d) => ({ ...d, meta: { ...d.meta, photosBasedOn, photosTried: p.photos } }));
      }
      await saveProduct(sb, { ...p, photos });
    } catch (e) {
      phase.current = "idle";
      if (e instanceof PhotosChangedError && saved) {
        setDraft((d) => ({ ...d, product: { ...d.product, photos: saved! }, meta: { ...d.meta, photosBasedOn: saved, photosTried: undefined }, step: "product" }));
      }
      setError(e instanceof Error ? e.message : "Could not save.");
      setSaving(false);
      return;
    }
    phase.current = "done";
    await reload();
    dropDraft(id, userId);
    void removeUnusedPhotos(sb, id, [...(draft.meta.photosBasedOn ?? []), ...(draft.meta.photosAdded ?? [])]);
    leave(toProduct);
  }

  /** To a step, with what is asked for in view. */
  function ask(at: Step, selector: string) {
    flushSync(() => goStep(at));
    const field = document.querySelector<HTMLElement>(selector);
    field?.scrollIntoView({ block: "center" });
    field?.focus({ preventScroll: true });
  }

  function switchToAiDraft() {
    setDraft((d) => {
      const alt = d.meta.aiAlternative;
      if (!alt) return d;
      const product = normalizeProduct({ ...alt, id, photos: d.product.photos }, library);
      return { product: withPrintTimes(product, products), meta: { ...d.meta, source: "ai", templateMatch: null, aiAlternative: null }, step: "product", touched: true };
    });
  }

  const main =
    !existing && step !== "price"
      ? { text: "Next", tap: () => goStep(step === "product" ? "materials" : "price") }
      : left.length > 0
        ? { text: `Finish ${left.length} to save`, tap: () => goTo(left[0]) }
        : p.minutes_per_piece == null
          ? { text: "Set your time to save", tap: () => ask("price", '[aria-label="More minutes"]') }
          : !(p.selling_price != null && p.selling_price > 0)
            ? { text: "Set a price to save", tap: () => ask("price", 'input[name="selling-price"]') }
            : photosBusy
              ? { text: "Adding the photo…", tap: null }
              : { text: saving ? "Saving…" : existing ? "Save changes" : "Save product", tap: save };
  const soFar = materialsSoFar(p, library);
  const pickedNote = [!soFar.complete && "so far", partsLeft > 0 && `${partsLeft} to answer`].filter(Boolean).join(" · ");

  return (
    <div className="app has-bar narrow editor">
      <TopBar title={existing ? "Edit product" : "New product"} back={back} />
      {/* Nothing changes while a save runs: it would not be in what is being saved. */}
      <nav className="steps" aria-label="Steps" inert={saving}>
        {STEPS.map((s, i) => (
          <button key={s.step} type="button" aria-current={s.step === step ? "step" : undefined} onClick={() => goStep(s.step)}>
            <span aria-hidden="true">{i + 1}</span>
            {s.label}
            {s.step === "materials" && partsLeft > 0 && (
              <>
                <i aria-hidden="true" />
                <span className="sr-only">, needs an answer</span>
              </>
            )}
          </button>
        ))}
      </nav>
      <div className="body" inert={saving}>
        {/* Stays while a photo uploads, so she can go on and the upload still lands. */}
        {(step === "product" || photosBusy) && (
          <div style={{ display: step === "product" ? "contents" : "none" }}>
            <ProductStep
              draft={draft}
              update={update}
              onPhotoAdded={(path) => {
                // She left without it.
                if (gone.current || phase.current === "done") void removePhotoFiles(sb, [path]);
                else setDraft((d) => ({ ...d, meta: { ...d.meta, photosAdded: [...(d.meta.photosAdded ?? []), path] } }));
              }}
              onPhotosBusy={setPhotosBusy}
              onUseAiDraft={switchToAiDraft}
              say={say}
              toast={step === "product" && toast}
            />
          </div>
        )}
        {step === "materials" && (
          <MaterialsStep
            draft={draft}
            update={update}
            say={say}
            toast={toast}
            openPart={openPart}
            onPartOpened={() => setOpenPart(null)}
            listOpen={listOpen}
            onListClose={(stay) => {
              setListOpen(false);
              if (listFromPrice && !stay) goStep("price");
              setListFromPrice(false);
            }}
          />
        )}
        {step === "price" && (
          <>
            <PriceStep
              draft={draft}
              update={update}
              left={left}
              onGo={goTo}
              onSeeList={() => {
                // The step first: its tab gets the focus, for the list and what opens from it to give back.
                flushSync(() => goStep("materials"));
                setListFromPrice(true);
                setListOpen(true);
              }}
            />
            {!gap && toast}
          </>
        )}
      </div>
      <div className="actionbar editor-bar">
        <ErrorText>{error}</ErrorText>
        {step === "materials" && p.parts.length > 0 && (
          <button type="button" className={`btn ghost picked${partsLeft > 0 ? " asks" : ""}`} data-testid="picked" disabled={saving} onClick={() => setListOpen(true)}>
            <span>
              {p.parts.length} picked · {peso(soFar.total)}
            </span>
            {pickedNote && <small>{pickedNote}</small>}
          </button>
        )}
        <button type="button" className="btn" data-testid="editor-main" disabled={saving || !main.tap} onClick={main.tap ?? undefined}>
          {main.text}
        </button>
      </div>
      {gap && (
        <Sheet title={GAP_TITLE[gap.type] ?? "One more thing"} onClose={() => setGap(null)} toast={toast}>
          <GapForm
            gap={gap}
            library={library}
            sb={sb}
            onSaved={async () => {
              await reload();
              // Not the next form, when she opened one meanwhile.
              setGap((g) => (g === gap ? null : g));
            }}
          />
        </Sheet>
      )}
      <Tabs
        desktopOnly
        stays={() => {
          // A save that runs goes on without her.
          if (phase.current !== "idle") return false;
          if (staysHere()) return true;
          if (existing) discard();
          return false;
        }}
      />
    </div>
  );
}

function GapForm({ gap, ...rest }: { gap: Missing; library: Library; sb: ReturnType<typeof useReady>["sb"]; onSaved: () => Promise<void> }) {
  if (gap.type === "ink_rate") return <InkGap gap={gap} {...rest} />;
  if (gap.type === "machine_watts") return <WattsGap gap={gap} {...rest} />;
  return <RateGap sb={rest.sb} onSaved={rest.onSaved} />;
}
