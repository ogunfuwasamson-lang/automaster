import { planFor } from "@/lib/app-plan";
import { ourSide, portalSentence, portalStages, yourTurn, type RunView } from "@/lib/portal-progress";
import { accountUrls } from "@/lib/portal-platforms";
import { CvButton } from "./cv-button";
import { WhatsLeft } from "./whats-left";
import { essayLock } from "@/lib/signed";
import { DocChecklist } from "./doc-checklist";
import { checklistFor } from "@/lib/doc-data";
import { englishLetterEmail } from "@/lib/doc-checklist";
import { getProfile } from "@/lib/profile-store";
import { instructions } from "@/lib/instructions";
import { previewMode } from "@/lib/supabase/preview";
import { canReadMail } from "@/lib/gmail";
import { calendarAccount, gcalReady } from "@/lib/gcal";
import { ShareAsk, ShareButton } from "@/components/growth/share-school";
import { inviteCode, shareProps } from "@/lib/share-data";
import type { ShareProgram } from "@/lib/share-school";
import { QuestionsCard } from "@/components/questions/questions-card";
import { toAsk } from "@/lib/ask";
import Link from "next/link";
import {
  CalendarCheck,
  CalendarPlus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  LoaderCircle,
  Mail,
} from "lucide-react";
import { StatusPill, daysUntil } from "@/components/ui/status";
import { Empty, Notice, Section } from "@/components/ui/page";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { EssayTabs, type EssayData } from "./essay-editor";
import { AngleCard } from "./angle";
import { AutoRefresh } from "../../shortlist/controls";
import { PrepareButton } from "./prepare-button";
import { Milestones } from "./milestones";
import { admissionState } from "@/lib/admission-state";
import { admin } from "@/lib/supabase/admin";
import { RunnerPanel } from "./runner-panel";
import { appStoreUrl } from "@/lib/app-store";
import { RunHistory } from "./run-history";
import { DeleteApplication } from "./delete-application";
import { PayToSubmit } from "@/components/billing/pay";
import { confirmReturn, paymentNeeded } from "@/lib/billing";
import { loadSheet } from "@/lib/runner";
import { applicantOf, pickDeadline, standing } from "@/lib/deadline";
import { closedNow } from "@/lib/deadline-check";
import { noEssays } from "@/lib/no-essays";
import { basicsToAsk } from "@/lib/form-basics";
import type { PortalDetails } from "@/lib/portal-fields";
import { CREDITS } from "@/lib/credit-prices";
import { ClosedCard } from "./closed-card";
import { cleanSchool } from "@/lib/match-rules";

export const dynamic = "force-dynamic";
export const metadata = { title: "Application" };

const JOURNEY = ["Plan", "Essays", "Sign", "Submit", "Decision"];
const JOURNEY_STEP: Record<string, number> = {
  shortlisted: 0,
  preparing: 1,
  ready_for_review: 1,
  packet_approved: 3,
  submitted: 4,
  under_review: 4,
  interview: 4,
  waitlisted: 4,
  admitted: 5,
  rejected: 5,
};

interface Version {
  id: string;
  version: number;
  content: string;
  author: string;
  critique: Record<string, unknown> | null;
  user_approved_at: string | null;
  created_at: string;
}
interface Art {
  id: string;
  kind: string;
  title: string;
  prompt: string | null;
  word_limit: number | null;
  current_version: number;
  artifact_versions: Version[];
}

