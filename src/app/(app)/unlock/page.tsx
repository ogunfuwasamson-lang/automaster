import { requireUser } from "@/lib/supabase/server";
import { PageHeader, Section } from "@/components/ui/page";
import { ButtonLink } from "@/components/ui/button";
import { GetMore } from "@/components/billing/pay";
import { InviteCard } from "@/components/growth/invite-card";
import { billingState } from "@/lib/billing";
import { CREDITS } from "@/lib/credit-prices";
import { bachsReady } from "@/lib/bachs";
import { isLocked } from "@/lib/free-tier";
import { aiStatus } from "@/lib/ai-health";
import { AiPaused } from "@/components/billing/after-paying";
import { GROUP_SIZE, inviteUrl, referralCode, referralStats } from "@/lib/referrals";

export const dynamic = "force-dynamic";
export const metadata = { title: "Get your first application done" };

// where the "get your first application done" card leads: the two ways to get a submission credit, side by side
// (lib/free-tier)
export default async function Unlock() {
  const auth = await requireUser();
  if (!auth) return null;
  const uid = auth.user.id;
  const [locked, bill, code, stats, ai] = await Promise.all([
    isLocked(uid).catch(() => true),
    billingState(uid),
    referralCode(uid).catch(() => null),
    referralStats(uid).catch(() => ({ bonus: 0, joined: 0, finished: 0, requests: 0 })),
    aiStatus().catch(() => ({ down: false, since: null })),
  ]);
  if (!locked)
    return (
      <div className="mx-auto max-w-4xl">
        <PageHeader thing="key" title="Your agents are working" description="They're checking your fit and preparing your applications." actions={<ButtonLink href="/shortlist">Open your shortlist</ButtonLink>} />
      </div>
    );
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader thing="key" title="Get your first application done" description={`An application uses ${CREDITS.application} credits. There are two ways to get them.`} />
      {ai.down ? (
        <div className="mb-8">
          <AiPaused since={ai.since} />
        </div>
      ) : null}
      <div className="grid items-start gap-x-8 gap-y-9 lg:grid-cols-2">
        <Section title="Buy them">
          <GetMore model={bill.pricing.model} label={bill.pricing.label} bonus={bill.bonus} pro={bill.pro} until={bill.planUntil} cancelled={bill.cancelled} ready={bachsReady()} back="credits" />
        </Section>
        <Section title="Invite a friend">
          <InviteCard url={code ? inviteUrl(code) : null} joined={stats.joined} finished={stats.finished} bonus={stats.bonus} requests={stats.requests} groupAt={GROUP_SIZE - 1} />
        </Section>
      </div>
    </div>
  );
}
