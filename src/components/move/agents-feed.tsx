import type { FeedLine } from "@/lib/move-feed";
import { Section } from "@/components/ui/page";
import { softClass } from "@/components/ui/soft";
import Link from "next/link";

// what the agents are on now, and what they did, newest first. links to the page's own tabs are plain anchors, so the
// tab switches without loading the page again
export function AgentsFeed({ feed, onIt, limit = 5 }: { feed: FeedLine[]; onIt: string[]; limit?: number }) {
  const row = (f: FeedLine, n: number) => (
    <span className={`flex min-h-[64px] items-center gap-4 py-3 ${n || onIt.length ? "border-t border-soft-line" : ""}`}>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-semibold leading-[1.3] underline-offset-4 group-hover:underline">{f.what}</span>
        {f.note ? <span className="mt-0.5 block text-[15px] leading-[1.35] text-muted">{f.note}</span> : null}
      </span>
      <span className="shrink-0 text-[15px] text-muted">{f.when}</span>
    </span>
  );
  return (
    <Section title="Your agents">
      <ul className={`${softClass} px-4 md:px-5`}>
        {onIt.slice(0, 4).map((x, n) => (
          <li key={x} className={`flex min-h-[56px] items-center gap-3.5 py-3 text-[16px] font-semibold leading-[1.3] ${n ? "border-t border-soft-line" : ""}`}>
            <span aria-hidden className="size-2.5 shrink-0 animate-pulse rounded-full bg-go ring-4 ring-go/20" />
            <span className="sr-only">Now: </span>
            {x}
          </li>
        ))}
        {feed.slice(0, limit).map((f, n) => (
          <li key={f.what + f.when}>
            {f.href.startsWith("/move#") ? (
              <a href={f.href.slice(5)} className="group block">
                {row(f, n)}
              </a>
            ) : (
              <Link href={f.href} className="group block">
                {row(f, n)}
              </Link>
            )}
          </li>
        ))}
        {!feed.length && !onIt.length && <li className="py-5 text-[16px] text-muted">What they do for your move shows here.</li>}
      </ul>
    </Section>
  );
}
