"use client";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { peso } from "@/lib/calc";
import type { Best } from "@/lib/record";
import { itemsSummary, monthKey, monthLabel, orderRevenue } from "@/lib/sales";
import type { Order } from "@/lib/types";
import { useApp } from "./AppProvider";
import { Icon } from "./icons";
import { Cat, Picture } from "./scene/Drawing";
import { isStill, usePlace } from "./scene/usePlace";
import "./party.css";

interface Logged {
  order: Order;
  record: Best | null;
}

interface PartyState {
  /** A new order was saved: its receipt, or the celebration when it made a best month. */
  logged: (x: Logged) => void;
  /** An order that was not paid now is. */
  paid: (orderId: string) => void;
  /** The order just marked as paid. */
  paidId: string | null;
}

/** How long a payment is celebrated. */
const PAID_MS = 3200;

const Ctx = createContext<PartyState | null>(null);

export function PartyProvider({ children }: { children: React.ReactNode }) {
  // On every page, also those with no place on top: it keeps the Movement switch in force.
  usePlace();
  const { userId } = useApp();
  const [shown, setShown] = useState<Logged | null>(null);
  /** A new object for each payment, so an earlier one's timer cannot clear it. */
  const [justPaid, setJustPaid] = useState<{ id: string } | null>(null);
  /** Which burst is falling; 0 for none. */
  const [burst, setBurst] = useState(0);

  // A customer's name must not stay on the sign-in page, nor come up there when a save ends late.
  const user = useRef(userId);
  useEffect(() => {
    user.current = userId;
    if (userId) return;
    setShown(null);
    setJustPaid(null);
    setBurst(0);
  }, [userId]);

  // userId here is who was signed in when the save began.
  const logged = useCallback(
    (x: Logged) => {
      if (user.current !== userId) return;
      setJustPaid(null);
      setShown(x);
    },
    [userId],
  );
  const paid = useCallback(
    (orderId: string) => {
      if (user.current !== userId) return;
      setJustPaid({ id: orderId });
      if (!isStill()) setBurst((n) => n + 1);
    },
    [userId],
  );
  const endShown = useCallback(() => setShown(null), []);
  const endBurst = useCallback(() => setBurst(0), []);

  // Once the stamp has landed and the diamonds are down, so that it does not land again on the next visit.
  useEffect(() => {
    if (!justPaid) return;
    const timer = setTimeout(() => setJustPaid(null), PAID_MS);
    return () => clearTimeout(timer);
  }, [justPaid]);
  const paidId = justPaid?.id ?? null;

  const value = useMemo<PartyState>(() => ({ logged, paid, paidId }), [logged, paid, paidId]);
  return (
    <Ctx.Provider value={value}>
      {children}
      {/* Always there, so that what appears in it is read out. */}
      <div className="party-strip" role="status">
        {shown && !shown.record && <Printed key={shown.order.id} order={shown.order} onGone={endShown} />}
        {justPaid && (
          <span key={justPaid.id} className="sr-only">
            Marked as paid.
          </span>
        )}
      </div>
      {shown?.record && <BestMonth order={shown.order} best={shown.record} onGone={endShown} />}
      {burst > 0 && <PaidBurst key={burst} onGone={endBurst} />}
    </Ctx.Provider>
  );
}

export function useParty(): PartyState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useParty outside PartyProvider");
  return v;
}

/** held: not while this is true; the time starts again after it. */
function useGoneAfter(ms: number, onGone: () => void, held = false) {
  useEffect(() => {
    if (held) return;
    const timer = setTimeout(onGone, ms);
    return () => clearTimeout(timer);
  }, [ms, onGone, held]);
}

