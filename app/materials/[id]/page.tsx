"use client";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { useReady } from "@/components/AppProvider";
import { MaterialForm } from "@/components/forms";
import { ErrorText, Screen, TopBar } from "@/components/ui";
import { deleteMaterial } from "@/lib/data";

export default function MaterialEditPage() {
  return (
    <Screen>
      <MaterialEdit />
    </Screen>
  );
}

function MaterialEdit() {
  const { id } = useParams<{ id: string }>();
  const { sb, library, products, reload } = useReady();
  const router = useRouter();
  const existing = id === "new" ? undefined : library.materials.find((m) => m.id === id);
  const usedIn = existing ? products.filter((p) => p.parts.some((x) => x.material_id === existing.id)) : [];
  const [error, setError] = useState<string | null>(null);

  if (id !== "new" && !existing) {
    return (
      <div className="app">
        <TopBar title="Not found" back="/materials" />
      </div>
    );
  }

  return (
    <div className="app">
      <TopBar title={existing ? "Edit material" : "New material"} back="/materials" />
      <div className="body">
        <MaterialForm
          key={existing?.id ?? "new"}
          initial={existing}
          onSaved={async () => {
            await reload();
            router.push("/materials");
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
                  router.push("/materials");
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
    </div>
  );
}
