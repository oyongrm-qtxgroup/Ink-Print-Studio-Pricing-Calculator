"use client";
import { useEffect, useState } from "react";
import { isStill } from "./scene/usePlace";
import "./money.css";

const MS = 700;

/**
 * A figure that counts up once when it appears. The text is always format(value):
 * the figures in between are only drawn over it (money.css), so no screen reader or test reads them.
 */
export function Count({ value, format }: { value: number; format: (n: number) => string }) {
  const [first] = useState(value);
  /** How far it has counted, 0 to 1. */
  const [at, setAt] = useState(() => (isStill() || document.hidden ? 1 : 0));
  // Once the value has changed it stays put, also if it changes back.
  if (value !== first && at < 1) setAt(1);

  useEffect(() => {
    if (at === 1) return;
    const from = performance.now();
    let frame = 0;
    const end = () => {
      cancelAnimationFrame(frame);
      setAt(1);
    };
    const step = () => {
      const t = (performance.now() - from) / MS;
      if (t >= 1) return end();
      // Finished stays finished, also when a new value ended it between two frames.
      setAt((a) => (a === 1 ? 1 : 1 - (1 - Math.max(0, t)) ** 3));
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    // Frames can stop coming (a hidden tab); the right figure must not wait for them.
    const late = setTimeout(end, MS + 100);
    document.addEventListener("visibilitychange", end);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(late);
      document.removeEventListener("visibilitychange", end);
    };
    // Only when it appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (at === 1 || value !== first) return format(value);
  const part = value * at;
  return (
    <span className="tally" data-n={format(Number.isInteger(value) ? Math.round(part) : part)}>
      {format(value)}
    </span>
  );
}
