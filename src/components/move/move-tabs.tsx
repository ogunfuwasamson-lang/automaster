"use client";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { chipClass } from "@/components/ui/chip";

// the Move page's tabs (redesign, 4 dec 2026): one part of the move at a time instead of one long page. the open tab
// follows the address's hash, so links from the dashboard, emails, WhatsApp and notifications ("/move#travel") open
// the right one, and a link to a section inside a tab ("#sponsors") opens its tab and scrolls to it

export type MoveTab = { id: string; label: string; badge?: number; content: ReactNode };

// section ids that live inside a tab, and the old section names links still use
const HOME: Record<string, string> = { plan: "overview", offers: "overview", week: "overview", road: "overview", funding: "money", sponsors: "money", fees: "money", due: "money", housing: "travel", flights: "travel", arrival: "settle" };

export function MoveTabs({ tabs }: { tabs: MoveTab[] }) {
  const ids = tabs.map((t) => t.id);
  const idKey = ids.join(",");
  const [tab, setTab] = useState(ids[0]);
  const buttons = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    const known = idKey.split(",");
    const read = () => {
      const h = decodeURIComponent(window.location.hash.slice(1));
      if (!h) return;
      const t = known.includes(h) ? h : HOME[h] && known.includes(HOME[h]) ? HOME[h] : null;
      if (!t) {
        // a section outside the tabs, or inside one: find which panel holds it
        const el = document.getElementById(h);
        const panel = el?.closest<HTMLElement>("[data-move-tab]")?.dataset.moveTab;
        if (panel && known.includes(panel)) {
          setTab(panel);
          requestAnimationFrame(() => document.getElementById(h)?.scrollIntoView({ block: "start" }));
        }
        return;
      }
      setTab(t);
      if (t !== h) requestAnimationFrame(() => document.getElementById(h)?.scrollIntoView({ block: "start" }));
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [idKey]);

  // on a phone the row runs past the edge: keep the open one in view (the row scrolls, not the page)
  useEffect(() => {
    const b = buttons.current[tab], row = b?.parentElement;
    if (b && row) row.scrollTo({ left: b.offsetLeft - (row.clientWidth - b.clientWidth) / 2 });
  }, [tab]);

  const open = (id: string, focus = false) => {
    setTab(id);
    window.history.replaceState(null, "", `#${id}`);
    if (focus) buttons.current[id]?.focus();
  };
  // arrow keys move between tabs (the WAI-ARIA tabs pattern)
  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const i = ids.indexOf(tab);
    const to = e.key === "ArrowRight" ? ids[(i + 1) % ids.length] : e.key === "ArrowLeft" ? ids[(i - 1 + ids.length) % ids.length] : e.key === "Home" ? ids[0] : e.key === "End" ? ids[ids.length - 1] : null;
    if (!to) return;
    e.preventDefault();
    open(to, true);
  };

  return (
    <div>
      <div role="tablist" aria-label="Parts of your move" className="sticky top-16 z-20 -mx-5 flex gap-2 overflow-x-auto bg-background/95 px-5 py-3 backdrop-blur [scrollbar-width:none] md:mx-0 md:px-0 lg:top-[72px] [&::-webkit-scrollbar]:hidden">
        {tabs.map((t) => {
          const on = t.id === tab;
          return (
            <button
              key={t.id}
              ref={(el) => {
                buttons.current[t.id] = el;
              }}
              type="button"
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={on}
              aria-controls={`panel-${t.id}`}
              tabIndex={on ? 0 : -1}
              onClick={() => open(t.id)}
              onKeyDown={onKey}
              className={chipClass(on, "md")}
            >
              {t.label}
              {t.badge ? (
                <span className="grid h-5 min-w-5 place-items-center rounded-full bg-signal px-[5px] text-[12.5px] font-[650] text-white tabular dark:text-neutral-950" aria-label={`${t.badge} for you`}>
                  {t.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" id={`panel-${t.id}`} aria-labelledby={`tab-${t.id}`} data-move-tab={t.id} hidden={t.id !== tab} className="pt-4 lg:pt-6">
          {t.content}
        </div>
      ))}
    </div>
  );
}
