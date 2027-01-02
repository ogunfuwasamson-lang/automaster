import type { ReactNode } from "react";

// the frame of every signed-in page. one that opens with a picture (data-sky: components/ui/band, components/home/hero)
// has no margin round it on a phone, and the header lies over it (the rules are in globals.css, .app-page)
export function Shell({ header, children, after }: { header: ReactNode; children: ReactNode; after: ReactNode }) {
  return (
    <div className="app-page relative min-h-dvh">
      <header className="app-head glass sticky top-0 z-30 border-b border-line">
        <div className="mx-auto flex h-16 max-w-[1320px] items-center gap-5 px-4 sm:px-6 lg:h-[72px] lg:px-8">{header}</div>
      </header>
      <main
        id="main"
        tabIndex={-1}
        className="relative z-10 mx-auto max-w-[1320px] px-4 pb-32 pt-5 max-md:has-[[data-sky]]:px-0 max-md:has-[[data-sky]]:pb-28 max-md:has-[[data-sky]]:pt-0 md:px-6 md:pt-8 lg:px-8 lg:pb-16"
      >
        {children}
      </main>
      {after}
    </div>
  );
}
