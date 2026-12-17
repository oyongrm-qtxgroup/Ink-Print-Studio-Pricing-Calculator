"use client";
import { useParams, useRouter } from "next/navigation";
import { useReady } from "@/components/AppProvider";
import { BundleForm, BundleMissing } from "@/components/BundleForm";
import { Screen, Tabs, TopBar } from "@/components/ui";
import { productsHref } from "@/lib/bundles";

export default function EditBundlePage() {
  return (
    <Screen>
      <EditBundle />
    </Screen>
  );
}

function EditBundle() {
  const { id } = useParams<{ id: string }>();
  const { bundles } = useReady();
  const router = useRouter();
  const bundle = bundles?.find((b) => b.id === id);

  return (
    <div className="app narrow">
      <TopBar title={bundle ? "Edit bundle" : "Not found"} back={bundle ? `/bundles/${id}` : productsHref("bundles")} />
      {bundle ? (
        <div className="body">
          <BundleForm key={bundle.id} initial={bundle} onSaved={(saved) => router.replace(`/bundles/${saved}`)} />
        </div>
      ) : (
        <BundleMissing title="Bundle" back={productsHref("bundles")} />
      )}
      <Tabs desktopOnly />
    </div>
  );
}
