"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useReady } from "@/components/AppProvider";
import { Chip, Screen, TopBar } from "@/components/ui";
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
  const { library, products } = useReady();
  const router = useRouter();
  const templates = products.filter((p) => p.is_template);

  function byHand() {
    const p = emptyProduct(newKey());
    if (library.printers.length === 1) p.printer_id = library.printers[0].id;
    putDraft({ product: p, meta: { source: "manual" }, step: "parts" });
    router.push(`/edit/${p.id}`);
  }

  return (
    <div className="app">
      <TopBar title="New product" back="/" />
      <div className="body">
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
                    putDraft({ product: p, meta: { source: "template", templateMatch: { id: t.id, name: t.name } }, step: "parts" });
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
    </div>
  );
}
