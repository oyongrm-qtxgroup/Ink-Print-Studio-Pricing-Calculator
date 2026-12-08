"use client";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { Icon, type IconName } from "./icons";

/**
 * Hidden while the page is scrolled down, back as soon as it is scrolled up,
 * near the top, or at the end of the page: how a floating button behaves.
 */
export function useHideOnScroll(): [boolean, (hidden: boolean) => void] {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    let frame = 0;
    const check = () => {
      frame = 0;
      const y = window.scrollY;
      const atEnd = window.innerHeight + y >= document.documentElement.scrollHeight - 8;
      if (y < 48 || atEnd) setHidden(false);
      else if (y > last + 6) setHidden(true);
      else if (y < last - 6) setHidden(false);
      // Small jitters (a finger resting on the glass) neither hide nor show it.
      if (Math.abs(y - last) > 6) last = y;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  return [hidden, setHidden];
}

export interface FabChoice {
  label: string;
  icon: IconName;
  href: string;
}

/**
 * A screen's main action on a phone or tablet: a round-cornered button
 * floating over the bottom right, above the tabs, always in the same place.
 * It slides away while the list scrolls down and comes back on the way up.
 * On a laptop or desktop the same action sits in the header instead, so this
 * is not shown there.
 *
 * Give it an href (a link), an onClick (a button), or choices: then a tap
 * opens a short menu of them (Materials: a material or a machine).
 */
export function Fab({
  label,
  icon = "plus",
  href,
  onClick,
  choices,
  noTabs,
  testId,
}: {
  label: string;
  icon?: IconName;
  href?: string;
  onClick?: () => void;
  choices?: FabChoice[];
  /** A screen with no tab bar on a phone: the button sits lower. */
  noTabs?: boolean;
  testId?: string;
}) {
  const [hidden, setHidden] = useHideOnScroll();
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const showing = !hidden || open;

  // A scroll that hides the button closes its menu too.
  useEffect(() => {
    if (hidden) setOpen(false);
  }, [hidden]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const cls = ["fab", showing ? "" : "away", noTabs ? "no-tabs" : ""].filter(Boolean).join(" ");
  const content = (
    <>
      <Icon name={open ? "close" : icon} size={22} strokeWidth={2.25} />
      <span>{label}</span>
    </>
  );
  // Reaching it with the keyboard brings it back.
  const onFocus = () => setHidden(false);

  return (
    <>
      {open && <div className="fab-scrim" aria-hidden="true" onClick={() => setOpen(false)} />}
      <div className={cls} data-testid={testId}>
        {open && choices && (
          <div className="fab-menu" id={menuId} role="group" aria-label={label}>
            {choices.map((c) => (
              <Link key={c.href} href={c.href} className="fab-choice" onClick={() => setOpen(false)}>
                <span>{c.label}</span>
                <i aria-hidden="true">
                  <Icon name={c.icon} size={20} strokeWidth={2} />
                </i>
              </Link>
            ))}
          </div>
        )}
        {choices ? (
          <button type="button" className="fab-main" aria-expanded={open} aria-controls={menuId} onClick={() => setOpen((o) => !o)} onFocus={onFocus}>
            {content}
          </button>
        ) : href ? (
          <Link href={href} className="fab-main" onFocus={onFocus}>
            {content}
          </Link>
        ) : (
          <button type="button" className="fab-main" onClick={onClick} onFocus={onFocus}>
            {content}
          </button>
        )}
      </div>
    </>
  );
}
