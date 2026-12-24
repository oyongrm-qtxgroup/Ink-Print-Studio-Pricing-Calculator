"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { marginLevel, percent } from "@/lib/calc";
import type { LibraryFilter } from "@/lib/library";
import { useApp } from "./AppProvider";
import { Icon, type IconName } from "./icons";
import { LoadingHeart } from "./Moment";
import { PlaceHead } from "./scene/PlaceHead";

/** Gate for signed-in screens: waits for data, sends to sign-in or first-run setup. */
export function Screen({
  children,
  requireSetup = true,
}: {
  children: React.ReactNode;
  requireSetup?: boolean;
}) {
  const { userId, library, loadError, reload } = useApp();
  const router = useRouter();
  const needsSetup = requireSetup && library && !library.settings?.setup_done;

  useEffect(() => {
    if (userId === null) router.replace("/login");
    else if (needsSetup) router.replace("/setup");
  }, [userId, needsSetup, router]);

  if (loadError && !library) {
    return (
      <div className="app">
        <div className="empty">
          <h2>Could not load your prices</h2>
          <p>{loadError}</p>
          <button className="btn" onClick={() => void reload()}>
            Try again
          </button>
        </div>
      </div>
    );
  }
  if (userId === undefined || userId === null || !library || needsSetup) {
    return (
      <div className="app">
        <LoadingHeart />
      </div>
    );
  }
  return <>{children}</>;
}

export function TopBar({
  title,
  aside,
  back,
  action,
  place,
}: {
  title: React.ReactNode;
  aside?: React.ReactNode;
  back?: string | (() => void);
  /** The screen's main button, shown in the header on a wide screen (a phone shows it in the page instead). */
  action?: React.ReactNode;
  /** One of the tabs: the day's place is on top. */
  place?: boolean;
}) {
  const router = useRouter();
  if (place) return <PlaceHead title={title} aside={aside} action={action} />;
  return (
    <header className="top">
      <div className="top-row">
        {back && (
          <button
            type="button"
            className="back"
            aria-label="Back"
            onClick={() => (typeof back === "string" ? router.push(back) : back())}
          >
            <Icon name="back" strokeWidth={2.25} />
          </button>
        )}
        <h1>{title}</h1>
      </div>
      {(aside != null || action) && (
        <div className="top-end">
          {aside != null && <span className="aside">{aside}</span>}
          {action && <div className="top-action">{action}</div>}
        </div>
      )}
    </header>
  );
}

/**
 * The main navigation. On a phone it is the bar of tabs at the bottom; on a
 * wide screen (laptop, desktop) it is a sidebar on the left with the badge.
 * desktopOnly: screens that have no tabs on a phone (a recipe, a product)
 * still get the sidebar on a wide screen.
 * stays: asked before a link leaves the page; true keeps her here.
 */
