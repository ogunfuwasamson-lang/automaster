"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

// a row of cards that carries on past the edge. a phone swipes it; a tablet (three across) and a computer (four) also
// have two arrows when there's more than fits. with the keyboard, moving to a card brings it into view by itself
export function Shelf({ title, more, children, cols, count }: { title: ReactNode; more: ReactNode; children: ReactNode; cols: string; count: number }) {
  const ref = useRef<HTMLUListElement>(null);
  const [end, setEnd] = useState<{ left: boolean; right: boolean }>({ left: true, right: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const look = () => setEnd({ left: el.scrollLeft < 8, right: el.scrollLeft + el.clientWidth > el.scrollWidth - 8 });
    look();
    el.addEventListener("scroll", look, { passive: true });
    const size = new ResizeObserver(look);
    size.observe(el);
    return () => {
      el.removeEventListener("scroll", look);
      size.disconnect();
    };
  }, []);
  const go = (way: 1 | -1) => ref.current?.scrollBy({ left: way * ref.current.clientWidth, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  const arrow = "grid size-10 place-items-center rounded-full bg-soft transition-opacity hover:bg-soft-line disabled:opacity-35 disabled:hover:bg-soft";
  return (
    <>
      <div className="flex min-h-11 items-center justify-between gap-3">
        {title}
        <div className="flex items-center gap-3">
          {more}
          {count > 3 && (
            <span className={`hidden gap-1.5 md:flex ${count > 4 ? "" : "lg:hidden"}`}>
              <button type="button" onClick={() => go(-1)} disabled={end.left} aria-label="Back" className={arrow}>
                <ChevronLeft className="size-5" aria-hidden />
              </button>
              <button type="button" onClick={() => go(1)} disabled={end.right} aria-label="More" className={arrow}>
                <ChevronRight className="size-5" aria-hidden />
              </button>
            </span>
          )}
        </div>
      </div>
      <ul ref={ref} className={`-mx-4 -mb-2 grid snap-x snap-mandatory grid-flow-col gap-3 overflow-x-auto scroll-px-4 px-4 pb-3 pt-1.5 [scrollbar-width:none] md:-mx-1 md:scroll-px-1 md:gap-4 md:px-1 [&::-webkit-scrollbar]:hidden ${cols}`}>
        {children}
      </ul>
    </>
  );
}
