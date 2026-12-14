"use client";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useReady } from "@/components/AppProvider";
import { MaterialForm } from "@/components/forms";
import { ErrorText, Screen, TopBar, Tabs } from "@/components/ui";
import { deleteMaterial } from "@/lib/data";
import { CATEGORY_ORDER, materialsHref, parseFilter } from "@/lib/library";
import type { Category } from "@/lib/types";

export default function MaterialEditPage() {
  return (
    <Screen>
      <Suspense>
        <MaterialEdit />
      </Suspense>
    </Screen>
  );
}

function MaterialEdit() {
  const { id } = useParams<{ id: string }>();
  const { sb, library, products, reload } = useReady();
  const router = useRouter();
  const params = useSearchParams();
  // Back to the Materials filter this page was opened from; a new material starts in that filter's kind.
  const back = materialsHref(parseFilter(params.get("show")));
  const category = params.get("category");
  const startCategory = (CATEGORY_ORDER as string[]).includes(category ?? "") ? (category as Category) : undefined;
  const priced = id === "new" ? undefined : library.materials.find((m) => m.id === id);
  // A material on her list with no price yet opens here to have its price added.
  const waiting = id === "new" || priced ? undefined : library.toPrice?.find((m) => m.id === id);
  const existing = priced ?? waiting;
  const usedIn = priced ? products.filter((p) => p.parts.some((x) => x.material_id === priced.id)) : [];
  const [error, setError] = useState<string | null>(null);

  if (id !== "new" && !existing) {
    return (
      <div className="app narrow">
        <TopBar title="Not found" back={back} />
        <Tabs desktopOnly />
      </div>
    );
  }

  return (
    <div className="app narrow">
      <TopBar title={waiting ? "Add its price" : existing ? "Edit material" : "New material"} back={back} />
      <div className="body">
        {waiting && (
          <p className="help">
            {waiting.name} is on your list without a price. Add what a pack (or a roll) costs and how much is in it, and products can use it.
          </p>
        )}
        <MaterialForm
          key={existing?.id ?? "new"}
          initial={existing ?? (startCategory ? { category: startCategory } : undefined)}
          submitLabel={waiting ? "Save price" : undefined}
          usedIn={usedIn.length}
          onSaved={async () => {
            await reload();
            router.push(back);
          }}
        />
        {existing && (
          <>
            {usedIn.length > 0 && (
              <p className="help">
                Used in {usedIn.length} {usedIn.length === 1 ? "product" : "products"}: {usedIn.map((p) => p.name).join(", ")}.
                Changing the price here updates all of them.
              </p>
            )}
            <ErrorText>{error}</ErrorText>
            <button
              className="btn danger"
              type="button"
              onClick={async () => {
                const warn = usedIn.length
                  ? `Delete ${existing.name}? ${usedIn.length} product(s) will ask you to pick a new one.`
                  : `Delete ${existing.name}?`;
                if (!window.confirm(warn)) return;
                try {
                  await deleteMaterial(sb, existing.id);
                  await reload();
                  router.push(back);
                } catch (e) {
                  setError(e instanceof Error ? e.message : "Could not delete.");
                }
              }}
            >
              Delete material
            </button>
          </>
        )}
      </div>
      <Tabs desktopOnly />
    </div>
  );
}
