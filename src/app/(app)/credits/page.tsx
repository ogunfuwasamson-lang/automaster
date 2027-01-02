import { requireUser } from "@/lib/supabase/server";
import { Section } from "@/components/ui/page";
import { SoftList, SoftRow } from "@/components/ui/soft";
import { GetMore } from "@/components/billing/pay";
import { Purse } from "@/components/billing/purse";
import { InviteCard } from "@/components/growth/invite-card";
import { billingState, confirmReturn } from "@/lib/billing";
import { bachsReady } from "@/lib/bachs";
import { creditHistory, type HistoryItem } from "@/lib/wallet";
import { CREDITS } from "@/lib/credit-prices";
import { aiStatus } from "@/lib/ai-health";
import { AfterPaying, AiPaused } from "@/components/billing/after-paying";
import { GROUP_SIZE, inviteUrl, referralCode, referralStats } from "@/lib/referrals";

export const dynamic = "force-dynamic";
export const metadata = { title: "Credits" };

// the credit wallet (lib/wallet): what's left, what each thing costs, every credit in and out, and how to get more.
// the balance in the top bar links here; so do the low-credit notices.

const USES: [string, number, string][] = [
  ["An application, start to finish", CREDITS.application, "Set aside when your agents start it. Given back if you drop it before it's sent"],
  ["Checking a programme or a scholarship", CREDITS.check, "Free for the programmes Ivyward has already checked"],
  ["Asking for a waiver or aid", CREDITS.request, "One request, written and sent for you"],
];

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

// a search checks several programmes at once: one row per day for those, with the programmes listed under it
type Row = HistoryItem & { count?: number; names?: string[] };
function group(items: HistoryItem[]): Row[] {
  const out: Row[] = [];
  for (const it of items) {
    const last = out[out.length - 1];
    const isCheck = it.dir === "out" && it.title.startsWith("Checked");
    if (isCheck && last?.count && last.at.slice(0, 10) === it.at.slice(0, 10) && last.status === it.status) {
      last.count++;
      last.amount += it.amount;
      last.names!.push(it.title.replace(/^Checked /, "") + (it.detail ? `, ${it.detail}` : ""));
      continue;
    }
    out.push(isCheck ? { ...it, count: 1, names: [it.title.replace(/^Checked /, "") + (it.detail ? `, ${it.detail}` : "")] } : { ...it });
  }
  return out.map((r) => (r.count && r.count > 1 ? { ...r, title: `Checked ${r.count} programmes`, detail: null } : r));
}

export default async function Credits({ searchParams }: { searchParams: Promise<{ paid?: string }> }) {
  const auth = await requireUser();
  if (!auth) return null;
  const uid = auth.user.id;
  const { paid } = await searchParams;
  // back from a checkout: confirm it now rather than waiting for the webhook
  if (paid) await confirmReturn(uid, paid).catch(() => null);
  const [bill, history, code, stats, ai, { data: apps }] = await Promise.all([
    billingState(uid),
    creditHistory(uid).catch(() => [] as HistoryItem[]),
    referralCode(uid).catch(() => null),
    referralStats(uid).catch(() => ({ bonus: 0, joined: 0, finished: 0, requests: 0 })),
    aiStatus().catch(() => ({ down: false, since: null })),
    auth.sb.from("applications").select("id, status, programs(name, schools(name))").in("status", ["shortlisted", "preparing", "ready_for_review", "packet_approved"]).order("target_deadline", { ascending: true, nullsFirst: false }).limit(40),
  ]);
  const rows = group(history);
  // the credits this payment brought: added since its checkout opened (the reference ends in when that was)
  const opened = paid ? parseInt(paid.split("_").pop() ?? "", 36) : NaN;
  const got = paid && opened > Date.UTC(2026, 0, 1) ? history.find((h) => h.dir === "in" && Date.parse(h.at) >= opened - 60_000) : undefined;

  const now = new Date().toISOString();

  return (
    <>
      <Purse credits={bill.credits} known={bill.creditsKnown} held={bill.held} expiring={bill.expiring} />
      <div className="px-5 pt-5 md:px-0 md:pt-8">
        {paid ? (
          <div className="mb-8">
            <AfterPaying
              credits={bill.credits}
              payRef={paid}
              received={got ? { amount: got.amount, until: got.expires ?? null } : null}
              ai={ai}
              apps={(apps ?? []).map((a) => ({ id: a.id as string, status: a.status as string, school: (a.programs as unknown as { schools: { name: string } }).schools.name }))}
            />
          </div>
        ) : ai.down ? (
          <div className="mb-8">
            <AiPaused since={ai.since} />
          </div>
        ) : null}
        <div className="grid items-start gap-x-12 gap-y-9 lg:grid-cols-2">
          <div className="space-y-9">
            <Section title={bill.pro ? "Your plan" : "Get more"} id="plan">
              <GetMore model={bill.pricing.model} label={bill.pricing.label} bonus={bill.bonus} pro={bill.pro} until={bill.planUntil} cancelled={bill.cancelled} ready={bachsReady()} back="credits" />
            </Section>
            <Section title="Invite a friend" id="invite">
              <InviteCard url={code ? inviteUrl(code) : null} joined={stats.joined} finished={stats.finished} bonus={stats.bonus} requests={stats.requests} groupAt={GROUP_SIZE - 1} />
            </Section>
            <Section title="What they're for">
              <SoftList>
                {USES.map(([what, n, how]) => (
                  <SoftRow key={what} title={what} detail={how} side={<span className="font-serif text-[26px] leading-none tabular">{n}</span>} />
                ))}
              </SoftList>
            </Section>
          </div>
          <Section title="In and out">
            {rows.length ? (
              <SoftList>
                {rows.map((r, i) => {
                  const status = r.dir === "in" ? (r.expires ? `${r.expires < now ? "Ran out on" : "Until"} ${day(r.expires)}` : "No end date") : r.status === "held" ? "Set aside" : r.status === "returned" ? "Given back" : null;
                  const left = r.dir === "in" && r.left !== undefined && r.left < r.amount && r.left > 0 ? `${r.left} left` : null;
                  return (
                    <SoftRow
                      key={`${r.at}-${i}`}
                      href={r.href}
                      title={r.title}
                      detail={[day(r.at), r.detail, left, status].filter(Boolean).join(". ")}
                      side={
                        <span className={`font-serif text-[22px] leading-none tabular ${r.dir === "in" ? "text-go" : r.status === "returned" ? "text-muted line-through decoration-1" : ""}`}>
                          {r.dir === "in" ? "+" : "−"}
                          {r.amount}
                        </span>
                      }
                    >
                      {r.names && r.names.length > 1 ? (
                        <details className="-mt-1 pb-3.5 text-[15px] text-muted">
                          <summary className="inline-flex min-h-9 cursor-pointer select-none items-center font-semibold hover:text-foreground">Which ones</summary>
                          <ul className="space-y-1">
                            {r.names.map((n, j) => (
                              <li key={j}>{n}</li>
                            ))}
                          </ul>
                        </details>
                      ) : null}
                    </SoftRow>
                  );
                })}
              </SoftList>
            ) : (
              <p className="text-[16px] text-muted">Nothing yet. Every credit in and out appears here.</p>
            )}
          </Section>
        </div>
      </div>
    </>
  );
}