export function Tabs({ desktopOnly, stays }: { desktopOnly?: boolean; stays?: () => boolean } = {}) {
  const path = usePathname();
  const onNavigate = (e: { preventDefault: () => void }) => {
    if (stays?.()) e.preventDefault();
  };
  const tabs: { href: string; label: string; icon: IconName; match: (p: string) => boolean }[] = [
    { href: "/", label: "Products", icon: "products", match: (p) => p === "/" || p.startsWith("/products") || p.startsWith("/bundles") },
    { href: "/ideas", label: "Ideas", icon: "bulb", match: (p) => p.startsWith("/ideas") },
    { href: "/sales", label: "Sales", icon: "sales", match: (p) => p.startsWith("/sales") },
    { href: "/orders", label: "Orders", icon: "receipt", match: (p) => p.startsWith("/orders") },
    { href: "/materials", label: "Materials", icon: "materials", match: (p) => p.startsWith("/materials") || p.startsWith("/machines") || p.startsWith("/printers") },
    { href: "/settings", label: "Settings", icon: "settings", match: (p) => p.startsWith("/settings") },
  ];
  return (
    <nav className={`tabs${desktopOnly ? " desktop-only" : ""}`} aria-label="Main">
      <Link href="/" className="nav-brand" onNavigate={onNavigate}>
        <img src="/icons/badge-192.png" alt="" width={44} height={44} />
        <span>Ink Print Studio</span>
      </Link>
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} onNavigate={onNavigate} aria-current={t.match(path) ? "page" : undefined}>
          <Icon name={t.icon} strokeWidth={t.match(path) ? 2 : 1.75} />
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

/** Loading: a registration mark turning. */
export function Spinner() {
  return (
    <span className="spinner" aria-hidden="true">
      <Icon name="registration" size={40} strokeWidth={2} />
    </span>
  );
}

type Kind = Exclude<LibraryFilter, "all"> | "all";

/** A small process-color patch for a kind of thing in the library. */
export function Swatch({ kind, size }: { kind: Kind; size?: "sm" | "md" }) {
  const cls = `swatch ${kind}${size ? ` ${size}` : ""}`;
  if (kind === "all") {
    return (
      <span className={cls} aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </span>
    );
  }
  if (kind === "machines") {
    return (
      <span className={cls} aria-hidden="true">
        <Icon name="registration" size={size === "sm" ? 12 : 16} strokeWidth={2.5} />
      </span>
    );
  }
  return <span className={cls} aria-hidden="true" />;
}

/** The tile at the head of a row: the kind's tint with a glyph. */
export function Tile({ kind, icon, small }: { kind: Exclude<Kind, "all">; icon: IconName; small?: boolean }) {
  return (
    <span className={`tile ${kind}${small ? " sm" : ""}`} aria-hidden="true">
      <Icon name={icon} size={small ? 18 : 22} strokeWidth={small ? 2 : 1.75} />
    </span>
  );
}

export function Chip({
  on,
  ai,
  suggest,
  add,
  onClick,
  children,
  disabled,
  label,
}: {
  on?: boolean;
  ai?: boolean;
  suggest?: boolean;
  add?: boolean;
  onClick?: () => void;
  children: React.ReactNode;
  disabled?: boolean;
  label?: string;
}) {
  const cls = ["chip", on && ai ? "ai" : "", suggest ? "suggest" : "", add ? "add" : ""].filter(Boolean).join(" ");
  return (
    <button
      type="button"
      className={cls}
      aria-pressed={add ? undefined : !!on}
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={on && ai ? "Filled in by AI from the photos" : undefined}
    >
      {children}
    </button>
  );
}

export function MarginPill({ margin, suffix = "" }: { margin: number | null; suffix?: string }) {
  if (margin === null) return <span className="pill none">No price yet</span>;
  return (
    <span className={`pill ${marginLevel(margin)}`}>
      {percent(margin)}
      {suffix}
    </span>
  );
}

function parseAmount(s: string): number | null {
  const cleaned = s.replace(/[₱,\s]/g, "");
  if (cleaned === "" || cleaned === ".") return null;
  const v = Number(cleaned);
  return Number.isFinite(v) && v >= 0 ? v : null;
}

/** Number entry that keeps what she typed (e.g. "12.") until it parses. */
export function AmountInput({
  value,
  onChange,
  label,
  prefix,
  suffix,
  placeholder,
  ai,
  decimals = 2,
  integer,
  autoFocus,
  name,
  ariaLabel,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  label?: string;
  /** Accessible name when there is no visible label. */
  ariaLabel?: string;
  prefix?: string;
  suffix?: string;
  placeholder?: string;
  ai?: boolean;
  decimals?: number;
  integer?: boolean;
  autoFocus?: boolean;
  name?: string;
}) {
  const id = useId();
  const [text, setText] = useState(value == null ? "" : String(value));
  useEffect(() => {
    // Sync when the value changes from outside (not while she is typing the same number).
    setText((t) => (parseAmount(t) === value ? t : value == null ? "" : String(value)));
  }, [value]);
  return (
    <div className="field">
      {label && (
        <label className="label" htmlFor={id}>
          {label}
        </label>
      )}
      <div className={`input${ai ? " ai" : ""}`}>
        {prefix && <span className="pre">{prefix}</span>}
        <input
          id={id}
          name={name}
          aria-label={label ? undefined : ariaLabel}
          className="mono"
          inputMode={integer ? "numeric" : "decimal"}
          enterKeyHint="done"
          autoComplete="off"
          placeholder={placeholder}
          value={text}
          autoFocus={autoFocus}
          onChange={(e) => {
            let t = e.target.value.replace(integer ? /[^\d]/g : /[^\d.,]/g, "");
            const dot = t.indexOf(".");
            if (dot >= 0) t = t.slice(0, dot + 1) + t.slice(dot + 1).replace(/\./g, "").slice(0, decimals);
            setText(t);
            onChange(parseAmount(t));
          }}
        />
        {suffix && <small>{suffix}</small>}
      </div>
    </div>
  );
}

export function Stepper({
  value,
  onChange,
  min = 0,
  step = 1,
  ai,
  label,
  unit,
}: {
  value: number | null;
  onChange: (v: number) => void;
  min?: number;
  step?: number;
  ai?: boolean;
  label: string;
  unit?: string;
}) {
  const v = value ?? 0;
  return (
    <div className="row" style={{ gap: 12 }}>
      <div className={`stepper${ai ? " ai" : ""}`} role="group" aria-label={label}>
        <button type="button" aria-label={`Less ${label}`} disabled={v - step < min} onClick={() => onChange(Math.max(min, v - step))}>
          −
        </button>
        <output aria-live="polite">{value == null ? "–" : v}</output>
        <button type="button" aria-label={`More ${label}`} onClick={() => onChange(v + step)}>
          +
        </button>
      </div>
      {unit && <span className="muted">{unit}</span>}
    </div>
  );
}

/**
 * A form over the page: from the bottom on a phone, in the middle on a wide
 * screen. Mount it to open it, unmount it to close it.
 */
export function Sheet({
  title,
  onClose,
  children,
  footer,
  head,
  toast,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  /** Stays in view at the bottom while the content scrolls. */
  footer?: React.ReactNode;
  /** Shown instead of the title, which stays the sheet's accessible name. */
  head?: React.ReactNode;
  /** From useToast: the page's own messages cannot be tapped while a sheet is open. */
  toast?: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const pressedOutside = useRef(false);

  // A layout effect, because its cleanup runs before the dialog leaves the page: only then does close() give the focus back.
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement as HTMLElement | null;
    dialog.showModal();
    return () => {
      dialog.close();
      // When a sheet and the one over it go together, the upper one still blocks the focus at close().
      queueMicrotask(() => {
        if (document.activeElement === document.body) opener?.focus({ preventScroll: true });
      });
    };
  }, []);

  // React passes events of a sheet inside this one, and a file picker's own "cancel", up to here: only this dialog's count.
  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-label={title}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        onClose();
      }}
      onClose={(e) => {
        // Closed by the browser itself (Android's Back), not by the cleanup above.
        if (e.target === e.currentTarget && e.currentTarget.isConnected && !e.currentTarget.open) onClose();
      }}
      onPointerDown={(e) => {
        pressedOutside.current = isOutside(e);
      }}
      // On click, not on release: closing on release would let the same tap land on the page behind.
      onClick={(e) => {
        if (pressedOutside.current && isOutside(e)) onClose();
      }}
    >
      <div className="row sheet-head">
        {head ?? <h2>{title}</h2>}
        <button type="button" className="link-btn" onClick={onClose}>
          Close
        </button>
      </div>
      <div className="sheet-body">{children}</div>
      {toast && <div className="sheet-toast">{toast}</div>}
      {footer && <div className="sheet-foot">{footer}</div>}
    </dialog>
  );
}

/** On the backdrop. It belongs to the dialog, as its padding does, so the position decides. */
function isOutside(e: React.MouseEvent<HTMLDialogElement>): boolean {
  if (e.target !== e.currentTarget) return false;
  const r = e.currentTarget.getBoundingClientRect();
  return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
}

export function ErrorText({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return (
    <p className="error" role="alert">
      {children}
    </p>
  );
}
