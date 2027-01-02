import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { CalendarCheck, CalendarPlus, ExternalLink, FileCheck2, Stamp } from "lucide-react";
import { aheadId } from "@/lib/ahead";
import { planFor } from "@/lib/app-plan";
import { ourSide, portalSentence, portalStages, yourTurn, type RunView } from "@/lib/portal-progress";
import { accountUrls } from "@/lib/portal-platforms";
import { actionFor, factsIn, headlineFor, lineFor, quotedIn } from "@/lib/app/applications";
import { schoolBook } from "@/lib/app/shared";
import { formWords } from "@/lib/form-words";
import { longDay, stepsOf } from "@/lib/home-screen";
import { ART } from "@/lib/look-art";
import { essayLock } from "@/lib/signed";
import { checklistFor } from "@/lib/doc-data";
import { englishLetterEmail } from "@/lib/doc-checklist";
import { getProfile } from "@/lib/profile-store";
import { levelOf } from "@/lib/profile";
import { instructions } from "@/lib/instructions";
import { previewMode } from "@/lib/supabase/preview";
import { canReadMail } from "@/lib/gmail";
import { calendarAccount, gcalReady } from "@/lib/gcal";
import { inviteCode, shareProps } from "@/lib/share-data";
import type { ShareProgram } from "@/lib/share-school";
import { toAsk } from "@/lib/ask";
import { requireUser } from "@/lib/supabase/server";
import { admissionState } from "@/lib/admission-state";
import { admin } from "@/lib/supabase/admin";
import { appStoreUrl } from "@/lib/app-store";
import { confirmReturn, paymentNeeded } from "@/lib/billing";
import { loadSheet } from "@/lib/runner";
import { applicantOf, pickDeadline, standing } from "@/lib/deadline";
import { closedNow } from "@/lib/deadline-check";
import { windowLine } from "@/lib/decision-watch";
import { noEssays } from "@/lib/no-essays";
import { ESSAY, essayIn, theirTurn, waitsForThem } from "@/lib/essay-questions";
import { basicsToAsk } from "@/lib/form-basics";
import type { PortalDetails } from "@/lib/portal-fields";
import { CREDITS } from "@/lib/credit-prices";
import { cleanSchool } from "@/lib/match-rules";
import { turnOf } from "@/lib/who-next";
import { CONFIRM, doorOf, madeIt } from "@/lib/open-door";
import { accountEmail } from "@/lib/school-account";
import { Steps } from "@/components/home/card";
import { Band, skyPill, Under } from "@/components/ui/band";
import { ButtonLink } from "@/components/ui/button";
import { daysUntil } from "@/components/ui/status";
import { Empty, h2Class, Panel, Section } from "@/components/ui/page";
import { ActionIcon, actionRow, actionWords, softClass, SoftList, SoftRow, ThingPic } from "@/components/ui/soft";
import { Tag } from "@/components/ui/chip";
import { PayToSubmit } from "@/components/billing/pay";
import { ShareAsk, ShareButton } from "@/components/growth/share-school";
import { QuestionsCard } from "@/components/questions/questions-card";
import { AutoRefresh } from "../../shortlist/controls";
import { AngleCard, Brief } from "./angle";
import { ClosedCard } from "./closed-card";
import { CvButton } from "./cv-button";
import { DeleteApplication } from "./delete-application";
import { DocChecklist } from "./doc-checklist";
import { EssayTabs, type EssayData } from "./essay-editor";
import { Milestones } from "./milestones";
import { waiverLine, wayIn } from "@/lib/fee-waiver";
import { askWords } from "@/lib/referees";
import { refereesOn, refereesShort } from "@/lib/referees-data";
import { PrepareButton } from "./prepare-button";
import { RunHistory } from "./run-history";
import { RunnerPanel } from "./runner-panel";
import { AccountCard } from "./account-card";
import { RefereesCard } from "./referees-card";
import { WhatsLeft } from "./whats-left";

