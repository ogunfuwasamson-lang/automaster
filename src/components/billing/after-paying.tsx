import { Check } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Panel } from "@/components/ui/page";
import { CREDITS } from "@/lib/credit-prices";
import { pictureOf } from "@/lib/look-art";

const SCENE_ASLEEP = pictureOf({ scene: "asleep" }).tall;

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

// said before anyone pays, and on the credits page: the agents aren't running right now, and credits don't run out
// while they aren't (lib/wallet pauses the expiry clock)
export function AiPaused({ since, note }: { since: string | null; note?: string }) {
  return (
    <div className="flex items-center gap-4 rounded-[26px] bg-[#02093b] p-5 text-white md:p-6" role="status">
      <img src={SCENE_ASLEEP} alt="" className="size-[72px] shrink-0 rounded-[20px] object-cover object-bottom md:size-[84px]" />
      <div className="min-w-0">
        <p className="text-[18px] font-[650] leading-[1.25]">Your agents are resting{since ? ` since ${day(since)}` : ""}</p>
        <p className="mt-1 max-w-[62ch] text-[16px] leading-[1.4] text-white/85">{note ?? "It's on our side, and they start again by themselves. The days they're off don't count towards your credits' 30 days."}</p>
      </div>
    </div>
  );
}

// back from a checkout: what arrived, and what is really happening now. it used to be the plain credits page, which
// said nothing had changed
export function AfterPaying({ credits, payRef, received, ai, apps }: { credits: number; payRef: string; received: { amount: number; until: string | null } | null; ai: { down: boolean; since: string | null }; apps: { id: string; status: string; school: string }[] }) {
  if (!received)
    return (
      <Panel tone="signal" className="p-5 md:p-7">
        <div role="status">
          <h2 className="font-serif text-[28px] leading-[1.08]">We&apos;re confirming your payment</h2>
          <p className="mt-2 max-w-[60ch] text-[16px] leading-[1.45]">It usually takes under a minute, and up to an hour if the bank is slow. Your credits appear here by themselves. If you weren&apos;t charged, you can try again below.</p>
          <ButtonLink href={`/credits?paid=${encodeURIComponent(payRef)}`} variant="secondary" className="mt-4">
            Look again
          </ButtonLink>
        </div>
      </Panel>
    );
  const going = apps.filter((a) => a.status !== "shortlisted");
  const sign = going.find((a) => a.status === "ready_for_review");
  const waiting = apps.filter((a) => a.status === "shortlisted").length;
  const can = Math.floor(credits / CREDITS.application);
  const now = ai.down
    ? "Your agents are resting on our side, so nothing has started yet. They start by themselves when they're back, and the days they're off don't count towards your 30."
    : sign
      ? `Your ${sign.school} application is written and waiting for you to read and sign.`
      : going.length
        ? `Your agents are carrying on with ${going.length === 1 ? going[0].school : `your ${going.length} applications`}.`
        : waiting
          ? "Nothing has started yet. Choose which programme comes first."
          : "Nothing has started yet. Your agents need a shortlist to work from.";
  const next = sign ? { href: `/applications/${sign.id}`, label: "Read and sign it" } : going.length ? { href: "/applications", label: "See your applications" } : { href: "/shortlist", label: waiting ? "Choose a programme" : "Build your shortlist" };
  return (
    <Panel tone="go" className="p-5 md:p-7">
      <div role="status">
        <p className="flex items-center gap-2 text-[16px] font-semibold text-go">
          <Check className="size-5" strokeWidth={2.6} aria-hidden /> Payment received
        </p>
        <h2 className="mt-1.5 font-serif text-[30px] leading-[1.06] md:text-[38px]">
          {received.amount} credits added{received.until ? `, until ${day(received.until)}` : ""}
        </h2>
        <p className="mt-2 max-w-[62ch] text-[16.5px] leading-[1.45]">
          {can > 0 ? `That's enough for ${can === 1 ? "one application" : `${can} applications`}. ` : ""}
          {now}
        </p>
        <ButtonLink href={next.href} size="lg" className="mt-5">
          {next.label}
        </ButtonLink>
      </div>
    </Panel>
  );
}
