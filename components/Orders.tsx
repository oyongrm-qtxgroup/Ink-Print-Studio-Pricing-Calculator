"use client";
// Pieces shared by the Sales and Orders tabs.
import { peso } from "@/lib/calc";
import type { Unpaid } from "@/lib/sales";
import { useReady } from "./AppProvider";
import { Spinner, Tabs, TopBar } from "./ui";

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The screen while the orders load, or when they could not be. */
export function OrdersNotReady({ title }: { title: string }) {
  const { ordersError, reload } = useReady();
  return (
    <div className="app has-tabs">
      <TopBar title={title} />
      <div className="body">
        {ordersError ? (
          <div className="notice bad" role="alert">
            <b>Your orders could not be loaded.</b>
            <span>{ordersError}</span>
            <button type="button" className="btn small ghost" onClick={() => void reload()}>
              Try again
            </button>
          </div>
        ) : (
          <div className="loading" role="status">
            <Spinner />
            <span className="sr-only">Loading</span>
          </div>
        )}
      </div>
      <Tabs />
    </div>
  );
}

/** "₱9,000.00 not paid yet, from 2 orders, after ₱1,000.00 in down payments." Shown while anything is owed. */
export function UnpaidNote({ owed, children }: { owed: Unpaid; children?: React.ReactNode }) {
  if (owed.orders.length === 0) return null;
  return (
    <div className="notice warn" role="status" data-testid="unpaid-note">
      <span>
        <b>{peso(owed.amount)} not paid yet</b>, from {plural(owed.orders.length, "order", "orders")}
        {owed.downPayments > 0 ? `, after ${peso(owed.downPayments)} in down payments` : ""}.
      </span>
      {children}
    </div>
  );
}
