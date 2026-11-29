"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabase } from "@/lib/supabase/client";
import { loadLibrary, loadProducts } from "@/lib/data";
import type { Library, Product } from "@/lib/types";

interface AppState {
  sb: SupabaseClient;
  /** undefined while the session is being read; null when signed out. */
  userId: string | null | undefined;
  library: Library | null;
  products: Product[] | null;
  loadError: string | null;
  reload: () => Promise<void>;
}

const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const sb = useMemo(() => getSupabase(), []);
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  const [library, setLibrary] = useState<Library | null>(null);
  const [products, setProducts] = useState<Product[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const loadSeq = useRef(0);

  useEffect(() => {
    let alive = true;
    sb.auth.getSession().then(({ data }) => alive && setUserId(data.session?.user.id ?? null));
    const { data: sub } = sb.auth.onAuthStateChange((_event, session) => setUserId(session?.user.id ?? null));
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [sb]);

  const reload = useCallback(async () => {
    const seq = ++loadSeq.current;
    try {
      const [lib, prods] = await Promise.all([loadLibrary(sb), loadProducts(sb)]);
      if (seq !== loadSeq.current) return;
      setLibrary(lib);
      setProducts(prods);
      setLoadError(null);
    } catch (e) {
      if (seq !== loadSeq.current) return;
      setLoadError(e instanceof Error ? e.message : "Could not load your data.");
    }
  }, [sb]);

  useEffect(() => {
    if (userId) {
      void reload();
    } else if (userId === null) {
      loadSeq.current++;
      setLibrary(null);
      setProducts(null);
    }
  }, [userId, reload]);

  const value = useMemo(
    () => ({ sb, userId, library, products, loadError, reload }),
    [sb, userId, library, products, loadError, reload],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp outside AppProvider");
  return v;
}

/** Library and products, available only once signed in and loaded. */
export function useReady() {
  const app = useApp();
  return { ...app, library: app.library!, products: app.products! };
}
