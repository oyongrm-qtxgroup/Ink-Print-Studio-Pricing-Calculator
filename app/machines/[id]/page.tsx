"use client";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useReady } from "@/components/AppProvider";
import { MachineForm } from "@/components/forms";
import { ErrorText, Screen, TopBar, Tabs } from "@/components/ui";
import { deleteMachine } from "@/lib/data";
import { materialsHref, parseFilter } from "@/lib/library";
import { inksOf, normalizeProduct } from "@/lib/recipe";
import { MACHINE_KIND_LABEL, type MachineKind } from "@/lib/types";

export default function MachineEditPage() {
  return (
    <Screen>
      <Suspense>
        <MachineEdit />
      </Suspense>
    </Screen>
  );
}

function MachineEdit() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const kindParam = params.get("kind") as MachineKind | null;
  // Back to the Materials filter this page was opened from.
  const back = materialsHref(parseFilter(params.get("show")));
  const { sb, library, products, reload } = useReady();
  const router = useRouter();
  const existing = id === "new" ? undefined : library.machines.find((m) => m.id === id);
  const rates = existing ? library.inkRates.filter((r) => r.printer_id === existing.id) : [];
  const inks = existing ? inksOf(library, existing.id) : [];
  // Products as they are priced today: each printed part on its own printer.
  const current = existing ? products.map((p) => normalizeProduct(p, library)) : [];
  const printsFor = existing ? current.filter((p) => p.parts.some((x) => x.kind === "printed" && x.printer_id === existing.id)) : [];
  const usedBy = existing ? current.filter((p) => p.parts.some((x) => x.kind === "machine" && x.machine_id === existing.id)) : [];
  const [error, setError] = useState<string | null>(null);

  if (id !== "new" && !existing) {
    return (
      <div className="app narrow">
        <TopBar title="Not found" back={back} />
        <Tabs desktopOnly />
      </div>
    );
  }

  const title = existing ? `Edit ${MACHINE_KIND_LABEL[existing.kind].toLowerCase()}` : "New machine";

  return (
    <div className="app narrow">
      <TopBar title={title} back={back} />
      <div className="body">
        <MachineForm
          key={existing?.id ?? "new"}
          initial={existing ?? (kindParam && kindParam in MACHINE_KIND_LABEL ? { kind: kindParam } : undefined)}
          initialRates={rates}
          initialInks={inks}
          suggestSize={library.materials.find((m) => m.category === "paper")?.paper_size ?? null}
          onSaved={async () => {
            await reload();
            router.push(back);
          }}
        />
        {existing && (
          <>
            <ErrorText>{error}</ErrorText>
            <button
              className="btn danger"
              type="button"
              onClick={async () => {
                const notes = [
                  printsFor.length ? `${printsFor.length} product(s) will ask you to pick a printer.` : "",
                  usedBy.length ? `It will be taken off ${usedBy.length} product(s) that use it.` : "",
                ].filter(Boolean);
                if (!window.confirm([`Delete ${existing.name}?`, ...notes].join(" "))) return;
                try {
                  await deleteMachine(sb, existing.id);
                  await reload();
                  router.push(back);
                } catch (e) {
                  setError(e instanceof Error ? e.message : "Could not delete.");
                }
              }}
            >
              Delete {MACHINE_KIND_LABEL[existing.kind].toLowerCase()}
            </button>
          </>
        )}
      </div>
      <Tabs desktopOnly />
    </div>
  );
}
