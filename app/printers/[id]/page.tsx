"use client";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { useReady } from "@/components/AppProvider";
import { PrinterForm } from "@/components/forms";
import { ErrorText, Screen, TopBar } from "@/components/ui";
import { deletePrinter } from "@/lib/data";

export default function PrinterEditPage() {
  return (
    <Screen>
      <PrinterEdit />
    </Screen>
  );
}

function PrinterEdit() {
  const { id } = useParams<{ id: string }>();
  const { sb, library, products, reload } = useReady();
  const router = useRouter();
  const existing = id === "new" ? undefined : library.printers.find((p) => p.id === id);
  const rates = existing ? library.inkRates.filter((r) => r.printer_id === existing.id) : [];
  const usedIn = existing ? products.filter((p) => p.printer_id === existing.id) : [];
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
      <TopBar title={existing ? "Edit printer" : "New printer"} back="/materials" />
      <div className="body">
        <PrinterForm
          key={existing?.id ?? "new"}
          initial={existing}
          initialRates={rates}
          suggestSize={library.materials.find((m) => m.category === "paper")?.paper_size ?? null}
          onSaved={async () => {
            await reload();
            router.push("/materials");
          }}
        />
        {existing && (
          <>
            <ErrorText>{error}</ErrorText>
            <button
              className="btn danger"
              type="button"
              onClick={async () => {
                const warn = usedIn.length
                  ? `Delete ${existing.name}? ${usedIn.length} product(s) will ask you to pick a printer.`
                  : `Delete ${existing.name}?`;
                if (!window.confirm(warn)) return;
                try {
                  await deletePrinter(sb, existing.id);
                  await reload();
                  router.push("/materials");
                } catch (e) {
                  setError(e instanceof Error ? e.message : "Could not delete.");
                }
              }}
            >
              Delete printer
            </button>
          </>
        )}
      </div>
    </div>
  );
}
