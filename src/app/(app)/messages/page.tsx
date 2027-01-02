import { confirmReturn } from "@/lib/billing";
import { requireUser } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { gmailConfigured } from "@/lib/gmail";
import { PageHeader, Empty } from "@/components/ui/page";
import { ButtonLink } from "@/components/ui/button";
import { MessagesApp, type InboxMsg, type InboxThread, type SchoolDetail } from "./inbox";
import { schoolBook } from "@/lib/app/shared";
import { describe } from "@/lib/activity";
import { PasteEmail } from "./paste-email";

export const dynamic = "force-dynamic";
export const metadata = { title: "Messages" };

const BASE = "id, direction, subject, body, status, to_email, purpose, send_after, sent_at, created_at, last_error";
const RICH = `${BASE}, summary, from_email, from_name, action_needed, due_date, read_at`;
const THREAD = (cols: string) => `id, subject, created_at, application_id, contacts(email), applications(programs(schools(id, name, city, country))), messages(${cols})`;

type Row = {
  id: string;
  subject: string | null;
  application_id: string | null;
  contacts: { email: string } | null;
  applications: { programs: { schools: { id: string; name: string; city?: string | null; country?: string | null } } } | null;
  messages: Partial<InboxMsg>[];
};

export default async function Messages({ searchParams }: { searchParams: Promise<{ t?: string; m?: string; paid?: string }> }) {
  const auth = await requireUser();
  if (!auth) return null;
  const { t: thread, m, paid } = await searchParams;
  // a link to one message (a draft ready to send, a request to pay for): open its conversation
  let t = thread;
  if (!t && m && /^[0-9a-f-]{36}$/i.test(m)) t = ((await auth.sb.from("messages").select("thread_id").eq("id", m).maybeSingle()).data?.thread_id as string | undefined) ?? undefined;
  // back from paying for a funding request: confirm it now, which also sends it
  if (paid) await confirmReturn(auth.user.id, paid).catch(() => null);
  // the inbox migration adds sender, summary and read state; until it runs, read without them
  const rich = await auth.sb.from("threads").select(THREAD(RICH)).order("created_at", { ascending: false }).limit(300);
  const res = rich.error ? await auth.sb.from("threads").select(THREAD(BASE)).order("created_at", { ascending: false }).limit(300) : rich;
  const [{ data: acct }, book] = await Promise.all([admin().from("mail_accounts").select("email, status").eq("user_id", auth.user.id).maybeSingle(), schoolBook(auth.sb)]);
  const canSend = gmailConfigured() && acct?.status === "active";

  const perThread = ((res.data ?? []) as unknown as Row[])
    .map((th) => {
      const own = th.applications?.programs?.schools;
      const school = own ? book.of(own) : book.at(th.contacts?.email ?? (th.messages ?? []).find((x) => x.from_email)?.from_email);
      return {
      id: th.id,
      subject: th.subject,
      applicationId: th.application_id,
      // a conversation with no school behind it (an email to a sponsor) is named after the person it's to
      look: school?.look ?? null,
      school: school?.name ?? th.contacts?.email?.split("@")[1] ?? (th.messages ?? []).find((x) => x.to_email)?.to_email ?? "School",
      personal: !th.application_id && !th.contacts,
      contactEmail: th.contacts?.email ?? null,
      threadIds: [th.id],
      replyThreadId: th.id,
      messages: (th.messages ?? [])
        .filter((m) => m.status !== "cancelled")
        .map(
          (m): InboxMsg => ({
            id: m.id!,
            threadId: th.id,
            direction: m.direction!,
            subject: m.subject ?? null,
            body: m.body ?? "",
            summary: m.summary ?? null,
            status: m.status!,
            to_email: m.to_email ?? null,
            from_email: m.from_email ?? null,
            from_name: m.from_name ?? null,
            purpose: m.purpose ?? null,
            action_needed: m.action_needed ?? null,
            due_date: m.due_date ?? null,
            read_at: rich.error ? undefined : (m.read_at ?? null),
            send_after: m.send_after ?? null,
            sent_at: m.sent_at ?? null,
            created_at: m.created_at!,
            last_error: m.last_error ?? null,
          }),
        )
        .sort((a, b) => (a.sent_at ?? a.created_at).localeCompare(b.sent_at ?? b.created_at)),
      };
    })
    .filter((th) => th.messages.length);

  // one conversation per school: every thread with the same application (or the same school) reads as one,
  // newest topic on top for replies
  const bySchool = new Map<string, InboxThread>();
  for (const th of perThread) {
    const key = th.applicationId ?? (th.personal ? `thread:${th.id}` : th.school.toLowerCase());
    const cur = bySchool.get(key);
    if (!cur) {
      bySchool.set(key, { ...th });
      continue;
    }
    cur.threadIds.push(...th.threadIds);
    cur.messages = [...cur.messages, ...th.messages].sort((a, b) => (a.sent_at ?? a.created_at).localeCompare(b.sent_at ?? b.created_at));
    cur.contactEmail = cur.contactEmail ?? th.contactEmail;
  }
  const threads: InboxThread[] = [...bySchool.values()].map((g) => {
    const lastMsg = g.messages[g.messages.length - 1];
    return { ...g, id: g.threadIds[0], replyThreadId: lastMsg.threadId, subject: lastMsg.subject ?? g.subject };
  });
  const { data: appRows } = await auth.sb.from("applications").select("id, programs(schools(name))").not("status", "in", "(dropped,withdrawn)").limit(60);
  const schoolList = [...new Map((appRows ?? []).map((a) => [a.id, { id: a.id as string, name: (a.programs as unknown as { schools: { name: string } }).schools.name }])).values()].sort((a, b) => a.name.localeCompare(b.name));
  const openId = t ? threads.find((x) => x.threadIds.includes(t))?.id ?? null : null;

  // what the agents did about each school's emails
  const appIds = [...new Set(threads.map((x) => x.applicationId).filter((x): x is string => !!x))];
  const details: Record<string, SchoolDetail> = {};
  if (appIds.length) {
    const [{ data: apps }, ups, { data: evs }] = await Promise.all([
      auth.sb.from("applications").select("id, programs(name)").in("id", appIds),
      auth.sb.from("followups").select("application_id, title, kind, status, event_start").in("application_id", appIds).order("created_at", { ascending: false }).limit(60),
      auth.sb.from("events").select("application_id, actor, action, created_at, context").in("application_id", appIds).not("action", "like", "guard.%").order("created_at", { ascending: false }).limit(300),
    ]);
    for (const a of apps ?? []) {
      details[a.id] = {
        program: (a.programs as unknown as { name: string }).name,
        followups: ((ups.error ? [] : ups.data) ?? []).filter((f) => f.application_id === a.id).slice(0, 5).map((f) => ({ title: f.title, kind: f.kind, status: f.status, at: f.event_start })),
        timeline: (evs ?? [])
          .filter((e) => e.application_id === a.id)
          .map((e) => ({ at: e.created_at as string, text: describe(e) }))
          .filter((e): e is { at: string; text: string } => !!e.text)
          .slice(0, 8),
      };
    }
  }

  const header = (
    <PageHeader
      title="Messages"
      actions={
        <>
          {!canSend && (
            <ButtonLink href="/settings" variant={threads.length ? "primary" : "secondary"}>
              Connect Gmail
            </ButtonLink>
          )}
          <PasteEmail schools={schoolList} />
        </>
      }
    />
  );
  if (!threads.length)
    return (
      <>
        {header}
        <Empty thing="envelope" title="No emails yet" body="When your agents write to a school for you, or a school replies, the whole conversation is here." />
      </>
    );
  return <MessagesApp header={header} threads={threads} initialId={openId} canSend={canSend} email={acct?.email ?? null} details={details} />;
}
