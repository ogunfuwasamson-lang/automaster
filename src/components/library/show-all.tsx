"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

// a long list opens with its first 24 entries and a button for the rest (one page had 1,271 awards: 286 phone screens).
// every entry is in the page from the start, so search engines read them all; app/site.css hides the rest (.short), and
// shows everything when scripts are off
export const FIRST = 24;

export function ShowAll({ total, noun, children }: { total: number; noun: string; children: ReactNode }) {
  const [all, setAll] = useState(total <= FIRST);
  const [asked, setAsked] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  // the button goes away when it's pressed: carry on from the first entry it brought in
  useEffect(() => {
    if (asked) box.current?.querySelectorAll<HTMLElement>("tbody tr, .rows > li")[FIRST]?.querySelector("a")?.focus({ preventScroll: true });
  }, [asked]);
  return (
    <div ref={box} className={all ? undefined : "short"}>
      {children}
      {all ? null : (
        <button
          type="button"
          className="btn line more"
          onClick={() => {
            setAll(true);
            setAsked(true);
          }}
        >
          Show all {total.toLocaleString("en")} {noun}
        </button>
      )}
    </div>
  );
}