export default async function ApplicationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ pay?: string; paid?: string; calendar?: string }>;
}) {
  const auth = await requireUser();
  if (!auth) return null;
  const { id } = await params;
  const sp = await searchParams;
  // back from paying for this submission: confirm with Bachs now (the agents restart on it)
  if (sp.paid) await confirmReturn(auth.user.id, sp.paid).catch(() => null);
  const [
    { data: app },
    { data: jobs },
    { data: threads },
    { count: logins, data: loginRows },
    { data: asked },
    { data: cords },
    { data: me0 },
  ] = await Promise.all([
    auth.sb
      .from("applications")
      .select(
        "id, status, target_deadline, angle, portal_url, attested_at, runner_status, runner_note, runner_updated_at, runner_live_url, runner_state, runner_mode, fee_waiver_status, programs(id, name, degree, url, app_fee_usd, duration_months, tuition_usd, test_policy, ielts_min, toefl_min, fee_waiver, deadlines, verified_at, schools(name, city, state, country)), artifacts(id, kind, title, prompt, word_limit, current_version, artifact_versions(id, version, content, author, critique, user_approved_at, created_at))",
      )
      .eq("id", id)
      .maybeSingle(),
    auth.sb
      .from("jobs")
      .select("agent, status, payload")
      .in("agent", ["strategist", "writer", "redteam", "closer"])
      .in("status", ["queued", "running"]),
    auth.sb
      .from("threads")
      .select(
        "id, subject, messages(id, direction, subject, status, created_at, sent_at)",
      )
      .eq("application_id", id)
      .order("created_at"),
    admin()
      .from("portal_accounts")
      .select("login_email", { count: "exact" })
      .eq("user_id", auth.user.id)
      .eq("application_id", id)
      .limit(1),
    // portal questions this application is waiting on (missing table before its migration: none)
    admin()
      .from("portal_questions")
      .select("id, question, options, field_type")
      .eq("user_id", auth.user.id)
      .eq("application_id", id)
      .eq("status", "open")
      .order("created_at"),
    // "pause everything" from the dashboard: said on every application, not only in the header
    auth.sb.from("ripcords").select("id").eq("active", true).eq("scope_kind", "all").limit(1),
    // operators also see the agents' own notes, the run history and a retry
    auth.sb.from("profiles").select("is_admin, portal_details").eq("id", auth.user.id).maybeSingle(),
  ]);
  if (!app) notFound();
  const pausedAll = !!cords?.length;
  // the documents this school needs, and the english-letter email from their own degree details
  const [docs, me] = await Promise.all([checklistFor(auth.user.id, id).catch(() => null), getProfile(auth.user.id).catch(() => null)]);
  const lastDegree = [...(me?.education ?? [])].sort((a, b) => (b.end ?? "9999").localeCompare(a.end ?? "9999"))[0] ?? null;
  const letter = englishLetterEmail({
    name: me?.identity.full_name ?? null,
    degree: lastDegree?.degree ?? null,
    field: lastDegree?.field ?? null,
    institution: lastDegree?.institution ?? null,
    year: lastDegree?.end?.slice(0, 4) ?? null,
  });
  // only the applicant's own application reaches here (checked above), so their instructions are read with the service key
  const told = previewMode() ? [] : await instructions(id).catch(() => []);
  const hasCv = previewMode() ? false : !!(await admin().storage.from("documents").list(`${auth.user.id}/generated`, { search: `${id}-cv.json` }).then((r) => r.data?.length).catch(() => 0));
  const sheet =
    app.status === "packet_approved"
      ? await loadSheet(auth.user.id, id).catch(() => null)
      : null;
  const pay =
    app.status === "packet_approved"
      ? await paymentNeeded(auth.user.id, id).catch(() => null)
      : null;
  const admission = app.status === "admitted" ? await admissionState(auth.user.id, id).catch(() => null) : null;
  // portals email codes and reset links: without gmail, every new portal account waits for the applicant
  const mailOk =
    app.status === "packet_approved"
      ? await canReadMail(auth.user.id).catch(() => true)
      : true;
  const p = app.programs as unknown as {
    id: string;
    name: string;
    degree: string;
    url: string | null;
    app_fee_usd: number | null;
    schools: { name: string; city: string | null; state: string | null; country: string | null };
  } & Omit<ShareProgram, "school">;
  // sharing this programme with a friend (never the applicant's own details), with their invite code in the link
  const share = !["researching", "dropped", "withdrawn"].includes(app.status) ? shareProps({ ...p, school: p.schools }, await inviteCode(auth.user.id)) : null;
  const sent = ["submitted", "under_review", "interview", "admitted", "waitlisted", "accepted"].includes(app.status);
  const arts = (app.artifacts ?? []) as unknown as Art[];
  const brief = arts.find((a) => a.kind === "strategy");
  const briefText = brief?.artifact_versions.find(
    (v) => v.version === brief.current_version,
  )?.content;
  const NOT_ESSAYS = new Set(["strategy", "fee_plan", "funding_plan"]);
  const essays = arts
    .filter((a) => !NOT_ESSAYS.has(a.kind))
    .sort((a, b) => a.title.localeCompare(b.title));
  const busy = (jobs ?? []).filter((j) => {
    const pl = (j.payload ?? {}) as {
      applicationId?: string;
      artifactId?: string;
      versionId?: string;
    };
    return (
      pl.applicationId === id ||
      essays.some(
        (e) =>
          e.id === pl.artifactId ||
          e.artifact_versions.some((v) => v.id === pl.versionId),
      )
    );
  });

  const planText = (kind: string) => {
    const a = arts.find((x) => x.kind === kind);
    return (
      a?.artifact_versions.find((v) => v.version === a.current_version)
        ?.content ?? null
    );
  };
  const feePlan = planText("fee_plan");
  const fundingPlan = planText("funding_plan");
  // emails live in Messages; here, only how this school's conversation stands
  type Mini = {
    id: string;
    direction: "in" | "out";
    subject: string | null;
    status: string;
    created_at: string;
    sent_at: string | null;
  };
  const convos = (
    (threads ?? []) as unknown as {
      id: string;
      subject: string | null;
      messages: Mini[];
    }[]
  )
    .map((t) => ({
      ...t,
      messages: t.messages
        .filter((m) => m.status !== "cancelled")
        .sort((a, b) =>
          (a.sent_at ?? a.created_at).localeCompare(b.sent_at ?? b.created_at),
        ),
    }))
    .filter((t) => t.messages.length)
    .sort((a, b) =>
      (
        b.messages.at(-1)!.sent_at ?? b.messages.at(-1)!.created_at
      ).localeCompare(
        a.messages.at(-1)!.sent_at ?? a.messages.at(-1)!.created_at,
      ),
    );
  const allMsgs = convos.flatMap((t) => t.messages);
  const mailStats = {
    sent: allMsgs.filter((m) => m.direction === "out" && m.status === "sent")
      .length,
    replies: allMsgs.filter((m) => m.direction === "in").length,
    drafts: allMsgs.filter(
      (m) =>
        m.direction === "out" &&
        ["draft", "pending_approval", "failed"].includes(m.status),
    ).length,
    sending: allMsgs.filter((m) => m.status === "scheduled").length,
  };

  const essayData: EssayData[] = essays.map((e) => {
    const cur =
      e.artifact_versions.find((v) => v.version === e.current_version) ?? null;
    return {
      id: e.id,
      title: e.title,
      kind: e.kind,
      prompt: e.prompt,
      wordLimit: e.word_limit,
      version: e.current_version,
      content: cur?.content ?? "",
      author: cur?.author ?? "",
      critique: (cur?.critique ?? null) as EssayData["critique"],
      approved: !!cur?.user_approved_at,
      versions: e.artifact_versions.length,
      working: busy.some((j) => {
        const pl = (j.payload ?? {}) as {
          artifactId?: string;
          versionId?: string;
        };
        return (
          pl.artifactId === e.id ||
          e.artifact_versions.some((v) => v.id === pl.versionId)
        );
      }),
    };
  });

  const step = JOURNEY_STEP[app.status] ?? 0;
  const portal = (me0 as { portal_details?: unknown } | null)?.portal_details ?? null;
  const isAdmin = !!(me0 as { is_admin?: boolean } | null)?.is_admin;
  // where the agents stand on the portal: one line of milestones and one sentence (lib/portal-progress)
  const rs = ((app as { runner_state?: RunView & { reason?: string | null; paused?: boolean; last_url?: string; debug?: { errors?: string[]; complaints?: string[] } } }).runner_state ?? {}) as RunView & { reason?: string | null; paused?: boolean; last_url?: string; debug?: { errors?: string[]; complaints?: string[] } };
  const runPaused = app.runner_status === "idle" && !!rs.paused;
  const school = p.degree === "Scholarship" ? p.name : cleanSchool(p.schools.name);
  const portalView = { status: app.status, runnerStatus: app.runner_status, reason: rs.reason ?? null, note: app.runner_note, paused: runPaused, pausedAll, school, fee: p.app_fee_usd, st: rs };
  const portalLine = portalSentence(portalView);
  const ours = ourSide(portalView);
  const signupUrl = (() => {
    const from = rs.last_url ?? app.portal_url ?? p.url;
    return (from && accountUrls(from)?.create) || app.portal_url || from || null;
  })();
  const days = daysUntil(app.target_deadline);
  // the deadline on google calendar: shown while the date is still to come and the application is on the list
  const calendarOn = gcalReady() && days !== null && days >= 0 && ["shortlisted", "preparing", "ready_for_review", "packet_approved"].includes(app.status) ? !!(await calendarAccount(auth.user.id).catch(() => null)) : null;
  const strategizing = busy.some((j) => j.agent === "strategist");
  // something other than paying is theirs to do on the school's form: it goes first, on its own
  const otherStep = yourTurn(portalView) && !["credits", "unpaid"].includes(rs.reason ?? "");
  // which round this is for, and whether it's still open (lib/deadline)
  const today = new Date().toISOString().slice(0, 10);
  const due = p.degree === "Scholarship" ? null : pickDeadline(p.deadlines, today, applicantOf(me), p.schools);
  const closed = ["shortlisted", "preparing", "ready_for_review"].includes(app.status) && !previewMode() ? await closedNow(id).catch(() => null) : null;
  const details = (portal as PortalDetails | null) ?? {};
  const ask = ["preparing", "ready_for_review"].includes(app.status) ? basicsToAsk(details) : [];
  const names = (me?.identity.full_name ?? "").trim().split(/\s+/).filter(Boolean);
  const basics = ask.length
    ? { ask, start: { legal_first_name: names[0] ?? "", legal_last_name: names.length > 1 ? names[names.length - 1] : "", country: me?.identity.country_of_residence ?? "" } }
    : null;

  const toRead = app.status === "ready_for_review" && essayData.length > 0;
  // nothing to write for this school, and whether its own pages said so (lib/no-essays)
  const none = ["preparing", "ready_for_review"].includes(app.status) && !previewMode() ? await noEssays(id).catch(() => null) : null;
  const docsBlock = docs && (
        <DocChecklist
          userId={auth.user.id}
          school={p.degree === "Scholarship" ? p.name : cleanSchool(p.schools.name)}
          deadline={app.target_deadline}
          rows={docs.rows}
          done={docs.done}
          total={docs.total}
          letter={letter}
        />
      );
  const essaysBlock = (essayData.length > 0 || !busy.length) && (
        <Section
          id="essays"
          title="Essays and answers"
          description={
            essayData.length ? (
              <>
                Drafts are a starting point: make them your own words, then
                approve. Approving means &ldquo;this is mine and every fact in
                it is true.&rdquo;
              </>
            ) : undefined
          }
        >
          {essayData.length ? (
            <EssayTabs essays={essayData} lock={essayLock(app.status)} applicationId={app.id} />
          ) : (
            <Empty
              title="No essays yet"
              body="Prepare this application and the strategist finds out what it asks for: essays, short answers, documents."
              action={
                <PrepareButton id={id} replan={false} busy={strategizing} />
              }
            />
          )}
        </Section>
      );

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      {busy.length > 0 && <AutoRefresh every={15000} />}
      <header className="space-y-3">
        <Link
          href="/applications"
          className="inline-flex items-center gap-1 text-sm text-muted hover:text-foreground"
        >
          <ChevronLeft className="size-4" aria-hidden />
          Applications
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            {p.degree === "Scholarship" && (
              <p className="label-mono mb-2 !text-brand">
                Scholarship application
              </p>
            )}
            <h1 className="text-[26px] font-bold leading-tight tracking-[-0.04em] sm:text-[30px]">
              {p.degree === "Scholarship" ? p.name : cleanSchool(p.schools.name)}
            </h1>
            <p className="mt-2 text-[15px] text-muted">
              {p.degree === "Scholarship" ? (
                <>Awarded by {p.schools.name}</>
              ) : (
                <>
                  {p.name}
                  {p.degree &&
                  !p.name.toLowerCase().includes(p.degree.toLowerCase())
                    ? `, ${p.degree}`
                    : ""}
                  {p.schools.country ? ` in ${p.schools.country}` : ""}
                </>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill status={app.status} runner={runPaused ? "paused" : ours ? "ours" : rs.resting && app.runner_status === "ready" ? "resting" : app.runner_status} />
            {["shortlisted", "preparing", "ready_for_review"].includes(
              app.status,
            ) && (
              <PrepareButton
                id={id}
                replan={!!brief}
                busy={strategizing}
                size="sm"
              />
            )}
            {p.degree !== "Scholarship" && !["researching", "withdrawn", "rejected"].includes(app.status) && <CvButton id={id} has={hasCv} />}
            {share && <ShareButton s={share} pill />}
            {app.attested_at && (
              <a
                href={`/api/applications/${id}/record`}
                className="tap rounded-full border border-line px-3 text-[13px] font-medium hover:bg-neutral-50 dark:hover:bg-neutral-900"
                download
              >
                Record (PDF)
              </a>
            )}
            <DeleteApplication
              id={id}
              school={p.degree === "Scholarship" ? p.name : cleanSchool(p.schools.name)}
              status={app.status}
            />
          </div>
        </div>
        <dl className="flex flex-wrap gap-x-8 gap-y-2 border-y border-line py-3 text-sm">
          <div>
            <dt className="text-xs text-muted">Deadline</dt>
            <dd
              className={`font-medium tabular ${days !== null && days >= 0 && days <= 7 && step < 3 ? "text-stop" : ""}`}
            >
              {app.target_deadline
                ? new Date(
                    app.target_deadline + "T00:00:00Z",
                  ).toLocaleDateString(undefined, {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                    timeZone: "UTC",
                  })
                : due?.state === "not_out"
                  ? "Not out yet"
                  : due?.state === "rolling"
                    ? "No fixed date"
                    : "Not found yet"}
              {days !== null && days >= 0 ? (
                <span className="font-normal text-muted">
                  {" "}
                  (
                  {days === 0
                    ? "today"
                    : `${days} day${days === 1 ? "" : "s"} left`}
                  )
                </span>
              ) : null}
              {due?.state === "not_out" && !app.target_deadline ? (
                <span className="font-normal text-muted"> (this year&apos;s was {shortDay(due.like.date)})</span>
              ) : due?.state === "rolling" && !app.target_deadline ? (
                <span className="font-normal text-muted"> (until places run out, so apply early)</span>
              ) : days !== null && days < 0 && !sent ? (
                <span className="font-normal text-stop"> (passed)</span>
              ) : due?.state === "closed" && due.later?.date === app.target_deadline ? (
                <span className="font-normal text-muted"> for {due.later?.start ?? "the next start"}</span>
              ) : !sent && p.degree !== "Scholarship" && standing(p.deadlines, app.target_deadline)?.sure === false ? (
                <span className="font-normal text-muted">{standing(p.deadlines, app.target_deadline)?.some ? " other dates apply to some applicants, so check which is yours" : " not confirmed on the school's own page, so check it"}</span>
              ) : null}
              {calendarOn === true || sp.calendar === "connected" ? (
                <span className="ml-2 inline-flex items-center gap-1 text-[13px] font-normal text-muted">
                  <CalendarCheck className="size-3.5 text-go" aria-hidden /> on your calendar
                </span>
              ) : calendarOn === false ? (
                <a href={`/api/calendar/connect?then=${encodeURIComponent(`/applications/${id}`)}`} className="ml-2 inline-flex items-center gap-1 text-[13px] font-medium text-brand underline-offset-4 hover:underline">
                  <CalendarPlus className="size-3.5" aria-hidden /> Remind me
                </a>
              ) : null}
            </dd>
          </div>
          {p.app_fee_usd != null && (
            <div>
              <dt className="text-xs text-muted">Application fee</dt>
              <dd className="font-medium tabular">
                {p.app_fee_usd ? `$${p.app_fee_usd}` : "None"}
                {p.app_fee_usd && app.fee_waiver_status ? (
                  <span
                    className={`ml-2 text-[13px] font-normal ${app.fee_waiver_status === "granted" ? "text-go" : "text-muted"}`}
                  >
                    {app.fee_waiver_status === "granted"
                      ? "waived"
                      : app.fee_waiver_status === "denied"
                        ? "waiver refused"
                        : "waiver asked for"}
                  </span>
                ) : null}
              </dd>
            </div>
          )}
          {p.url && (
            <div>
              <dt className="text-xs text-muted">Programme</dt>
              <dd>
                <a
                  href={p.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium underline-offset-4 hover:underline"
                >
                  Programme page <ExternalLink className="size-3.5" aria-hidden />
                </a>
              </dd>
            </div>
          )}
        </dl>
        <ol
          className="grid grid-cols-5 gap-1.5"
          aria-label="Application progress"
        >
          {JOURNEY.map((label, i) => (
            <li key={label} aria-current={i === step ? "step" : undefined}>
              <span
                className={`block h-1.5 rounded-full ${i < step ? "bg-bar-gradient" : i === step ? "bg-accent/35 animate-pulse" : "bg-neutral-200 dark:bg-neutral-800"}`}
              />
              <span
                className={`mt-1.5 block text-xs ${i === step ? "font-semibold text-foreground" : i < step ? "text-foreground" : "text-muted"}`}
              >
                {label}
              </span>
            </li>
          ))}
        </ol>
      </header>

      {closed && <ClosedCard id={id} line={closed.line} later={closed.later} today={today} />}

      {busy.length > 0 && (
        <Notice tone="plain">
          <span className="flex items-start gap-2">
            <LoaderCircle
              className="mt-0.5 size-4 shrink-0 animate-spin"
              aria-hidden
            />
            <span>
              {strategizing
                ? "The strategist is reading the programme's application pages and planning your angle."
                : `The writer and reviewer are working on ${new Set(busy.map((j) => j.agent)).size > 1 ? "drafts" : "a draft"}. Each draft goes through up to 3 rounds before it reaches you.`}{" "}
              This page updates on its own.
            </span>
          </span>
        </Notice>
      )}

      {/* signed: the one thing in the way comes first. a payment waits while something else is theirs to do */}
      {pay && pay.kind !== "request" && !otherStep && (
        <div id="pay" className="scroll-mt-24">
        <PayToSubmit
          applicationId={id}
          kind={pay.kind}
          label={pay.label}
          school={p.degree === "Scholarship" ? p.name : cleanSchool(p.schools.name)}
          highlight={!!sp.pay}
          note={pay.note.replace(/^ready to submit: /, "")}
        />
        </div>
      )}

      {["packet_approved", "submitted"].includes(app.status) && (
        <div id="portal" className="scroll-mt-24">
          <RunnerPanel
            appUrl={rs.phoneRefused ? null : appStoreUrl()}
            told={told}
            id={id}
            status={app.status}
            runnerStatus={app.runner_status}
            note={app.runner_note}
            portalUrl={app.portal_url ?? p.url}
            fee={p.app_fee_usd}
            attested={!!app.attested_at}
            liveUrl={app.runner_live_url}
            hasLogin={!!logins}
            loginEmail={((loginRows ?? [])[0] as { login_email?: string } | undefined)?.login_email ?? null}
            missing={sheet?.missing ?? []}
            reason={
              (
                (app as { runner_state?: { reason?: string } }).runner_state ??
                {}
              ).reason ?? null
            }
            mode={(app as { runner_mode?: string }).runner_mode ?? "cloud"}
            pausedAll={pausedAll}
            afterResume={pausedAll && yourTurn(portalView) ? portalSentence({ ...portalView, pausedAll: false }) : null}
            paused={
              app.runner_status === "idle" &&
              !!(
                (app as { runner_state?: { paused?: boolean } }).runner_state ??
                {}
              ).paused
            }
            school={school}
            stages={portalStages(portalView)}
            sentence={portalLine}
            ours={ours}
            resting={!!rs.resting && app.runner_status === "ready"}
            isAdmin={isAdmin}
            signupUrl={signupUrl}
            questions={(asked ?? []).map((q) => q.question as string)}
            mailConnected={mailOk}
            pageSaid={(() => {
              const d = (
                (
                  app as {
                    runner_state?: {
                      debug?: { errors?: string[]; complaints?: string[] };
                    };
                  }
                ).runner_state ?? {}
              ).debug;
              return [
                ...new Set(
                  [...(d?.errors ?? []), ...(d?.complaints ?? [])]
                    .map((x) => x.trim())
                    .filter((x) => x.length > 8),
                ),
              ];
            })()}
          />
        </div>
      )}

      {pay && otherStep && <p className="px-1 text-[13px] text-muted">When that&apos;s done, submitting uses {CREDITS.application} credits. You can add them any time in <Link href="/credits" className="underline underline-offset-4">Credits</Link>.</p>}

      {(asked ?? []).length > 0 && (
        <div id="questions" className="scroll-mt-24">
        <QuestionsCard
          title={`${cleanSchool(p.schools.name)} is asking`}
          questions={(asked ?? []).map((q) =>
            toAsk({
              id: q.id as string,
              question: q.question as string,
              options: (q.options as string[]) ?? [],
              field_type: q.field_type as string | null,
              school: p.schools.name,
              application_id: id,
            }),
          )}
        />
        </div>
      )}

      <WhatsLeft
        steps={planFor({
          status: app.status,
          essaysTotal: essayData.filter((e) => e.kind !== "video_or_interview")
            .length,
          essaysApproved: essayData.filter(
            (e) => e.kind !== "video_or_interview" && e.approved,
          ).length,
          essaysWorking: essayData.some((e) => e.working) || busy.length > 0,
          attested: !!app.attested_at,
          runnerStatus: ours ? "running" : app.runner_status,
          runnerNote: portalLine,
          openQuestions: asked?.length ?? 0,
          fee: p.app_fee_usd,
          waiver: app.fee_waiver_status,
          deadline: app.target_deadline,
        })}
      />

      {/* written and waiting to be read: the essays, then the signature, then the papers. otherwise the papers first */}
      {toRead && essaysBlock}

      <Milestones
        id={id}
        userId={auth.user.id}
        admission={admission}
        closed={!!closed}
        basics={basics}
        noEssays={none}
        page={p.url}
        status={app.status}
        essaysTotal={
          essayData.filter((e) => e.kind !== "video_or_interview").length
        }
        essaysApproved={
          essayData.filter((e) => e.kind !== "video_or_interview" && e.approved)
            .length
        }
      />

      {docsBlock}

      {isAdmin && ["packet_approved", "submitted"].includes(app.status) && (
        <RunHistory
          userId={auth.user.id}
          applicationId={id}
          checkin={
            (
              (
                app as {
                  runner_state?: {
                    checkin?: {
                      summary?: string;
                      missing?: string[];
                      references?: string;
                      at?: number;
                      signedOut?: boolean;
                    };
                  };
                }
              ).runner_state ?? {}
            ).checkin ?? null
          }
        />
      )}

      {briefText && (
        <AngleCard
          angle={(app as { angle?: string | null }).angle ?? null}
          brief={briefText}
          school={p.schools.name}
        />
      )}

      {!toRead && essaysBlock}

      {convos.length > 0 && (
        <Link
          href={`/messages?t=${convos[0].id}`}
          className="group flex flex-wrap items-center gap-4 rounded-3xl border border-line bg-surface p-5 shadow-card transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-lift"
        >
          <span className="bg-hero-gradient grid size-11 shrink-0 place-items-center rounded-2xl text-white">
            <Mail className="size-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1 basis-[calc(100%-4rem)] sm:basis-0">
            <span className="block font-bold">
              Emails with {p.schools.name.split(",")[0]}
            </span>
            <span className="block truncate text-[13px] text-muted">
              Latest:{" "}
              {convos[0].subject ??
                convos[0].messages.at(-1)!.subject ??
                "(no subject)"}
            </span>
          </span>
          <span className="flex flex-wrap gap-1.5 text-[11.5px] font-bold">
            {mailStats.sent > 0 && (
              <span className="rounded-lg bg-accent/10 px-2 py-1 text-accent">
                {mailStats.sent} sent
              </span>
            )}
            {mailStats.replies > 0 && (
              <span className="rounded-lg bg-go/10 px-2 py-1 text-go">
                {mailStats.replies}{" "}
                {mailStats.replies === 1 ? "reply" : "replies"}
              </span>
            )}
            {mailStats.drafts > 0 && (
              <span className="rounded-lg bg-neutral-100 px-2 py-1 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
                {mailStats.drafts} to review
              </span>
            )}
            {mailStats.sending > 0 && (
              <span className="rounded-lg bg-neutral-100 px-2 py-1 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
                {mailStats.sending} sending
              </span>
            )}
          </span>
          <span className="inline-flex items-center gap-1 text-[13px] font-bold text-accent">
            Open in Messages{" "}
            <ChevronRight
              className="size-4 transition-transform group-hover:translate-x-0.5"
              aria-hidden
            />
          </span>
        </Link>
      )}

      {(feePlan || fundingPlan) && (
        <Section
          title="Fees and funding"
          description="Plans from the funding agent. Any emails it drafts wait for you in Messages."
        >
          {(
            [
              ["Funding plan after admission", fundingPlan],
              ["Application fee", feePlan],
            ] as [string, string | null][]
          ).map(([title, text]) =>
            text ? (
              <details
                key={title}
                className="group rounded-3xl border border-line bg-surface shadow-card"
                open={title.startsWith("Funding")}
              >
                <summary className="flex cursor-pointer select-none items-center justify-between px-5 py-4 font-medium">
                  {title}
                  <ChevronDown
                    className="size-4 text-muted transition-transform group-open:rotate-180"
                    aria-hidden
                  />
                </summary>
                <div className="whitespace-pre-wrap border-t border-line px-5 py-4 text-sm leading-relaxed">
                  {text}
                </div>
              </details>
            ) : null,
          )}
        </Section>
      )}

      {share && sent && (
        <ShareAsk
          s={share}
          storageKey={`iv_share_ask_app_${id}`}
          title={`Your ${share.school} application is in. Know someone who'd want to apply too?`}
          body="Send them the deadline, fees and requirements, with a link to apply. If they join through it and finish setup, you both get one application free."
        />
      )}
    </div>
  );
}

const shortDay = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
