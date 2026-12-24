"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabase } from "@/lib/supabase/client";
import { loadBundles, loadExpenses, loadLibrary, loadOrders, loadProducts } from "@/lib/data";
import type { Bundle, Expense, Library, Order, Product } from "@/lib/types";

interface AppState {
  sb: SupabaseClient;
  /** undefined while the session is being read; null when signed out. */
  userId: string | null | undefined;
  library: Library | null;
  products: Product[] | null;
  /** Logged sales; null while loading or when they could not be read. */
  orders: Order[] | null;
  /** Orders failing to load leaves the rest of the app working; the Sales screen says so. */
  ordersError: string | null;
  /**
   * Her bundles, by name. Null while loading, before the bundles database update,
   * or when they could not be read: the app then offers no bundles, and the rest works.
   */
  bundles: Bundle[] | null;
  /**
   * Money that went out. Null while loading, or before the expenses database
   * update (the app then shows nothing about them), or, with expensesError, when
   * they could not be read.
   */
  expenses: Expense[] | null;
  /** Expenses failing to load leaves the rest of the app working; the Expenses side of Sales says so. */
  expensesError: string | null;
  loadError: string | null;
  reload: () => Promise<void>;
}

const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const sb = useMemo(() => getSupabase(), []);
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  const [library, setLibrary] = useState<Library | null>(null);
  const [products, setProducts] = useState<Product[] | null>(null);
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [bundles, setBundles] = useState<Bundle[] | null>(null);
  const [expenses, setExpenses] = useState<Expense[] | null>(null);
  const [expensesError, setExpensesError] = useState<string | null>(null);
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
      const [lib, prods, ords, bunds, exps] = await Promise.all([
        loadLibrary(sb),
        loadProducts(sb),
        loadOrders(sb).then(
          (o) => ({ ok: true as const, o }),
          (e: unknown) => ({ ok: false as const, e: e instanceof Error ? e.message : "Could not load your orders." }),
        ),
        // Bundles failing to load only hides bundles; a product in one still cannot be deleted (the database refuses).
        loadBundles(sb).catch(() => null),
        loadExpenses(sb).then(
          (x) => ({ ok: true as const, x }),
          (e: unknown) => ({ ok: false as const, e: e instanceof Error ? e.message : "Could not load your expenses." }),
        ),
      ]);
      if (seq !== loadSeq.current) return;
      setLibrary(lib);
      setProducts(prods);
      setOrders(ords.ok ? ords.o : null);
      setOrdersError(ords.ok ? null : ords.e);
      setBundles(bunds);
      setExpenses(exps.ok ? exps.x : null);
      setExpensesError(exps.ok ? null : exps.e);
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
      setOrders(null);
      setOrdersError(null);
      setBundles(null);
      setExpenses(null);
      setExpensesError(null);
    }
  }, [userId, reload]);

  const value = useMemo(
    () => ({ sb, userId, library, products, orders, ordersError, bundles, expenses, expensesError, loadError, reload }),
    [sb, userId, library, products, orders, ordersError, bundles, expenses, expensesError, loadError, reload],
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
