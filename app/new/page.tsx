"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useReady } from "@/components/AppProvider";
import { Continue } from "@/components/editor/Continue";
import { Chip, Screen, TopBar, Tabs } from "@/components/ui";
import { putDraft } from "@/lib/draft";
import { emptyProduct, fromTemplate, newKey } from "@/lib/recipe";

export default function NewProductPage() {
  return (
    <Screen>
      <NewProduct />
    </Screen>
  );
}

function NewProduct() {
  const { products } = useReady();
  const router = useRouter();
  const templates = products.filter((p) => p.is_template);

  function byHand() {
    const p = emptyProduct(newKey());
    putDraft({ product: p, meta: { source: "manual" }, step: "product" });
    router.push(`/edit/${p.id}`);
  }

  return (
    <div className="app narrow">
      <TopBar title="New product" back="/" />
      <div className="body">
        <Continue />
        <Link className="btn" href="/new/photos">
          Take or upload photos
        </Link>
        <p className="help">Up to 6 photos: the cover, one inside page, the binding. The AI drafts the parts from your materials; you check them.</p>
        <button className="btn ghost" type="button" onClick={byHand}>
          Enter it by hand
        </button>
        {templates.length > 0 && (
          <section className="stack" aria-label="Templates">
            <h2 className="section-title">Start from a template</h2>
            <div className="chips">
              {templates.map((t) => (
                <Chip
                  key={t.id}
                  onClick={() => {
                    const p = fromTemplate(t, newKey());
                    putDraft({ product: p, meta: { source: "template", templateMatch: { id: t.id, name: t.name } }, step: "product" });
                    router.push(`/edit/${p.id}`);
                  }}
                >
                  {t.name}
                </Chip>
              ))}
            </div>
          </section>
        )}
      </div>
      <Tabs desktopOnly />
    </div>
  );
}
