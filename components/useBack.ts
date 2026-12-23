"use client";
import { useCallback, useEffect, useRef } from "react";

/** Backs in a row without a tap between that still stay on the page: three steps and an open sheet. */
const STOCK = 4;

/**
 * The phone's Back button or swipe calls onBack instead of leaving the page.
 * It works by a few extra history entries of this same page for Back to use
 * up, topped up when she taps.
 *
 * To leave the page for good (saved, or Back from the first step), call the
 * returned leave(() => router.replace(target)). It steps off the extra entries
 * first; without it, Back from the next page would open this one again. Keep
 * the page mounted until then, and use router.back() only inside go: anywhere
 * else it only calls onBack. A link she returns from, like one to Settings, needs no leave.
 */
export function useBack(onBack: () => void): (go: () => void) => void {
  const latest = useRef(onBack);
  useEffect(() => {
    latest.current = onBack;
  });
  const leave = useRef<(go: () => void) => void>(undefined);

  useEffect(() => {
    const here = location.href;
    /** The number of the entry she is on, 0 for the page's own. Not 0 at the start after a reload or on coming back. */
    let at: number = history.state?.extraForBack ?? 0;
    let leaving = false;
    let whenOff: (() => void) | undefined;

    // Only on a tap or key, as Chrome's Back skips entries added without one: a touch that scrolls and Escape do not count, so click, not pointerdown.
    const topUp = () => {
      // Also not after go() has started: the next page would then replace an extra entry, not this page.
      if (leaving) return;
      while (at < STOCK) {
        at += 1;
        // Next.js keeps its own data in the state, and the router breaks without it.
        history.pushState({ ...history.state, extraForBack: at }, "");
      }
    };

    const onPop = (e: PopStateEvent) => {
      // Another page: that is for the router.
      if (location.href !== here) return;
      // The router would restore this same page, and drop a navigation that onBack or go starts.
      e.stopImmediatePropagation();
      const was = at;
      at = e.state?.extraForBack ?? 0;
      if (leaving) {
        if (at > 0) return;
        const go = whenOff;
        whenOff = undefined;
        go?.();
      } else if (at < was) latest.current();
      // Else it was the browser's Forward: nothing to do.
    };

    leave.current = (go) => {
      if (leaving) return;
      leaving = true;
      if (at === 0) return go();
      whenOff = go;
      history.go(-at);
    };

    const listening = new AbortController();
    // Capture, to run before the router's own listener.
    const options = { capture: true, signal: listening.signal };
    window.addEventListener("popstate", onPop, options);
    window.addEventListener("click", topUp, options);
    window.addEventListener("keydown", (e) => e.key !== "Escape" && topUp(), options);
    if (at === 0 && navigator.userActivation?.hasBeenActive) topUp();
    return () => {
      listening.abort();
      // She left another way, e.g. by the sidebar during a save: the end of it must not pull her back.
      leave.current = undefined;
    };
  }, []);

  return useCallback((go: () => void) => leave.current?.(go), []);
}
