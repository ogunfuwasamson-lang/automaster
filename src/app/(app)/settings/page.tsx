import { requireUser } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { composioMail, gmailConfigured } from "@/lib/gmail";
import { Notice, PageHeader, Section } from "@/components/ui/page";
import { SoftList, SoftRow } from "@/components/ui/soft";
import { Tag } from "@/components/ui/chip";
import { ThemeSwitch } from "@/components/theme";
import { Dial, FeeEnvelope, MailCard, RunnerCard, DeleteAccount, CalendarCard, WhatsAppCard } from "./controls";
import { CALENDAR_NOTICE, MAIL_NOTICE } from "./notices";
import { OnOffRow, Picture } from "./rows";
import { OpenRow } from "@/components/ui/open-row";
import { whatsappState } from "@/lib/whatsapp-server";
import { isOptedOut } from "@/lib/broadcast";
import type { GrantMode } from "@/lib/policy";
import { billingState, confirmReturn } from "@/lib/billing";
import { calendarAccount, gcalReady } from "@/lib/gcal";
import { MyLessons } from "@/components/learning/lessons-admin";
import { CREDITS } from "@/lib/credit-prices";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };

const value = "text-[15.5px] text-muted";

// everything they can turn, in four short lists. what has more than an on and off opens over the page (./rows)
export default async function Settings({ searchParams }: { searchParams: Promise<{ mail?: string; paid?: string; calendar?: string }> }) {
  const auth = await requireUser();
  if (!auth) return null;
  const uid = auth.user.id;
  const db = admin();
  const { mail, paid, calendar } = await searchParams;
  // back from a checkout started here (older links): confirm it now rather than waiting for the webhook
  if (paid) await confirmReturn(uid, paid).catch(() => null);
  const [bill, { data: grants }, { data: prof }, { data: acct }, { data: tokens }, { data: logins }, wa, cal, quietNews, { data: lessons }] = await Promise.all([
    billingState(uid),
    auth.sb.from("grants").select("capability, mode, undo_seconds"),
    db.from("profiles").select("fee_envelope_cents, digest_enabled, plan, scam_shield").eq("id", uid).single(),
    db.from("mail_accounts").select("email, status, last_error").eq("user_id", uid).maybeSingle(),
    db.from("runner_tokens").select("id, label, created_at, last_used_at").eq("user_id", uid).is("revoked_at", null).order("created_at", { ascending: false }),
    // the inbox the schools' sites write to: the agents can only read codes and reset links if this is the Gmail linked
    db.from("portal_accounts").select("login_email").eq("user_id", uid).limit(200),
    whatsappState(uid).catch(() => ({ status: "off" as const })),
    calendarAccount(uid).catch(() => null),
    isOptedOut(uid),
    db.from("lessons").select("id, agent, text").eq("scope", "user").eq("user_id", uid).eq("status", "active").order("created_at", { ascending: false }).limit(40),
  ]);
  // some sites give a user ID instead, and nobody writes to that
  const portalEmails = [...new Set((logins ?? []).map((l) => (l.login_email as string).toLowerCase()))].filter((e) => e.includes("@"));
  const fee = Math.round((prof?.fee_envelope_cents ?? 0) / 100);
  const shield = !!(prof as { scam_shield?: boolean } | null)?.scam_shield;
  const said = (mail ? MAIL_NOTICE[mail] : null) ?? (calendar ? CALENDAR_NOTICE[calendar] : null);
  const learned = (lessons ?? []) as { id: string; agent: string; text: string }[];
  const works = <Tag tone="go">Works</Tag>;
  const link = <span className="text-[15.5px] font-semibold">Link it</span>;
  const connect = <span className="text-[15.5px] font-semibold">Connect</span>;
  const phone = "phone" in wa ? wa.phone : undefined;

  return (
    <div>
      <PageHeader title="Settings" />
      {said ? (
        <Notice tone={said[1]} className="mb-7">
          {said[0]}
        </Notice>
      ) : null}
      <div className="grid items-start gap-x-12 gap-y-9 lg:grid-cols-2">
        <div className="space-y-9">
          <Section title="Your agents">
            <SoftList>
              <OpenRow id="autonomy" picture={<Picture icon="agents" colour="ink" />} title="What they do alone" detail="You always sign" wide>
                <Dial grants={(grants ?? []) as { capability: string; mode: GrantMode; undo_seconds: number }[]} />
              </OpenRow>
              <OpenRow id="fees" picture={<Picture icon="fees" colour="gold" />} title="Application fees" detail={fee ? `Up to $${fee.toLocaleString("en-US")} in all` : "Your agents never pay them"} thing="card" description="The most your agents may pay without asking you.">
                <FeeEnvelope usd={fee} />
              </OpenRow>
              <OnOffRow icon="shield" colour="red" title="Scam shield" detail="Flags emails that want money" on={shield} url="/api/move" send={{ action: "scam_shield" }} name="on" said={["Scam shield is on", "Scam shield is off"]} />
              <OpenRow id="learned" picture={<Picture icon="learned" colour="purple" />} title="What they've learned" detail="From your edits and your choices. Only used for you" side={learned.length ? <span className={value}>{learned.length}</span> : null} wide>
                <MyLessons lessons={learned} />
              </OpenRow>
            </SoftList>
          </Section>
          <Section title="Reaching you">
            <SoftList>
              <OpenRow id="whatsapp" picture={<Picture icon="chat" colour="green" />} title="WhatsApp" detail="When an application needs you" thing="chat" side={wa.status === "active" ? <span className={`${value} max-sm:hidden`}>{phone ?? "Linked"}</span> : wa.status === "pending" ? <Tag tone="signal">One step left</Tag> : link}>
                <WhatsAppCard initial={wa} />
              </OpenRow>
              <OnOffRow icon="mail" colour="orange" title="Morning note, and Monday's report" detail="By email. Urgent ones come either way" on={prof?.digest_enabled ?? true} send={{ action: "set_digest" }} said={["They're on", "They're off"]} />
              <OnOffRow icon="news" colour="blue" title="News from Ivyward" detail="A few a month at most" on={!quietNews} send={{ action: "set_news" }} said={["News is on", "News is off"]} />
            </SoftList>
          </Section>
        </div>
        <div className="space-y-9">
          <Section title="Connected">
            <SoftList>
              <OpenRow id="gmail" picture={<Picture icon="mail" colour="wine" />} title="Gmail" detail={acct?.email ?? "Send your emails, and find what schools write"} thing="envelope" side={acct ? (acct.status === "active" ? works : <Tag tone="stop">Connect again</Tag>) : connect}>
                <MailCard available={gmailConfigured()} email={acct?.email ?? null} status={acct?.status ?? null} error={acct?.last_error ?? null} via={composioMail() ? "composio" : "google"} signedInAs={auth.user.email ?? null} portalEmails={portalEmails} />
              </OpenRow>
              <OpenRow id="calendar" picture={<Picture icon="calendar" colour="teal" />} title="Google Calendar" detail="Closing dates, webinars, interviews" thing="calendar" side={cal ? works : connect}>
                <CalendarCard available={gcalReady()} connected={!!cal} />
              </OpenRow>
              <OpenRow id="chrome" picture={<Picture icon="chrome" colour="blue" />} title="Your Chrome" detail="For sites that only trust your own computer" thing="laptop" description="Some schools' sites only trust your own computer. Your agents finish those forms in your Chrome." side={tokens?.length ? works : <span className="text-[15.5px] font-semibold">Add it</span>}>
                <RunnerCard tokens={tokens ?? []} />
              </OpenRow>
              <SoftRow picture={<Picture icon="key" colour="gold" />} title="School logins" detail="Accounts on schools' sites" side={logins?.length ? <span className={value}>{logins.length}</span> : null} href="/logins" />
            </SoftList>
          </Section>
          <Section title="Your account">
            <SoftList>
              <SoftRow id="plan" picture={<Picture icon="coins" colour="wine" />} title="Credits" detail={`An application uses ${CREDITS.application}`} side={bill.creditsKnown ? <span className={`${value} tabular`}>{bill.credits}</span> : null} href="/credits" />
              <SoftRow id="invite" picture={<Picture icon="gift" colour="purple" />} title="Invite a friend" detail={`You both get ${CREDITS.invite} credits`} href="/credits#invite" />
              <li className="line flex min-h-[72px] flex-wrap items-center gap-x-3.5 gap-y-2 border-t border-soft-line py-3">
                <Picture icon="moon" colour="navy" />
                <span className="min-w-0 flex-1 text-[16.5px] font-semibold">Light or dark</span>
                <ThemeSwitch />
              </li>
              <SoftRow picture={<Picture icon="help" colour="teal" />} title="Help" href="/support" />
              <li className="border-t border-soft-line">
                <DeleteAccount email={auth.user.email ?? "your account"} />
              </li>
            </SoftList>
            {auth.user.email ? <p className="mt-3.5 px-1 text-[15px] text-muted">Signed in as {auth.user.email}</p> : null}
          </Section>
        </div>
      </div>
    </div>
  );
}