export const dynamic = "force-dynamic";
export const metadata = { title: "Application" };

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
    book,
  ] = await Promise.all([
    auth.sb
      .from("applications")
      .select(
        "id, status, target_deadline, angle, portal_url, attested_at, runner_status, runner_note, runner_updated_at, runner_live_url, runner_state, runner_mode, submitted_at, fee_waiver_status, programs(id, name, degree, url, app_fee_usd, duration_months, tuition_usd, test_policy, ielts_min, toefl_min, fee_waiver, deadlines, verified_at, schools(id, name, city, state, country)), artifacts(id, kind, title, prompt, word_limit, current_version, artifact_versions(id, version, content, author, critique, user_approved_at, created_at))",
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
      .select("id, question, options, field_type, sheet_key")
      .eq("user_id", auth.user.id)
      .eq("application_id", id)
      .eq("status", "open")
      .order("created_at"),
    // "pause everything" from the dashboard: said on every application, not only in the header
    auth.sb.from("ripcords").select("id").eq("active", true).eq("scope_kind", "all").limit(1),
    // operators also see the agents' own notes, the run history and a retry
    auth.sb.from("profiles").select("is_admin, portal_details").eq("id", auth.user.id).maybeSingle(),
    // what each of their schools is called and looks like (lib/app/looks)
    schoolBook(auth.sb),
  ]);
  if (!app) notFound();
  // not started: the programme's own page says how well it fits, and has the button that starts it
  if (["researching", "shortlisted", "dropped"].includes(app.status)) redirect(`/shortlist/${id}${sp.calendar ? `?calendar=${encodeURIComponent(sp.calendar)}` : ""}`);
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
    schools: { id: string; name: string; city: string | null; state: string | null; country: string | null };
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
    if (waitsForThem(pl)) return false; // a draft that waits for their answers: the agents aren't at work on it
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

  // what a school's form asks, and what the agents ask before they write (lib/essay-ask)
  const essayAsks = (asked ?? []).filter((q) => q.field_type === ESSAY);
  const formAsks = (asked ?? []).filter((q) => q.field_type !== ESSAY);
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
      marks: marksOf(cur?.content ?? "", cur?.critique as Critique | null),
      approved: !!cur?.user_approved_at,
      asked: essayAsks.filter((q) => essayIn(q.sheet_key as string | null) === e.id).length,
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

  // nothing to write for this school, and whether its own pages said so (lib/no-essays)
  const none = ["preparing", "ready_for_review"].includes(app.status) && !previewMode() ? await noEssays(id).catch(() => null) : null;

  // ---- what the page opens with ----
  const at = book.of(p.schools), short = p.degree === "Scholarship" ? p.name : at.short;
  const art = ART[at.look];
  const pieces = essayData.filter((e) => e.kind !== "video_or_interview");
  const approved = pieces.filter((e) => e.approved).length, left = pieces.length - approved;
  const ready = pieces.filter((e) => !e.approved && theirTurn(e.critique)).length;
  const askHere = (q: NonNullable<typeof asked>[number]) => toAsk({ id: q.id as string, question: q.question as string, options: (q.options as string[]) ?? [], field_type: q.field_type as string | null, school: short, application_id: id });
  const questions = formAsks.map(askHere);
  const waiting = questions.length + essayAsks.length;
  const signed = app.status === "packet_approved";
  const before = ["preparing", "ready_for_review", "packet_approved"].includes(app.status);
  // the school has answered, or they've let it go: no papers to add and no steps left here. a yes carries on in Your move
  const decided = ["admitted", "accepted", "rejected", "declined", "withdrawn"].includes(app.status);
  const there = aheadId(p.schools.country); // where the visa and the money for it are
  const gone = before && (!!closed || (days !== null && days < 0));
  const turn = turnOf({ status: app.status, runnerStatus: app.runner_status, reason: rs.reason ?? null, note: app.runner_note, paused: runPaused, essaysTotal: pieces.length, essaysApproved: approved, essaysReady: ready, closed: gone, asked: waiting });
  const words = formWords({ runnerStatus: app.runner_status ?? "idle", reason: rs.reason ?? null, school: short, fee: p.app_fee_usd, sentence: portalLine, stages: portalStages(portalView), ours, paused: runPaused, pausedAll, resting: !!rs.resting && app.runner_status === "ready" });
  const headline = signed && !questions.length && !gone ? words.heading : headlineFor({ status: app.status, essays: pieces.length, left, ready, questions: waiting, line: turn.text, school: short, planning: strategizing, closed: gone });
  const sub = signed ? (questions.length ? "Answer, and your agents carry on with the form." : words.line) : sent && !["admitted", "accepted"].includes(app.status) ? windowLine({ status: app.status, level: me ? levelOf(me) : "masters", submittedAt: app.submitted_at, deadline: app.target_deadline }, today) : lineFor(app.status, portalView, turn.text, pieces.length, left, short, waiting);
  // once it's signed, the box right under this one has the button
  const act = signed || gone ? null : actionFor({ id, url: app.portal_url ?? p.url, status: app.status, reason: rs.reason ?? null, who: turn.who, ready, left, asked: waiting, closed: gone });
  const toRead = app.status === "ready_for_review" && left > 0;
  // the account on the school's site: theirs to make while the essays are written. once it's signed, the box for the form asks
  const door = doorOf({ status: app.status, closed: gone, award: p.degree === "Scholarship", school: short, st: rs });
  const accountCard =
    door && !signed ? <AccountCard id={id} site={door.site} url={door.url} email={await accountEmail(auth.user.id).catch(() => null)} confirm={door.confirm && CONFIRM[door.confirm]} page={p.url && !p.url.includes(door.host) ? p.url : null} /> : null;
  // the people who can write their references, asked for from the day it starts (lib/referees)
  const people = before && !gone ? await refereesOn(auth.user.id).catch(() => []) : [];
  const shortOf = before && !gone ? ((await refereesShort(auth.user.id, [id], me?.goals.study_level ?? null, people).catch(() => null))?.get(id) ?? null) : null;
  const refereesCard = shortOf ? (
    <RefereesCard {...askWords(shortOf, { school: short, level: me?.goals.study_level ?? null, award: p.degree === "Scholarship" })} more={shortOf.more} grad={me?.goals.study_level !== "undergraduate"} start={people.filter((r) => !r.email).map((r) => ({ name: r.name, relationship: r.relationship }))} />
  ) : null;
  const papers = docs?.rows.map((r) => (r.id === "references" && refereesCard && r.alt ? { ...r, alt: { ...r.alt, href: "#references" } } : r)) ?? [];
  const programme = p.name.split(" (")[0];

  const essaysBlock = essayData.length ? (
    <EssayTabs essays={essayData} lock={essayLock(app.status)} applicationId={app.id} school={short} />
  ) : app.status === "shortlisted" ? (
    <Empty thing="pen" title="Not started yet" body="Your agents find out what it asks for, then write the first drafts from your profile. You read and sign." action={<PrepareButton id={id} replan={false} busy={strategizing} size="lg" />} />
  ) : null;

  const when = app.target_deadline
    ? longDay(app.target_deadline)
    : due?.state === "not_out"
      ? "Not out yet"
      : due?.state === "rolling"
        ? "No fixed date"
        : "Not found yet";
  const about =
    due?.state === "not_out" && !app.target_deadline
      ? `This year's was ${longDay(due.like.date)}`
      : due?.state === "rolling" && !app.target_deadline
        ? "Until places run out, so apply early"
        : days !== null && days < 0 && !sent
          ? "Passed"
          : due?.state === "closed" && due.later?.date === app.target_deadline
            ? `For ${due.later?.start ?? "the next start"}`
            : !sent && p.degree !== "Scholarship" && standing(p.deadlines, app.target_deadline)?.sure === false
              ? standing(p.deadlines, app.target_deadline)?.some
                ? "Other dates apply to some applicants, so check which is yours"
                : "Not confirmed on the school's own page, so check it"
              : null;
  // whether their rules give a way to have the fee waived (lib/fee-waiver)
  const way = wayIn(p.fee_waiver, { citizenship: me?.identity.citizenship });
  const waiver = p.app_fee_usd && app.fee_waiver_status ? (app.fee_waiver_status === "granted" ? "Waived" : app.fee_waiver_status === "denied" ? "They kept it" : "Your agents asked for a waiver") : null;
  const fact = "flex min-h-[58px] items-center justify-between gap-4 border-t border-soft-line py-3 first:border-t-0";

  return (
    <div style={{ ["--sky" as string]: art.sky, ["--on-sky" as string]: art.light ? "#14111c" : "#ffffff" }}>
      {busy.length > 0 && <AutoRefresh every={15000} />}
      <Band
        sky={{ look: at.look }}
        back={{ href: "/applications", label: "Applications" }}
        tools={share ? <ShareButton s={share} className={skyPill} /> : null}
        over={p.degree === "Scholarship" ? "Scholarship application" : null}
        title={p.degree === "Scholarship" ? p.name : at.name.length > 38 ? at.short : at.name}
        under={p.degree === "Scholarship" ? `Awarded by ${p.schools.name}` : [`${programme}${p.degree && !programme.toLowerCase().includes(p.degree.toLowerCase()) ? `, ${p.degree}` : ""}`, p.schools.country].filter(Boolean).join(", ")}
      >
        <div className="flex items-start justify-between gap-5">
          <h2 className={`min-w-0 max-w-[17ch] text-balance font-serif leading-[1.08] ${headline.length > 44 ? "text-[24px] lg:text-[28px]" : "text-[28px] lg:text-[33px]"}`}>{headline}</h2>
          {before && days !== null && days >= 0 && (
            <p className="shrink-0 text-right leading-none">
              <span className={`block text-[46px] font-[650] leading-[0.86] tracking-[-0.045em] tabular lg:text-[54px] ${days <= 7 ? "text-signal" : ""}`}>{days}</span>
              <span className="mt-1.5 block text-[14.5px] text-muted">{days === 1 ? "day left" : "days left"}</span>
            </p>
          )}
        </div>
        {!["shortlisted", "rejected", "declined", "withdrawn"].includes(app.status) && <Steps {...stepsOf({ status: app.status, essays: { total: pieces.length, done: approved }, form: (rs as { stepOf?: { at: number; of: number } | null }).stepOf ?? null })} className="mt-4" />}
        {sub && <p className="mt-4 max-w-[54ch] text-pretty text-[16px] leading-[1.42] text-muted">{sub}</p>}
        {act && (
          <div className="mt-4">
            <ButtonLink href={act.href.replace(/#form$/, "#portal")} size="lg" className="max-md:w-full" external={/^https?:/.test(act.href)}>
              {act.label}
            </ButtonLink>
          </div>
        )}
      </Band>

      <Under>
        {toRead && <div className="mb-10 lg:mb-14">{essaysBlock}</div>}

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-x-12">
          <div className="min-w-0 space-y-8">
            {closed && <ClosedCard id={id} line={closed.line} later={closed.later} today={today} />}

            {/* signed: the one thing in the way comes first. a payment waits while something else is theirs to do */}
            {pay && pay.kind !== "request" && !otherStep && (
              <div id="pay" className="scroll-mt-24">
                <PayToSubmit applicationId={id} kind={pay.kind} label={pay.label} school={short} highlight={!!sp.pay} note={pay.note.replace(/^ready to submit: /, "")} />
              </div>
            )}
            {questions.length > 0 && <QuestionsCard one title={`${short} is asking`} questions={questions} />}
            {essayAsks.length > 0 && (
              <QuestionsCard
                title={essayAsks.length === 1 ? "One question for your essay" : "A few questions for your essay"}
                note="Your agents write from your answers, so the essay is about you."
                questions={essayAsks.map(askHere)}
                under={Object.fromEntries(essayAsks.map((q) => [q.id as string, essays.length > 1 ? (essays.find((e) => e.id === essayIn(q.sheet_key as string | null))?.title ?? null) : null]))}
              />
            )}

            {app.status === "preparing" && accountCard}
            {app.status === "preparing" && refereesCard}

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
                  hasLogin={!!logins || !!door}
                  loginEmail={((loginRows ?? [])[0] as { login_email?: string } | undefined)?.login_email ?? null}
                  missing={sheet?.missing ?? []}
                  reason={rs.reason ?? null}
                  waiver={["form", "automatic"].includes(way.way) ? waiverLine(way) : null}
                  mode={(app as { runner_mode?: string }).runner_mode ?? "cloud"}
                  pausedAll={pausedAll}
                  afterResume={pausedAll && yourTurn(portalView) ? portalSentence({ ...portalView, pausedAll: false }) : null}
                  paused={runPaused}
                  school={short}
                  stages={portalStages(portalView)}
                  sentence={portalLine}
                  ours={ours}
                  resting={!!rs.resting && app.runner_status === "ready"}
                  isAdmin={isAdmin}
                  signupUrl={door?.url ?? signupUrl}
                  questions={formAsks.map((q) => q.question as string)}
                  mailConnected={mailOk}
                  pageSaid={[...new Set([...(rs.debug?.errors ?? []), ...(rs.debug?.complaints ?? [])].map((x) => x.trim()).filter((x) => x.length > 8))]}
                />
              </div>
            )}
            {/* most schools' sites turn our computers away: nobody has to wait for that */}
            {signed && !gone && (
              <Panel className="flex flex-wrap items-center gap-x-5 gap-y-4 p-5 md:p-6">
                <ThingPic thing="docs" size={68} />
                <div className="min-w-0 flex-1 basis-[230px]">
                  <p className="font-serif text-[24px] leading-[1.1]">Rather send it yourself?</p>
                  <p className="mt-1 max-w-[46ch] text-[15.5px] leading-[1.4] text-muted">{ours ? "You don't have to wait for us. " : ""}Every answer, essay and file is ready to copy, in the order their form asks.</p>
                </div>
                <ButtonLink href={`/applications/${id}/send`} variant="secondary" size="lg" className="max-md:w-full">
                  Send it yourself
                </ButtonLink>
              </Panel>
            )}
            {pay && otherStep && (
              <p className="text-[15.5px] text-muted">
                When that&apos;s done, sending it uses {CREDITS.application} credits. You can add them any time in{" "}
                <Link href="/credits" className="font-semibold text-foreground underline underline-offset-4">
                  Credits
                </Link>
                .
              </p>
            )}

            <Milestones
              id={id}
              userId={auth.user.id}
              school={short}
              admission={admission}
              closed={!!closed}
              basics={basics}
              noEssays={none}
              page={p.url}
              status={app.status}
              essaysTotal={pieces.length}
              essaysApproved={approved}
            />
            {app.status === "ready_for_review" && accountCard}
            {app.status !== "preparing" && refereesCard}

            {docs && !decided && <DocChecklist userId={auth.user.id} rows={papers} done={docs.done} total={docs.total} letter={letter} />}

            {convos.length > 0 && (
              <Section title="Emails">
                <SoftList>
                  <SoftRow
                    href={`/messages?t=${convos[0].id}`}
                    picture={<ThingPic thing="envelope" />}
                    title={convos[0].subject ?? convos[0].messages.at(-1)!.subject ?? `With ${short}`}
                    detail={[mailStats.sent ? `${mailStats.sent} sent` : null, mailStats.replies ? `${mailStats.replies} ${mailStats.replies === 1 ? "reply" : "replies"}` : null, mailStats.sending ? `${mailStats.sending} going out soon` : null].filter(Boolean).join(", ") || `With ${short}`}
                    side={mailStats.drafts > 0 ? <Tag tone="signal">{mailStats.drafts} to read</Tag> : null}
                  />
                </SoftList>
              </Section>
            )}

            {briefText && <AngleCard angle={app.angle ?? null} brief={briefText} school={short} />}

            {(feePlan || fundingPlan) && (
              <Section title="Fees and funding">
                <div className={`${softClass} px-5`}>
                  {(
                    [
                      ["Your funding plan", fundingPlan],
                      ["The application fee", feePlan],
                    ] as [string, string | null][]
                  ).map(([title, text]) =>
                    text ? (
                      <details key={title} className="group border-t border-soft-line first:border-t-0" open={title.startsWith("Your funding")}>
                        <summary className="flex min-h-[60px] cursor-pointer select-none list-none items-center justify-between text-[16.5px] font-semibold [&::-webkit-details-marker]:hidden">
                          {title}
                          <span className="text-[15px] font-normal text-muted group-open:hidden">Read it</span>
                        </summary>
                        <div className="pb-5">
                          <Brief text={text} />
                        </div>
                      </details>
                    ) : null,
                  )}
                </div>
              </Section>
            )}

            {isAdmin && ["packet_approved", "submitted"].includes(app.status) && <RunHistory userId={auth.user.id} applicationId={id} checkin={(app as { runner_state?: { checkin?: Parameters<typeof RunHistory>[0]["checkin"] } }).runner_state?.checkin ?? null} />}

            {share && sent && (
              <ShareAsk
                s={share}
                storageKey={`iv_share_ask_app_${id}`}
                title="Know someone who'd want to apply too?"
                body={`Send them ${share.school}'s deadline, fees and requirements. If they join through your link and finish setup, you both get one application free.`}
              />
            )}
          </div>

          <aside className="mt-8 space-y-5 lg:mt-0">
            {!decided && (
              <WhatsLeft
                steps={planFor({
                  status: app.status,
                  essaysTotal: pieces.length,
                  essaysApproved: approved,
                  essaysWorking: essayData.some((e) => e.working) || busy.length > 0,
                  attested: !!app.attested_at,
                  runnerStatus: ours ? "running" : app.runner_status,
                  runnerNote: portalLine,
                  openQuestions: questions.length,
                  essayQuestions: essayAsks.length,
                  account: before ? (madeIt(rs) ? "made" : door ? "open" : null) : null,
                  fee: p.app_fee_usd,
                  waiver: app.fee_waiver_status,
                  way: way.way,
                  deadline: app.target_deadline,
                })}
              />
            )}

            <section aria-labelledby="about-h" className={`${softClass} px-5 pb-2 pt-3`}>
              <h2 id="about-h" className={`flex min-h-11 items-center ${h2Class}`}>
                The details
              </h2>
              <dl className="text-[16px]">
                {app.submitted_at && sent && (
                  <div className={fact}>
                    <dt className="text-muted">Sent</dt>
                    <dd className="font-semibold tabular">{longDay(app.submitted_at.slice(0, 10))}</dd>
                  </div>
                )}
                {/* a date nobody found is worth saying only while the form is still to send */}
                <div className={`${fact} ${(sent || decided) && !app.target_deadline ? "hidden" : ""}`}>
                  <dt className="text-muted">{days !== null && days < 0 ? "Closed" : "Closes"}</dt>
                  <dd className="text-right">
                    <span className={`font-semibold tabular ${days !== null && days >= 0 && days <= 7 && before ? "text-signal" : ""}`}>{when}</span>
                    {about && <span className="block max-w-[26ch] text-[14.5px] leading-[1.3] text-muted">{about}</span>}
                    {calendarOn === true || sp.calendar === "connected" ? (
                      <span className="mt-0.5 flex items-center justify-end gap-1.5 text-[14.5px] text-muted">
                        <CalendarCheck className="size-4 text-go" aria-hidden /> On your calendar
                      </span>
                    ) : calendarOn === false ? (
                      <a href={`/api/calendar/connect?then=${encodeURIComponent(`/applications/${id}`)}`} className="mt-0.5 inline-flex items-center gap-1.5 text-[14.5px] font-semibold underline decoration-current/30 underline-offset-4 hover:decoration-current">
                        <CalendarPlus className="size-4" aria-hidden /> Remind me
                      </a>
                    ) : null}
                  </dd>
                </div>
                {p.app_fee_usd != null && (
                  <div className={fact}>
                    <dt className="text-muted">Application fee</dt>
                    <dd className="text-right">
                      <span className={`font-semibold tabular ${app.fee_waiver_status === "granted" ? "line-through decoration-2" : ""}`}>{p.app_fee_usd ? `$${p.app_fee_usd}` : "None"}</span>
                      {waiver && <span className={`block text-[14.5px] ${app.fee_waiver_status === "granted" ? "font-semibold text-go" : "text-muted"}`}>{waiver}</span>}
                      {!waiver && before && waiverLine(way) && <span className="block max-w-[30ch] text-[14.5px] leading-[1.35] text-muted">{waiverLine(way)}</span>}
                    </dd>
                  </div>
                )}
              </dl>
              <ul className="border-t border-soft-line [&>li+li]:border-t [&>li+li]:border-soft-line">
                {p.url && (
                  <li>
                    <a href={p.url} target="_blank" rel="noreferrer" className={actionRow}>
                      <ActionIcon icon={ExternalLink} />
                      <span className={actionWords}>The programme&apos;s page</span>
                    </a>
                  </li>
                )}
                {p.degree !== "Scholarship" && app.status !== "researching" && !decided && (
                  <li>
                    <CvButton id={id} has={hasCv} />
                  </li>
                )}
                {p.degree !== "Scholarship" && !decided && there && (
                  <li>
                    <Link href={`/journey?for=${there}#ahead`} className={actionRow}>
                      <ActionIcon icon={Stamp} />
                      <span className={actionWords}>Your visa and money</span>
                    </Link>
                  </li>
                )}
                {app.attested_at && (
                  <li>
                    <a href={`/api/applications/${id}/record`} className={actionRow} download>
                      <ActionIcon icon={FileCheck2} />
                      <span className={actionWords}>{sent ? "What the school received" : "What you signed"} (PDF)</span>
                    </a>
                  </li>
                )}
                {["preparing", "ready_for_review"].includes(app.status) && (
                  <li>
                    <PrepareButton id={id} replan={!!brief} busy={strategizing} row />
                  </li>
                )}
                <li>
                  <DeleteApplication id={id} school={short} status={app.status} />
                </li>
              </ul>
            </section>
          </aside>
        </div>

        {!toRead && essaysBlock && <div className="mt-10 lg:mt-14">{essaysBlock}</div>}
      </Under>
    </div>
  );
}

// the words in an essay a fact in their profile stands behind, and the ones a suggestion is about
type Critique = { claims?: { claim?: string; basis?: string }[]; issues?: { issue?: string; fix?: string }[]; edited_by_user?: boolean };
function marksOf(text: string, c: Critique | null): EssayData["marks"] {
  if (!text || !c || c.edited_by_user) return [];
  const notes = (c.issues ?? []).slice(0, 4).flatMap((i) => quotedIn(text, `${i.issue ?? ""} ${i.fix ?? ""}`) ?? []);
  return [...notes.map((t) => ({ text: t, kind: "note" as const })), ...factsIn(text, c.claims ?? []).map((f) => ({ text: f.text, kind: "fact" as const, from: f.from }))];
}
