import { useEffect, useRef } from "react";

/** For the box of a drawing: its movement pauses while it is off screen. */
export function useRest<T extends Element>() {
  const box = useRef<T>(null);
  useEffect(() => {
    const el = box.current!;
    const seen = new IntersectionObserver((seenAt) => el.toggleAttribute("data-rest", !seenAt.at(-1)!.isIntersecting));
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  return box;
}
