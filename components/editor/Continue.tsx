"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useReady } from "@/components/AppProvider";
import { useToast } from "@/components/Toast";
import { removeUnusedPhotos } from "@/lib/data";
import { dropDraft, keptDrafts, type Draft } from "@/lib/draft";
import "./Continue.css";

/** One line for each new product she has not finished, newest first. */
export function Continue() {
  const { sb, userId, products } = useReady();
  const { toast, say } = useToast();
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  // After the first render: the server has no localStorage.
  useEffect(() => setDrafts(keptDrafts(userId!)), [userId]);

  const lines = drafts.filter((d) => !removed.includes(d.product.id) && !products.some((p) => p.id === d.product.id));

  function remove(d: Draft, name: string) {
    const { id } = d.product;
    setRemoved((ids) => [...ids, id]);
    say(
      `Removed “${name}”.`,
      () => setRemoved((ids) => ids.filter((x) => x !== id)),
      () => {
        // Back or Forward took her into this draft while the message was up: it stays.
        if (window.location.pathname === `/edit/${id}`) return;
        dropDraft(id, userId!);
        const used = new Set(products.flatMap((p) => p.photos));
        // It can be saved already, with only the answer lost: that product is then not in products yet.
        void removeUnusedPhotos(sb, id, (d.meta.photosAdded ?? []).filter((path) => !used.has(path)));
      },
    );
  }

  return (
    <>
      {lines.length > 0 && (
        <ul className="continue" aria-label="Unfinished products">
          {lines.map((d) => {
            const name = d.product.name?.trim() || "Product with no name yet";
            return (
              <li key={d.product.id} data-testid="continue-line">
                <Link href={`/edit/${d.product.id}`}>
                  <span>Continue: {name}</span>
                  <small>{d.product.parts.length} picked</small>
                  <b aria-hidden="true">›</b>
                </Link>
                <button type="button" aria-label={`Remove ${name}`} onClick={() => remove(d, name)}>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v5M14 11v5" />
                  </svg>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {toast}
    </>
  );
}
