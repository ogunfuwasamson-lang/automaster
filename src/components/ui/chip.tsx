import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

// a pill to pick from a set (regions, degrees, fields), or to filter a list
export function chipClass(on: boolean, size: "sm" | "md" = "sm") {
  return `inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-semibold transition-colors duration-150 ${size === "md" ? "min-h-11 px-[18px] text-[15.5px]" : "min-h-10 px-4 text-[15px]"} ${
    on ? "bg-ink text-on-ink" : "bg-[var(--quiet)] text-foreground hover:bg-[color-mix(in_srgb,var(--foreground)_7%,var(--quiet))]"
  }`;
}

export function Chip({ on, size = "sm", className = "", ...rest }: ComponentProps<"button"> & { on: boolean; size?: "sm" | "md" }) {
  return <button type="button" aria-pressed={on} className={`${chipClass(on, size)} ${className}`} {...rest} />;
}

// the filters over a list, each a link: on a phone they run past the edge
export function Filters({ label, items, className = "" }: { label: string; items: { href: string; label: string; count?: number; on: boolean }[]; className?: string }) {
  return (
    <nav aria-label={label} className={`-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0 [&::-webkit-scrollbar]:hidden ${className}`}>
      {items.map((i) => (
        <Link key={i.href} href={i.href} scroll={false} aria-current={i.on ? "page" : undefined} className={chipClass(i.on)}>
          {i.label}
          {i.count !== undefined && <span className={`font-medium tabular ${i.on ? "opacity-70" : "text-muted"}`}>{i.count}</span>}
        </Link>
      ))}
    </nav>
  );
}

// a quiet fact label: "No test", "Fee $90"
export function Tag({ children, tone = "plain" }: { children: ReactNode; tone?: "plain" | "go" | "stop" | "signal" | "accent" }) {
  const t = {
    plain: "bg-soft-line/55 text-foreground",
    go: "bg-go/12 text-go",
    stop: "bg-stop/10 text-stop",
    signal: "bg-signal/12 text-signal",
    accent: "bg-soft-line/55 text-foreground",
  }[tone];
  return <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-[11px] py-1 text-[14px] font-semibold ${t}`}>{children}</span>;
}