/** The receipt of the order just logged, coming out of the printer for a moment. */
function Printed({ order, onGone }: { order: Order; onGone: () => void }) {
  /** The keyboard's focus is on Close: it must not go away under it. */
  const [held, setHeld] = useState(false);
  useGoneAfter(4600, onGone, held);
  /** Where the focus was before Close. */
  const from = useRef<Element | null>(null);
  useLayoutEffect(() => {
    from.current = document.activeElement;
  }, []);
  return (
    <div
      className="party-printed al-sheet"
      onFocus={(e) => {
        setHeld(true);
        if (e.relatedTarget) from.current = e.relatedTarget;
      }}
      // In another window the focus is still here.
      onBlur={(e) => setHeld(e.currentTarget.contains(document.activeElement))}
    >
      <span className="party-cat al-hop">
        <Cat mood="happy" size={74} />
      </span>
      <Receipt order={order} />
      <button
        type="button"
        className="party-close"
        aria-label="Close"
        onClick={() => {
          (from.current as HTMLElement | null)?.focus({ preventScroll: true });
          onGone();
        }}
      >
        <Icon name="close" size={22} strokeWidth={2.25} />
      </button>
    </div>
  );
}

function Receipt({ order }: { order: Order }) {
  return (
    <div className="party-receipt" data-testid="receipt">
      <span className="sr-only">Order saved.</span>
      <div className="party-slot" aria-hidden="true" />
      <div className="party-out">
        <div className="party-paper al-print">
          <div className="party-who">
            <b>{order.customer || "No name"}</b>
            <span>
              {Number(order.ordered_on.slice(8))} {monthLabel(monthKey(order.ordered_on))}
            </span>
          </div>
          <div className="party-what">{itemsSummary(order)}</div>
          <div className="party-sum">
            <span>{order.paid ? "Paid" : order.down_payment ? "Partly paid" : "Not paid yet"}</span>
            <b>{peso(orderRevenue(order))}</b>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Over everything, once: the month that has just passed every other. */
function BestMonth({ order, best, onGone }: { order: Order; best: Best; onGone: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const totalsId = useId();
  const onOrders = usePathname() === "/orders";

  // A layout effect, after the order sheet's own cleanup: the focus is back on the page by then, so this gives it back there too.
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    // The focus goes to the button; on a short screen that would scroll the title away.
    dialog.scrollTop = 0;
    return () => dialog.close();
  }, []);

  return (
    // The button, Escape and Android's Back all end in the dialog's own close event.
    <dialog ref={ref} className="party-best" aria-labelledby={titleId} aria-describedby={totalsId} onClose={(e) => !e.currentTarget.open && onGone()}>
      <div className="party-stage">
        <Confetti count={64} height={760} clear />
        <Picture art="heartNight" width={214} />
        <h2 id={titleId} className="al-rise">
          {best.month} is your best month ever!
        </h2>
        <p id={totalsId} className="al-rise">
          {peso(best.total)} so far. That passes {best.passed}&apos;s {peso(best.passedTotal)}.
        </p>
        <Receipt order={order} />
        <div className="party-end">
          <span className="party-cat al-hop">
            <Cat mood="happy" size={76} />
          </span>
          <button type="button" className="btn" onClick={() => ref.current?.close()}>
            {onOrders ? "Back to orders" : "Back"}
          </button>
        </div>
      </div>
    </dialog>
  );
}

function PaidBurst({ onGone }: { onGone: () => void }) {
  useGoneAfter(PAID_MS, onGone);
  return (
    <div className="party-burst" data-testid="paid-burst">
      <Confetti count={34} height={800} />
    </div>
  );
}

/** The logo's colors. */
const COLORS = ["#E9048C", "#4493D6", "#FACD07", "#F58616", "#7A339B"];

/** Diamonds that fall once and stay where they land. height: the screen they were laid out for; clear: none behind the words. */
function Confetti({ count, height, clear }: { count: number; height: number; clear?: boolean }) {
  return (
    <div className="party-confetti" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => {
        const x = (i * 61) % 100;
        const y = (i * 37 + 11) % height;
        if (clear && x > 7 && x < 90 && y > 225 && y < 545) return null;
        const size = 6 + (i % 4) * 2.5;
        return (
          <i
            key={i}
            className={`al-c${(i % 3) + 1}`}
            style={{
              left: `${x}%`,
              top: `${(y / height) * 100}%`,
              width: size,
              height: size,
              background: COLORS[i % COLORS.length],
              animationDelay: `${((i * 7) % 12) / 20}s`,
            }}
          />
        );
      })}
    </div>
  );
}
