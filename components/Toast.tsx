"use client";
import { useCallback, useEffect, useRef, useState } from "react";

type Message = { text: string; undo?: () => void; onGone?: () => void; timer: number };

/**
 * One short message at a time, with Undo when there is something to undo.
 * Render `toast` always, also with no message: in the open sheet when there is
 * one, else on the page. onGone runs once when the message ends without Undo.
 * onGone must not call say: on a replaced message it would wipe the new one.
 */
export function useToast(): {
  toast: React.ReactNode;
  say: (text: string, undo?: () => void, onGone?: () => void) => void;
} {
  const [shown, setShown] = useState<Message | null>(null);
  const current = useRef<Message | null>(null);

  /** Takes the message down. Only the first caller gets it, so it ends one way only. */
  const take = useCallback(() => {
    const m = current.current;
    current.current = null;
    clearTimeout(m?.timer);
    setShown(null);
    return m;
  }, []);

  const say = useCallback(
    (text: string, undo?: () => void, onGone?: () => void) => {
      const old = take();
      const timer = window.setTimeout(() => take()?.onGone?.(), undo ? 6000 : 3500);
      current.current = { text, undo, onGone, timer };
      setShown(current.current);
      old?.onGone?.();
    },
    [take],
  );

  useEffect(() => () => take()?.onGone?.(), [take]);

  return {
    toast: (
      <div className="toast" role="status">
        {shown && (
          // A new key for each message, so the same words twice are read out twice.
          <div className="toast-msg" key={shown.timer}>
            <span>{shown.text}</span>
            {shown.undo && (
              <button type="button" onClick={() => take()?.undo?.()}>
                Undo
              </button>
            )}
          </div>
        )}
      </div>
    ),
    say,
  };
}
