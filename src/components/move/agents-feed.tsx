import Link from "next/link";
import { Bot } from "lucide-react";
import type { FeedLine } from "@/lib/move-feed";

// what the agents did, newest first, and what they're on now (redesign, 4 dec 2026): the agents' work made visible.
// on the Move page its links to the page's own tabs are plain anchors, so the tab switches without a navigation
export function AgentsFeed({ feed, onIt, limit = 5, bare = false, inPage = false }: { feed: FeedLine[]; onIt: string[]; limit?: number; bare?: boolean; inPage?: boolean }) {
  const lines = feed.slice(0, limit);
  const row = (f: FeedLine) => (
    <>
      <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-neutral-400" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] leading-snug font-medium">{f.what}</span>
        <span className="block text-[13px] leading-snug text-muted">{f.note}</span>
      </span>
      <span className="shrink-0 text-[12px] whitespace-nowrap text-muted tabular">{f.when}</span>
    </>
  );
  const body = (
    <>
      <ol className="divide-y divide-line/70">
        {lines.map((f) => (
          <li key={f.what + f.when}>
            {inPage && f.href.startsWith("/move#") ? (
              <a href={f.href.slice(5)} className="flex gap-3 py-2.5 hover:opacity-80">
                {row(f)}
              </a>
            ) : (
              <Link href={f.href} className="flex gap-3 py-2.5 hover:opacity-80">
                {row(f)}
              </Link>
            )}
          </li>
        ))}
        {!lines.length && <li className="py-2.5 text-[14px] text-muted">Your agents&apos; work shows here as it happens.</li>}
      </ol>
      {onIt.length > 0 && (
        <div className="mt-2 border-t border-line pt-3">
          <p className="mb-1.5 text-[12px] font-semibold text-neutral-700 dark:text-neutral-300">On it now</p>
          <ul className="space-y-1.5">
            {onIt.slice(0, 4).map((x) => (
              <li key={x} className="flex items-center gap-2 text-[13.5px] text-neutral-700 dark:text-neutral-300">
                <span className="size-2 shrink-0 animate-pulse rounded-full bg-go ring-4 ring-go/15" aria-hidden />
                {x}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
  if (bare) return body;
  return (
    <section aria-labelledby="agents-did" className="rounded-2xl border border-line bg-surface p-4 shadow-card sm:p-5">
      <h2 id="agents-did" className="mb-1 flex items-center gap-2 text-[16px] font-semibold">
        <Bot className="size-4 text-muted" aria-hidden />
        What your agents did
      </h2>
      {body}
    </section>
  );
}
