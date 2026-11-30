"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { marginLevel, percent } from "@/lib/calc";
import { useApp } from "./AppProvider";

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
        <div className="loading" role="status">
          <span className="spinner" aria-hidden="true" />
          <span className="sr-only">Loading</span>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}

export function TopBar({ title, aside, back }: { title: React.ReactNode; aside?: React.ReactNode; back?: string | (() => void) }) {
  const router = useRouter();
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
            ‹ Back
          </button>
        )}
        <h1>{title}</h1>
      </div>
      {aside != null && <span className="aside">{aside}</span>}
    </header>
  );
}

export function Tabs() {
  const path = usePathname();
  const tabs = [
    { href: "/", label: "Products", match: (p: string) => p === "/" || p.startsWith("/products") },
    { href: "/materials", label: "Materials", match: (p: string) => p.startsWith("/materials") || p.startsWith("/machines") || p.startsWith("/printers") },
    { href: "/settings", label: "Settings", match: (p: string) => p.startsWith("/settings") },
  ];
  return (
    <nav className="tabs" aria-label="Main">
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} aria-current={t.match(path) ? "page" : undefined}>
          {t.label}
        </Link>
      ))}
    </nav>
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

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return (
    <div className="sheet-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2>{title}</h2>
          <button type="button" className="link-btn" onClick={onClose}>
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ErrorText({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return (
    <p className="error" role="alert">
      {children}
    </p>
  );
}
