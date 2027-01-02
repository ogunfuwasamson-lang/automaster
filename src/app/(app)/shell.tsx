"use client";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

// the frame of every signed-in page. home is the one that differs: its page is plain white, and on a phone its picture
// runs to the top, so the header lies over it (the rules are in globals.css, .app-head)
export function Shell({ header, ink, children, after }: { header: ReactNode; ink: ReactNode; children: ReactNode; after: ReactNode }) {
  const home = usePathname() === "/dashboard";
  return (
    <div data-home={home || undefined} className={`relative min-h-dvh ${home ? "app-home" : ""}`}>
      <header className="app-head glass sticky top-0 z-30 border-b border-line">
        <div className="mx-auto flex h-16 max-w-[1320px] items-center gap-5 px-4 sm:px-6 lg:h-[72px] lg:px-8">{header}</div>
      </header>
      {!home && ink}
      <main id="main" tabIndex={-1} className={`relative z-10 mx-auto max-w-[1320px] ${home ? "pb-28 md:px-6 md:pt-2 lg:px-8 lg:pb-12" : "px-4 pb-32 pt-7 sm:px-6 lg:px-8 lg:pb-16 lg:pt-10"}`}>
        {children}
      </main>
      {after}
    </div>
  );
}
