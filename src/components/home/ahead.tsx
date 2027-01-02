"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { Ahead } from "@/lib/ahead";
import { Chip } from "@/components/ui/chip";
import { Panel } from "@/components/ui/page";
import { ThingPic } from "@/components/ui/soft";

const link = "mt-1.5 inline-flex min-h-8 items-center gap-1 text-[15px] font-semibold underline decoration-current/30 underline-offset-4 hover:decoration-current";

// the visa and the money for the countries they've picked, from before there's an offer (lib/ahead)
export function AheadSection({ plans, first }: { plans: Ahead[]; first?: string | null }) {
  const [at, setAt] = useState(() => Math.max(0, plans.findIndex((p) => p.id === first)));
  const p = plans[at];
  if (!p) return null;
  const name = (x: Ahead) => x.country.replace(/^the /, "").replace(/^./, (c) => c.toUpperCase());
  return (
    <section id="ahead" aria-labelledby="ahead-h" className="mt-14 scroll-mt-24 lg:mt-20">
      <h2 id="ahead-h" className="max-w-[22ch] text-balance font-serif text-[32px] leading-[1.05] lg:text-[46px]">
        Your visa and money, before the offer
      </h2>
      <p className="mt-2.5 max-w-[62ch] text-pretty text-[17px] leading-[1.45] text-muted">
        {p.steps.length ? `Counted back from courses that start around ${p.start}. Once a school says yes, your agents use its own dates.` : "What each country asks for, and when to start."}
      </p>
      {plans.length > 1 && (
        <div role="group" aria-label="Country" className="mt-5 flex flex-wrap gap-2">
          {plans.map((x, i) => (
            <Chip key={x.id} on={i === at} aria-pressed={i === at} onClick={() => setAt(i)}>
              {name(x)}
            </Chip>
          ))}
        </div>
      )}

      {p.blocked ? (
        <Panel tone="signal" className="mt-6 max-w-[760px] p-5 md:p-7">
          <p className="text-[19px] font-semibold leading-[1.25]">You can&apos;t get a new student visa for {p.country} right now</p>
          <p className="mt-2 max-w-[64ch] text-pretty text-[16px] leading-[1.45]">{p.blocked}</p>
          <Link href="/guides/us-f1-student-visa-after-admission" className={link}>
            What this means for you
          </Link>
        </Panel>
      ) : (
        <div className="mt-6 gap-x-12 lg:grid lg:grid-cols-[minmax(0,1fr)_380px]">
          <ol className="rounded-[26px] bg-soft px-5 py-2 md:px-7">
            {p.steps.map((s, n) => (
              <li key={s.key} className={`gap-x-6 py-4 md:flex ${n ? "border-t border-soft-line" : ""}`}>
                <p className={`shrink-0 text-[15px] leading-[1.45] md:w-[148px] md:text-[16px] ${s.when === "Now" ? "font-semibold text-signal" : "text-muted"}`}>{s.when}</p>
                <div className="min-w-0 flex-1">
                  <p className="text-[17px] font-semibold leading-[1.3]">{s.title}</p>
                  {s.detail ? <p className="mt-1 max-w-[58ch] text-pretty text-[15.5px] leading-[1.42] text-muted">{s.detail}</p> : null}
                  {s.href && s.cta ? (
                    s.away ? (
                      <a href={s.href} target="_blank" rel="noreferrer" className={link}>
                        {s.cta}
                        <ArrowUpRight className="size-4" aria-hidden />
                        <span className="sr-only">(opens in a new tab)</span>
                      </a>
                    ) : (
                      <Link href={s.href} className={link}>
                        {s.cta}
                      </Link>
                    )
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-4 self-start rounded-[26px] bg-soft p-6 md:p-7 lg:sticky lg:top-[92px] lg:mt-0">
            <ThingPic thing={p.free ? "globe" : "coins"} size={72} />
            {p.free ? (
              <>
                <p className="mt-4 font-serif text-[28px] leading-[1.08]">No student visa to ask for</p>
                <p className="mt-2 text-[16px] leading-[1.42] text-muted">With your passport you can study in {p.country} without one. Check whether you need to register when you arrive.</p>
              </>
            ) : p.money ? (
              <>
                <p className="mt-4 text-[16px] text-muted">{p.money.amount ? "To show for living costs" : "The money to show"}</p>
                {p.money.amount ? <p className="font-serif text-[46px] leading-[1.05] tabular">{p.money.amount}</p> : null}
                {p.money.usd ? <p className="text-[16px] text-muted">About ${p.money.usd.toLocaleString("en-US")}</p> : null}
                <p className="mt-3 text-pretty text-[16px] leading-[1.45]">{p.money.note}</p>
                {p.money.url ? (
                  <a href={p.money.url} target="_blank" rel="noreferrer" className={link}>
                    The official page
                    <ArrowUpRight className="size-4" aria-hidden />
                    <span className="sr-only">(opens in a new tab)</span>
                  </a>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
      )}
    </section>
  );
}
