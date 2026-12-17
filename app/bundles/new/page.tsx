"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useReady } from "@/components/AppProvider";
import { BundleForm, BundleMissing } from "@/components/BundleForm";
import { Screen, Tabs, TopBar } from "@/components/ui";
import { productsHref } from "@/lib/bundles";
import { newKey } from "@/lib/recipe";

export default function NewBundlePage() {
  return (
    <Screen>
      <Suspense>
        <NewBundle />
      </Suspense>
    </Screen>
  );
}

/** A new bundle, or a copy of one (?from=its id: Duplicate). */
function NewBundle() {
  const { bundles } = useReady();
  const router = useRouter();
  const from = useSearchParams().get("from");
  const source = from ? bundles?.find((b) => b.id === from) : undefined;
  const copy = source ? { ...source, name: `${source.name} (copy)`, items: source.items.map((i) => ({ ...i, key: newKey() })) } : undefined;
  const back = source ? `/bundles/${source.id}` : productsHref("bundles");

  return (
    <div className="app narrow">
      <TopBar title={copy ? "Copy of a bundle" : "New bundle"} back={back} />
      {bundles === null ? (
        <BundleMissing title="Bundle" back={productsHref("all")} />
      ) : (
        <div className="body">
          <p className="help">
            Pick the products that go in it and how many of each, then the bundle&apos;s price. What it saves is worked out from each
            product&apos;s own price.
          </p>
          <BundleForm key={copy ? `copy-${from}` : "new"} initial={copy} copy onSaved={(id) => router.replace(`/bundles/${id}`)} />
        </div>
      )}
      <Tabs desktopOnly />
    </div>
  );
}
