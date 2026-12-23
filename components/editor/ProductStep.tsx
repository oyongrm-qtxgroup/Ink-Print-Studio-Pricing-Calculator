"use client";
import { useState } from "react";
import { SizeChips } from "@/components/forms";
import { PhotoStrip } from "@/components/PhotoStrip";
import type { useToast } from "@/components/Toast";
import { Chip, Sheet } from "@/components/ui";
import type { Draft } from "@/lib/draft";
import { groupForKind, SIZE_GROUPS } from "@/lib/sizes";
import { PRODUCT_KINDS, type AiField, type Product } from "@/lib/types";
import "./ProductStep.css";

const without = (list: AiField[], f: AiField) => list.filter((x) => x !== f);

/** Step 1: photos, name, kind and size. */
export function ProductStep({
  draft,
  update,
  onPhotoAdded,
  onPhotosBusy,
  onUseAiDraft,
  say,
  toast,
}: {
  draft: Draft;
  update: (fn: (p: Product) => Product) => void;
  onPhotoAdded: (path: string) => void;
  onPhotosBusy: (busy: boolean) => void;
  onUseAiDraft: () => void;
  say: ReturnType<typeof useToast>["say"];
  toast: React.ReactNode;
}) {
  const [open, setOpen] = useState<"kind" | "size" | null>(null);
  const p = draft.product;
  const { meta } = draft;
  // The AI was not sure of the size: its guesses come first, until one is picked.
  const guesses = meta.source === "ai" && !p.size && meta.sizeOptions?.length ? meta.sizeOptions : undefined;
  const close = () => setOpen(null);

  return (
    <>
      {meta.templateMatch && (
        <div className="notice ai" role="status">
          <span>
            These photos look like your template <b>“{meta.templateMatch.name}”</b>, so its recipe is loaded.
          </span>
          {meta.aiAlternative && (
            <button type="button" className="link-btn" style={{ alignSelf: "flex-start" }} onClick={onUseAiDraft}>
              Use the AI&apos;s draft instead
            </button>
          )}
        </div>
      )}
      {meta.notice && <p className="notice warn">{meta.notice}</p>}
      {(meta.source === "ai" || meta.templateMatch) && (
        <div className="ai-legend" aria-label="Legend">
          <span><i className="k-ai" />AI filled this in</span>
          <span><i className="k-ask" />Needs your answer</span>
        </div>
      )}

      <PhotoStrip
        productId={p.id}
        photos={p.photos}
        onChange={(next) => update((x) => ({ ...x, photos: next }))}
        onAdded={onPhotoAdded}
        onBusy={onPhotosBusy}
        say={say}
      />

      <div className="field">
        <label className="label" htmlFor="product-name">
          Product name
        </label>
        <div className={`input${p.ai_fields.includes("name") ? " ai" : ""}`}>
          <input
            id="product-name"
            name="product-name"
            placeholder="e.g. Wall calendar A3"
            value={p.name}
            maxLength={120}
            autoComplete="off"
            onChange={(e) => update((x) => ({ ...x, name: e.target.value, ai_fields: without(x.ai_fields, "name") }))}
          />
        </div>
      </div>

      <PickLine testId="kind-line" label="Kind of product" value={p.product_type} ai={p.ai_fields.includes("product_type")} onClick={() => setOpen("kind")} />
      <PickLine testId="size-line" label="Size" value={p.size} ai={p.ai_fields.includes("size")} unsure={!!guesses} onClick={() => setOpen("size")} />

      {open === null && toast}

      {open === "kind" && (
        <KindSheet
          value={p.product_type}
          ai={p.ai_fields.includes("product_type")}
          onChange={(t) => update((x) => ({ ...x, product_type: t, ai_fields: without(x.ai_fields, "product_type") }))}
          onClose={close}
          toast={toast}
        />
      )}

      {open === "size" && (
        <Sheet
          title="Size"
          onClose={close}
          toast={toast}
          footer={
            <button type="button" className="btn" onClick={close}>
              Done
            </button>
          }
        >
          <SizeChips
            ask={!!guesses}
            label={guesses ? "Size · pick one" : "Size"}
            groups={SIZE_GROUPS.product}
            prefer={groupForKind(p.product_type)}
            suggested={guesses}
            value={p.size}
            ai={p.ai_fields.includes("size")}
            onChange={(s) => update((x) => ({ ...x, size: s, ai_fields: without(x.ai_fields, "size") }))}
          />
        </Sheet>
      )}
    </>
  );
}

/** One tap on a kind picks it and closes; Other asks for her own words. */
function KindSheet({
  value,
  ai,
  onChange,
  onClose,
  toast,
}: {
  value: string | null;
  ai: boolean;
  onChange: (kind: string) => void;
  onClose: () => void;
  toast: React.ReactNode;
}) {
  /** Her own words, null while it is one of the kinds. Kept here, as what she types can match a kind on the way. */
  const [own, setOwn] = useState(() => (value === "Other" ? "" : value && !PRODUCT_KINDS.includes(value) ? value : null));
  const type = (words: string) => {
    setOwn(words);
    onChange(words.trim() || "Other");
  };
  return (
    <Sheet
      title="Kind of product"
      onClose={onClose}
      toast={toast}
      footer={
        own !== null && (
          <button type="button" className="btn" onClick={onClose}>
            Done
          </button>
        )
      }
    >
      <div className="chips">
        {PRODUCT_KINDS.map((t) => (
          <Chip
            key={t}
            on={t === "Other" ? own !== null : own === null && value === t}
            ai={ai}
            onClick={() => {
              if (t === "Other") return type(own ?? "");
              onChange(t);
              onClose();
            }}
          >
            {t}
          </Chip>
        ))}
      </div>
      {own !== null && (
        <div className="field">
          <label className="label" htmlFor="product-kind">
            What kind is it?
          </label>
          <div className={`input${ai ? " ai" : ""}`}>
            <input
              id="product-kind"
              name="product-kind"
              placeholder="e.g. Gift tag"
              value={own}
              maxLength={60}
              autoComplete="off"
              enterKeyHint="done"
              autoFocus={!own}
              onChange={(e) => type(e.target.value)}
            />
          </div>
        </div>
      )}
    </Sheet>
  );
}

/** One answer on one line; a tap opens its choices. */
function PickLine({
  testId,
  label,
  value,
  ai,
  unsure,
  onClick,
}: {
  testId: string;
  label: string;
  value: string | null;
  ai: boolean;
  unsure?: boolean;
  onClick: () => void;
}) {
  const marked = ai && !!value;
  return (
    <button type="button" className={`pick-line${marked ? " ai" : ""}${unsure ? " unsure" : ""}`} data-testid={testId} aria-haspopup="dialog" onClick={onClick}>
      <span>
        <span className="label">{label}</span>
        <span>
          {marked && <em>AI</em>}
          {value || (unsure ? "The AI is not sure. Pick one." : "Not picked")}
        </span>
      </span>
      <b>{value ? "Change" : "Pick"}</b>
    </button>
  );
}
