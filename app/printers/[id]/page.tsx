"use client";
// Printers now live with the other machines.
import { useParams, useRouter } from "next/navigation";
import { useEffect } from "react";

export default function PrinterRedirect() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  useEffect(() => {
    router.replace(id === "new" ? "/machines/new?kind=printer" : `/machines/${id}`);
  }, [id, router]);
  return null;
}
