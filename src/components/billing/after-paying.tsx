import Link from "next/link";
import { ArrowRight, Check, Clock } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { CREDITS } from "@/lib/credit-prices";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

// said before anyone pays, and on the credits page: the agents aren't running right now, and credits don't run out
// while they aren't (lib/wallet pauses the expiry clock)
export function AiPaused({ since, plain = false }: { since: string | null; plain?: boolean }) {
  return (
    <p className={plain ? "text-sm leading-relaxed text-muted" : "flex gap-3 rounded-2xl border border-line bg-surface px-5 py-4 text-[15px] leading-relaxed"} role="status">
      {plain ? null : <Clock className="mt-1 size-4 shrink-0 text-signal" aria-hidden />}
      <span>
        The agents are paused on our side{since ? ` since ${day(since)}` : ""}. New work starts when they&apos;re back, on its own. The days they&apos;re off don&apos;t count towards your credits&apos; 30 days.
      </span>
    </p>
  );
}

// back from a checkout: what arrived, and what is really happening now. it used to be the plain credits page, which
// said nothing had changed
export function AfterPaying({ credits, payRef, received, ai, apps }: { credits: number; payRef: string; received: { amount: number; until: string | null } | null; ai: { down: boolean; since: string | null }; apps: { id: string; status: string; school: string }[] }) {
  if (!received)
    return (
      <section className="rounded-3xl border border-line bg-surface px-5 py-5 shadow-card sm:px-7" role="status">
        <h2 className="font-serif text-[24px] leading-tight">We&apos;re confirming your payment</h2>
        <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted">This usually takes under a minute, and up to an hour if the bank is slow. Your credits appear here on their own. If you weren&apos;t charged, nothing happens and you can try again below.</p>
        <Link href={`/credits?paid=${encodeURIComponent(payRef)}`} className="tap mt-3 inline-block text-[14px] font-semibold underline underline-offset-4">
          Check again
        </Link>
      </section>
    );
  const going = apps.filter((a) => a.status !== "shortlisted");
  const sign = going.find((a) => a.status === "ready_for_review");
  const waiting = apps.filter((a) => a.status === "shortlisted").length;
  const can = Math.floor(credits / CREDITS.application);
  const now = ai.down
    ? "The agents are paused on our side, so nothing has started yet. They start on their own as soon as they're back, and the days they're off don't count towards your 30."
    : sign
      ? `Your ${sign.school} application is written and waiting for you to read and sign.`
      : going.length
        ? `The agents are carrying on with ${going.length === 1 ? going[0].school : `your ${going.length} applications`}.`
        : waiting
          ? "Nothing has started yet: choose which programme the agents should prepare first."
          : "Nothing has started yet: the agents need a shortlist to work from.";
  const next = sign ? { href: `/applications/${sign.id}`, label: "Read and sign it" } : going.length ? { href: "/applications", label: "See your applications" } : { href: "/shortlist", label: waiting ? "Choose a programme" : "Build your shortlist" };
  return (
    <section className="rounded-3xl border border-line bg-surface px-5 py-6 shadow-card sm:px-7" role="status">
      <p className="flex items-center gap-2 text-[14px] font-medium text-go">
        <Check className="size-4" aria-hidden /> Payment received
      </p>
      <h2 className="mt-1.5 font-serif text-[26px] leading-tight sm:text-[30px]">
        {received.amount} credits added{received.until ? `, until ${day(received.until)}` : ""}
      </h2>
      <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted">
        {can > 0 ? `You have ${credits} credits, enough for ${can} application${can === 1 ? "" : "s"}. ` : `You have ${credits} credits. `}
        {now}
      </p>
      <ButtonLink href={next.href} className="mt-5">
        {next.label} <ArrowRight className="size-4" aria-hidden />
      </ButtonLink>
    </section>
  );
}
