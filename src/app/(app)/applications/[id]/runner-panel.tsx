"use client";
import { TellAgents } from "./tell-agents";
import { useState, type ComponentProps, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, CircleCheck, Copy, ExternalLink, Eye, Info, KeyRound, Laptop, Mail, MessageSquare, MonitorPlay, Pause, Play, Send, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Button, ButtonLink } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { sentence as asSentence } from "@/components/ui/status";
import { plainNote } from "@/lib/plain-note";
import { LiveBrowser } from "@/components/runner/live-browser";
import { PortalProgress, type ProgressTone } from "@/components/runner/portal-progress";
import { askExtension, useExtension } from "@/components/runner/use-extension";
import type { Stage } from "@/lib/portal-progress";

type Login = { host: string; email: string; password: string; answers?: string[] };

// the step that is the applicant's, named as what to do (the panel's heading), and the short caption under the
// current stop on the progress line
function yourHeading(reason: string | null, school: string, fee: number | null): string {
  switch (reason) {
    case "account":
      return `Create your ${school} account`;
    case "login":
      return `Sign in to ${school}'s site`;
    case "verification":
      return "Enter the code from your email";
    case "payment":
    case "unpaid":
      return fee ? `Pay the $${fee} application fee` : "Pay the application fee";
    case "captcha":
    case "blocked":
      return "Finish one step in your own browser";
    case "credits":
      return "Add credits to carry on";
    case "question":
      return "Answer a question on the form";
    case "missing":
      return "Add a few details to your profile";
    case "documents":
      return "Add a document";
    case "personal":
      return "Fill in your identity details on the form";
    case "closed":
      return "Applications aren't open for this intake";
    case "review":
      return "Check one thing before it's submitted";
    case "byhand":
      return "Fill in this one yourself";
    case "test":
      return "This is a test account";
    default:
      return "One step needs you";
  }
}
const CAPTION: Record<string, string> = {
  account: "Your step",
  login: "Sign-in",
  verification: "Email code",
  payment: "Fee",
  unpaid: "Fee",
  captcha: "Bot check",
  blocked: "Bot check",
  credits: "Credits",
  question: "A question",
  missing: "Details",
  documents: "A document",
  personal: "Only you",
  closed: "Closed",
  review: "Your check",
  byhand: "Only you",
  test: "Test",
};
// what the agents are doing, by the stop they're on
const WORKING: Record<string, string> = {
  portal: "Finding the application form",
  account: "Creating your account",
  signin: "Signing in",
  form: "Filling in the application form",
  documents: "Uploading your documents",
  pay: "Final check before submitting",
  submitted: "Submitting",
};
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// the agents on one school's application: a heading that says what is going on, the line of stops, and the one
// thing to do when there is one, as its single main button. pause, cancel, notes and the explanation sit in a quiet
// row at the bottom; the agents' own notes and retries are for the operator
export function RunnerPanel(props: {
  id: string;
  status: string;
  runnerStatus: string;
  note: string | null;
  portalUrl: string | null;
  signupUrl?: string | null;
  liveUrl: string | null;
  fee: number | null;
  attested: boolean;
  hasLogin: boolean;
  loginEmail?: string | null;
  missing: string[];
  reason?: string | null;
  mode?: string | null;
  school: string;
  paused?: boolean;
  pausedAll?: boolean;
  // all agents are paused, and this one has a step waiting for the applicant after they resume
  afterResume?: string | null;
  questions?: string[];
  mailConnected?: boolean;
  pageSaid?: string[];
  told?: { id: string; text: string; via: string }[];
  stages: Stage[];
  sentence: string;
  ours: boolean;
  resting?: boolean;
  appUrl?: string | null; // the iPhone app, once it is in the App Store (lib/app-store)
  isAdmin?: boolean;
}) {
  const { id, status, runnerStatus, note, portalUrl, liveUrl, fee, attested, hasLogin, missing, reason = null, mode = "cloud", school, paused = false, pausedAll = false, questions = [], mailConnected = true, pageSaid = [], stages, ours, resting = false, isAdmin = false } = props;
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [liveOpen, setLiveOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const { ext, checked } = useExtension(runnerStatus === "running" || runnerStatus === "ready" ? 8000 : 0);
  const inChrome = mode === "extension";
  const [url, setUrl] = useState(portalUrl ?? "");
  const [busy, setBusy] = useState(false);
  const [login, setLogin] = useState<Login | null>(null);
  const router = useRouter();

  // hand this application to the applicant's own chrome
  async function runInChrome() {
    if (!ext.installed || !ext.paired) {
      router.push(`/connect-chrome?then=${id}`);
      return;
    }
    setBusy(true);
    const res = await fetch(`/api/applications/${id}/runner`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "chrome" }) });
    if (!res.ok) toast.error((await res.json().catch(() => ({}))).error ?? "Couldn't do that");
    else {
      const r = await askExtension<{ ok?: boolean; error?: string }>("run", { id });
      if (r && r.ok === false) toast.message(r.error ?? "Chrome will pick it up shortly");
      else toast.success("Running in your Chrome. A tab opens in the background");
    }
    setBusy(false);
    router.refresh();
  }

  async function act(action: "queue" | "pause" | "resume" | "cancel") {
    setBusy(true);
    const res = await fetch(`/api/applications/${id}/runner`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action, ...(action === "queue" && url && url !== portalUrl ? { portal_url: url } : {}) }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) toast.error(j.error ?? "Couldn't do that");
    else {
      toast.success({ queue: "The agents are on it", pause: "Paused. Nothing happens until you resume", resume: "Resuming where it stopped", cancel: "Cancelled. The agents have stopped" }[action]);
      // a chrome job: tell the extension to pick it up now
      if (action === "resume" && j.mode === "extension") await askExtension("run", { id });
    }
    setConfirmCancel(false);
    setBusy(false);
    router.refresh();
  }

  // every agent was paused (the stop on the dashboard): this starts them all again
  async function resumeAll() {
    setBusy(true);
    const res = await fetch("/api/controls", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "resume" }) });
    if (!res.ok) toast.error((await res.json().catch(() => ({}))).error ?? "Couldn't resume them");
    else toast.success("Agents resumed. They pick up where they stopped");
    setBusy(false);
    router.refresh();
  }

  async function reveal(): Promise<Login | null> {
    if (login) return login;
    const res = await fetch(`/api/applications/${id}/login`, { method: "POST" });
    if (res.ok) {
      const l = (await res.json()) as Login;
      setLogin(l);
      return l;
    }
    toast.error((await res.json().catch(() => ({}))).error ?? "Couldn't load the login");
    return null;
  }
  const copy = (text: string, what: string) => navigator.clipboard.writeText(text).then(() => toast.success(`${what} copied`), () => toast.error("Couldn't copy. Select it and copy instead"));

  if (status === "submitted") {
    return (
      <section className="space-y-3 rounded-3xl border border-go/25 bg-[color-mix(in_oklab,var(--go)_6%,var(--surface))] p-5 text-sm shadow-card">
        <p className="flex items-start gap-2">
          <CircleCheck className="mt-0.5 size-4 shrink-0 text-go" aria-hidden />
          <span>
            <span className="font-semibold">{runnerStatus === "submitted" ? "Submitted by your agents." : "Submitted."}</span>
            <span className="block text-muted">{props.sentence}</span>
          </span>
        </p>
        {hasLogin && <LoginCard school={school} login={login} reveal={reveal} copy={copy} />}
      </section>
    );
  }

  const working = runnerStatus === "ready" || runnerStatus === "running";
  const yours = runnerStatus === "needs_you" && !ours;
  const stopped = pausedAll || paused;
  const notStarted = runnerStatus === "idle" && !stopped;
  const now = stages.find((s) => s.state === "now");
  const tone: ProgressTone = stopped ? "paused" : yours ? "signal" : "ink";
  const heading = pausedAll
    ? "Your agents are paused"
    : paused
      ? "This application is paused"
      : resting
        ? "Resting until tomorrow"
        : ours
          ? "Ivyward is on it"
          : yours
            ? yourHeading(reason, school, fee)
            : working
              ? (WORKING[now?.key ?? "portal"] ?? "Working on the application")
              : "Ready to submit";
  const chip = stopped ? "Paused" : yours ? "Needs you" : resting ? "Resting" : working || ours ? (inChrome && !ours ? "Working in your Chrome" : "Working") : "Ready";
  const caption = stopped ? "Stopped here" : yours ? (CAPTION[reason ?? ""] ?? "Your step") : ours ? "We're on it" : resting ? "Carries on tomorrow" : now?.detail ? capital(now.detail) : null;
  // the two blocks where the applicant acts outside Ivyward get their own line under the heading
  const lead = stopped ? props.sentence : yours && reason === "account" ?`${school}'s site needs you to make the account yourself. Use exactly this email and password, then the agents sign in and finish the application.` : yours && (reason === "captcha" || reason === "blocked") ? `${school}'s site turns away automated browsers. Open it in your own browser and the agents carry on from there.` : props.sentence;
  const browserStep = yours && (reason === "captcha" || reason === "blocked") && attested;
  const doneLabel = reason === "account" ? "I've made the account" : reason === "review" ? "I've checked it, carry on" : "I've done it, carry on";
  const canSayDone = yours && !["question", "missing", "unpaid", "closed", "credits", "phone"].includes(reason ?? "");
  const hasNotes = (props.told ?? []).length > 0;

  // the Gmail ask sits under the step that is actually blocking, unless the block is about an email or a code
  const mailFirst = !mailConnected && yours && (reason === "verification" || reason === "account");
  const gmailCard = mailConnected ? null : (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-signal/30 bg-[color-mix(in_oklab,var(--signal)_8%,var(--surface))] p-3">
      <Mail className="size-4 shrink-0 text-signal" aria-hidden />
      <p className="min-w-0 flex-1 basis-56 text-sm">
        <span className="font-semibold">Connect Gmail so the agents don&apos;t stop at your inbox.</span>{" "}
        <span className="text-muted">Schools email a code or link when the agents create your account or reset a password. Without Gmail, each one waits for you.</span>
      </p>
      <ButtonLink href={`/api/mail/connect?next=/applications/${id}`} size="sm" variant="accent">
        Connect Gmail
      </ButtonLink>
    </div>
  );
  const siteLink = (
    <ButtonLink href={portalUrl ?? "#"} external variant="signal" className="h-11">
      Open {school}&apos;s site <ExternalLink className="size-4" aria-hidden />
    </ButtonLink>
  );
  const doneButton = canSayDone ? (
    <Button variant={reason === "account" ? "signal" : "secondary"} className="h-11" disabled={busy || !attested} onClick={() => (inChrome ? runInChrome() : act("queue"))}>
      <Check className="size-4" strokeWidth={2.5} aria-hidden />
      {doneLabel}
    </Button>
  ) : null;

  return (
    <section className="space-y-6 rounded-3xl border border-line bg-surface p-5 pb-3 shadow-card sm:p-7 sm:pb-4">
      {mailFirst && gmailCard}

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <StateChip tone={tone}>{chip}</StateChip>
          <span className="text-[13px] text-muted">{school}</span>
        </div>
        <h2 className="font-serif text-[24px] leading-tight tracking-[-0.01em] sm:text-[27px]">{heading}</h2>
        <p className="max-w-[40rem] text-[15px] leading-6 text-neutral-600 dark:text-neutral-400">{lead}</p>
      </div>

      {!notStarted && <PortalProgress stages={stages} tone={tone} caption={caption} />}

      {liveOpen && <LiveBrowser applicationId={id} school={school} onClose={() => (setLiveOpen(false), router.refresh())} />}

      {/* paused: resuming is the one thing to do; a step that will be theirs after that is said now, not as a surprise */}
      {pausedAll ? (
        <StepBox>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button className="h-11" disabled={busy} onClick={resumeAll}>
              <Play className="size-4" fill="currentColor" strokeWidth={0} aria-hidden />
              {busy ? "Resuming…" : "Resume all agents"}
            </Button>
            <span className="text-sm text-muted">Every paused application starts again, not just this one.</span>
          </div>
          {props.afterResume ? (
            <>
              <Rule />
              <p className="flex items-start gap-3 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
                <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-signal/10 text-signal">
                  <Info className="size-4" aria-hidden />
                </span>
                <span>
                  <span className="font-semibold text-foreground">After that, one step is yours.</span> {props.afterResume}
                </span>
              </p>
            </>
          ) : null}
        </StepBox>
      ) : paused ? (
        <StepBox>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button className="h-11" disabled={busy || !attested} onClick={() => act("resume")}>
              <Play className="size-4" fill="currentColor" strokeWidth={0} aria-hidden />
              Resume
            </Button>
            <span className="text-sm text-muted">The agents kept their place and carry on from the same page.</span>
          </div>
        </StepBox>
      ) : null}

      {/* the one thing that is the applicant's to do, when there is one */}
      {yours && !stopped && (
        <StepBox signal>
          {reason === "account" ? (
            <AccountSteps school={school} signupUrl={props.signupUrl ?? portalUrl} email={props.loginEmail ?? null} login={login} reveal={reveal} copy={copy} hasLogin={hasLogin} />
          ) : reason === "phone" ? (
            <>
              <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
                <ButtonLink href={`ivyward://applications/${id}/form`} external variant="signal" className="h-12 sm:hidden">
                  <Smartphone className="size-4" aria-hidden />
                  Open it in the app
                </ButtonLink>
                <Button variant="secondary" className="h-11 max-sm:hidden" disabled={busy} onClick={runInChrome}>
                  <Laptop className="size-4" aria-hidden />
                  Use Chrome on this computer instead
                </Button>
              </div>
              <p className="text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
                Open Ivyward on your phone: {school}&apos;s form is the first thing on Home. The agents fill it in while you watch, you check every answer, and you press Submit.
              </p>
            </>
          ) : browserStep && props.appUrl ? (
            <>
              <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
                <ButtonLink href={`/get-app?then=${id}`} variant="signal" className="h-12 sm:h-11">
                  <Smartphone className="size-4" aria-hidden />
                  Finish it on your phone
                </ButtonLink>
                <Button variant="secondary" className="h-11 max-sm:hidden" disabled={busy} onClick={runInChrome}>
                  <Laptop className="size-4" aria-hidden />
                  {checked && !ext.paired ? "Use Chrome instead" : "Continue in my Chrome"}
                </Button>
                <Button variant="secondary" className="h-11" disabled={busy} onClick={() => setLiveOpen(true)}>
                  <MonitorPlay className="size-4" aria-hidden />
                  Use the live browser
                </Button>
              </div>
              <p className="text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">In the free Ivyward app the agents fill in the form on your own phone, which this site trusts. You press Submit.</p>
            </>
          ) : browserStep ? (
            <>
              <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
                {/* chrome on a computer; a phone uses the live browser, so it leads there */}
                <Button variant="signal" className="h-11 max-sm:hidden" disabled={busy} onClick={runInChrome}>
                  <Laptop className="size-4" aria-hidden />
                  {checked && !ext.paired ? "Add Ivyward to Chrome" : "Continue in my Chrome"}
                </Button>
                <Button variant="signal" className="h-12 sm:hidden" disabled={busy} onClick={() => setLiveOpen(true)}>
                  <MonitorPlay className="size-4" aria-hidden />
                  Open the live browser
                </Button>
                <Button variant="secondary" className="h-11 max-sm:hidden" disabled={busy} onClick={() => setLiveOpen(true)}>
                  <MonitorPlay className="size-4" aria-hidden />
                  Use the live browser here
                </Button>
              </div>
              <p className="text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
                <span className="hidden sm:inline">A tab opens in your Chrome and the agents work there. If the site shows a check, complete it and leave the tab open.</span>
                <span className="sm:hidden">The site opens here. Complete the check and the agents carry on. On a computer you can continue in your own Chrome instead.</span>
              </p>
            </>
          ) : reason === "question" && questions.length > 0 ? (
            <>
              <p className="text-sm leading-relaxed">The form asks {questions.length === 1 ? "something" : `${questions.length} things`} your profile doesn&apos;t answer yet. Each answer is saved to your profile, and the agents carry on by themselves.</p>
              <ul className="list-disc space-y-0.5 pl-5 text-sm text-muted">
                {questions.slice(0, 6).map((q) => (
                  <li key={q} className="truncate">
                    {q}
                  </li>
                ))}
              </ul>
              <div>
                <ButtonLink href="#questions" variant="signal" className="h-11">
                  Answer {questions.length === 1 ? "it" : "them"}
                </ButtonLink>
              </div>
            </>
          ) : reason === "missing" || reason === "question" ? (
            <>
              <p className="text-sm leading-relaxed">Add the missing detail to your profile. The agents restart this application on their own as soon as you save.</p>
              <div>
                <ButtonLink href="/profile?tab=details" variant="signal" className="h-11">
                  Open form details
                </ButtonLink>
              </div>
            </>
          ) : reason === "documents" ? (
            <>
              <p className="text-sm leading-relaxed">{asSentence(plainNote(note))}</p>
              <div>
                <ButtonLink href="/documents" variant="signal" className="h-11">
                  Open documents
                </ButtonLink>
              </div>
            </>
          ) : reason === "credits" ? (
            <div>
              <ButtonLink href="/credits" variant="signal" className="h-11">
                Get credits
              </ButtonLink>
            </div>
          ) : reason === "payment" || reason === "verification" || reason === "login" ? (
            <>
              <div>{siteLink}</div>
              <p className="text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
                Do that one step on {school}&apos;s site{hasLogin ? ", signing in with your login below" : ""}. The agents check back and carry on.
              </p>
            </>
          ) : reason === "unpaid" ? (
            <div>
              <ButtonLink href="#pay" variant="signal" className="h-11">
                {fee ? `Pay the $${fee} fee` : "Pay the fee"}
              </ButtonLink>
            </div>
          ) : (
            // a review hold, a closed intake: what the agents found is the applicant's to read
            <p className="text-sm leading-relaxed">{asSentence(plainNote(note))}</p>
          )}
          {liveUrl && reason !== "account" && !browserStep ? (
            <div>
              <ButtonLink href={liveUrl} external variant="secondary" className="h-11">
                Open the live view <ExternalLink className="size-4" aria-hidden />
              </ButtonLink>
            </div>
          ) : null}
          {pageSaid.length > 0 && (reason === "login" || reason === "review") ? (
            <p className="text-sm">
              <span className="text-muted">The site said: </span>
              {pageSaid.slice(0, 2).join(" ")}
            </p>
          ) : null}
          {doneButton ? (
            <>
              <Rule signal />
              {reason === "account" ? (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  {doneButton}
                  <span className="text-sm text-muted">The agents also check by themselves.</span>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm text-neutral-600 dark:text-neutral-400">{reason === "review" ? "Looked at it?" : "Already done it on your own?"}</span>
                  {doneButton}
                </div>
              )}
            </>
          ) : null}
        </StepBox>
      )}

      {/* our side of a stop: nothing to do, though they may finish it themselves */}
      {ours && !stopped && !isAdmin && attested && (
        <details className="group rounded-2xl border border-line p-4 text-sm">
          <summary className="cursor-pointer select-none font-medium">Prefer to finish this step yourself?</summary>
          <p className="mt-2 text-muted">You don&apos;t have to. If you&apos;d like to, open the site in the live browser or your own Chrome, move past the page, and the agents carry on from there.</p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <Button variant="secondary" disabled={busy} onClick={() => setLiveOpen(true)}>
              <MonitorPlay className="size-4" aria-hidden />
              Open live browser
            </Button>
            <Button variant="secondary" disabled={busy} onClick={runInChrome}>
              <Laptop className="size-4" aria-hidden />
              {checked && !ext.paired ? "Add Ivyward to Chrome" : "Run in my Chrome"}
            </Button>
          </div>
        </details>
      )}

      {working && !ours && !stopped && attested && !inChrome && (
        <div>
          <Button variant="secondary" className="h-11" onClick={() => setLiveOpen(true)}>
            <MonitorPlay className="size-4" aria-hidden />
            Watch the agents live
          </Button>
        </div>
      )}

      {inChrome && working && checked && !ext.paired && (
        <p className="rounded-2xl border border-signal/25 bg-signal/[0.06] px-4 py-3 text-sm">
          This one runs in your Chrome, but the Ivyward extension isn&apos;t connected on this computer.{" "}
          <Link href={`/connect-chrome?then=${id}`} className="font-semibold underline underline-offset-4">
            Add Ivyward to Chrome
          </Link>{" "}
          or open the live browser instead.
        </p>
      )}

      {hasLogin && reason !== "account" && <LoginCard school={school} login={login} reveal={reveal} copy={copy} />}

      {missing.length > 0 && !ours && (
        <p className="rounded-2xl border border-signal/25 bg-signal/[0.06] px-4 py-3 text-sm">
          The application forms will ask for things your profile doesn&apos;t have yet: {missing.join(", ")}.{" "}
          <Link href="/profile?tab=details" className="font-medium underline underline-offset-4">
            Add them to your profile
          </Link>
        </p>
      )}

      {/* not started yet: the link is optional, and one button hands it to the agents */}
      {notStarted && (
        <StepBox>
          <label htmlFor="portal-link" className="block text-sm font-semibold leading-snug">
            Application link <span className="font-normal text-muted">(optional: the agents find and check it themselves)</span>
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input id="portal-link" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://apply.school.edu" />
            <Button className="h-11" disabled={busy || !attested} onClick={() => (inChrome ? runInChrome() : act("queue"))} title={attested ? "" : "Sign the packet first"}>
              <Send className="size-4" aria-hidden />
              Submit it for me
            </Button>
          </div>
        </StepBox>
      )}

      {(hasNotes || notesOpen) && (
        <div className="rounded-2xl border border-line p-4">
          <TellAgents id={id} initial={props.told ?? []} autoFocus={notesOpen && !hasNotes} />
        </div>
      )}

      {!mailFirst && !ours && gmailCard}

      {aboutOpen && (
        <p className="text-sm leading-relaxed text-muted">
          They find the application form and check it&apos;s the real one, create your account with your email, fill each section from your profile, upload your approved essays and documents, tick the certification with the statement you signed
          {attested ? "" : " (sign the packet first)"}, and submit. You&apos;re only asked when a site shows a bot check, wants the {fee ? `$${fee} ` : ""}fee paid, or asks something your profile doesn&apos;t answer. Anything else that goes wrong on a site is ours to fix.
        </p>
      )}

      {confirmCancel && <p className="text-sm text-muted">Cancelling stops the agents and clears their progress on the site. Any account they made stays in School logins. Tap Cancel submission again to confirm.</p>}

      {/* the quiet row: notes, the explanation, and pausing or cancelling this one application */}
      <div className="-mx-2 flex flex-wrap items-center justify-between gap-1 border-t border-neutral-100 pt-2 dark:border-neutral-800">
        <div className="flex flex-wrap">
          {!hasNotes && (
            <QuietButton onClick={() => setNotesOpen((v) => !v)} aria-expanded={notesOpen}>
              <MessageSquare className="size-4" aria-hidden />
              {notesOpen ? "Close the note" : "Add a note for the agents"}
            </QuietButton>
          )}
          <QuietButton onClick={() => setAboutOpen((v) => !v)} aria-expanded={aboutOpen}>
            <Info className="size-4" aria-hidden />
            What the agents do here
          </QuietButton>
        </div>
        {(working || runnerStatus === "needs_you" || runnerStatus === "failed" || stopped) && (
          <div className="flex flex-wrap">
            {!stopped && (
              <QuietButton muted disabled={busy} onClick={() => act("pause")}>
                <Pause className="size-3.5" aria-hidden />
                Pause this one
              </QuietButton>
            )}
            <QuietButton
              muted={!confirmCancel}
              danger={confirmCancel}
              disabled={busy}
              onClick={() => {
                if (confirmCancel) return act("cancel");
                setConfirmCancel(true);
                setTimeout(() => setConfirmCancel(false), 6000);
              }}
            >
              {confirmCancel ? "Tap again to cancel" : "Cancel submission"}
            </QuietButton>
          </div>
        )}
      </div>

      {isAdmin && (
        <details className="rounded-2xl border border-dashed border-neutral-300 px-4 text-[13px] dark:border-neutral-700">
          <summary className="flex min-h-11 cursor-pointer select-none items-center gap-2 text-muted">
            <span className="font-semibold text-foreground">Operator</span>
            <span className="truncate">
              {runnerStatus}
              {reason ? ` (${reason})` : ""}
              {mode === "extension" ? ", in Chrome" : mode === "phone" ? ", on their phone" : ""}
            </span>
          </summary>
          <dl className="mb-3 grid grid-cols-[6rem_minmax(0,1fr)] gap-x-3 gap-y-1.5">
            <dt className="text-muted">Note</dt>
            <dd className="break-words">{note ?? "none"}</dd>
            {pageSaid.length > 0 && (
              <>
                <dt className="text-muted">Page said</dt>
                <dd className="break-words">{pageSaid.slice(0, 4).join(" | ")}</dd>
              </>
            )}
          </dl>
          <div className="mb-4 space-y-2">
            {attested && (
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button variant="secondary" disabled={busy} onClick={() => setLiveOpen(true)}>
                  <MonitorPlay className="size-4" aria-hidden />
                  Open live browser
                </Button>
                <Button variant="secondary" disabled={busy} onClick={runInChrome}>
                  <Laptop className="size-4" aria-hidden />
                  Run in my Chrome
                </Button>
              </div>
            )}
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input aria-label="Application link" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://apply.school.edu" />
              <Button variant="secondary" className="h-11" disabled={busy || !attested} onClick={() => (inChrome && runnerStatus !== "idle" ? runInChrome() : act("queue"))}>
                <Send className="size-4" aria-hidden />
                Try again
              </Button>
            </div>
          </div>
        </details>
      )}
    </section>
  );
}

function StateChip({ tone, children }: { tone: ProgressTone; children: ReactNode }) {
  return (
    <span className={`inline-flex h-6.5 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-semibold ${tone === "signal" ? "bg-signal/10 text-signal" : "bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"}`}>
      {tone === "paused" ? <Pause className="size-3" strokeWidth={2.5} aria-hidden /> : <span className={`size-1.5 rounded-full ${tone === "signal" ? "bg-signal" : "bg-ink"}`} aria-hidden />}
      {children}
    </span>
  );
}

// where the applicant acts: tinted when the step is theirs, plain otherwise
function StepBox({ signal = false, children }: { signal?: boolean; children: ReactNode }) {
  return <div className={`flex flex-col gap-4 rounded-2xl border p-4 sm:p-5 ${signal ? "border-signal/30 bg-[color-mix(in_oklab,var(--signal)_6%,var(--surface))]" : "border-line bg-background"}`}>{children}</div>;
}
const Rule = ({ signal = false }: { signal?: boolean }) => <div aria-hidden className={`h-px ${signal ? "bg-signal/25" : "bg-line"}`} />;

function QuietButton({ muted = false, danger = false, className = "", ...rest }: ComponentProps<"button"> & { muted?: boolean; danger?: boolean }) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm underline-offset-4 hover:underline disabled:opacity-45 ${danger ? "font-medium text-stop" : muted ? "text-muted hover:text-foreground" : "text-neutral-700 hover:text-foreground dark:text-neutral-300"} ${className}`}
      {...rest}
    />
  );
}

// the account the applicant creates themselves: where, and exactly which email and password, with copy buttons
function AccountSteps({ school, signupUrl, email, login, reveal, copy, hasLogin }: { school: string; signupUrl: string | null; email: string | null; login: Login | null; reveal: () => Promise<Login | null>; copy: (t: string, what: string) => void; hasLogin: boolean }) {
  const num = (n: number) => <span className="grid size-6 shrink-0 place-items-center rounded-full border border-signal/30 bg-surface text-[12.5px] font-semibold text-signal">{n}</span>;
  return (
    <ol className="-mt-1 divide-y divide-signal/20">
      <li className="flex flex-wrap items-center gap-3 pb-3">
        {num(1)}
        <span className="min-w-0 flex-1 text-[15px] font-medium">Open {school}&apos;s sign-up page</span>
        {signupUrl ? (
          <ButtonLink href={signupUrl} external variant="secondary">
            Open sign-up page <ExternalLink className="size-3.5" aria-hidden />
          </ButtonLink>
        ) : null}
      </li>
      <li className="flex gap-3 py-3">
        {num(2)}
        <div className="min-w-0 flex-1 space-y-2">
          <span className="block text-[15px] font-medium">Use this email</span>
          {/* the email isn't a secret: shown as it is */}
          <CopyRow value={login?.email ?? email} hidden={!login && !email} onShow={reveal} onCopy={(v) => copy(v, "Email")} label="email" disabled={!hasLogin} />
        </div>
      </li>
      <li className="flex gap-3 pt-3">
        {num(3)}
        <div className="min-w-0 flex-1 space-y-2">
          <span className="block text-[15px] font-medium">And this password</span>
          <CopyRow value={login?.password ?? null} hidden={!login} onShow={reveal} onCopy={(v) => copy(v, "Password")} label="password" mono disabled={!hasLogin} />
          <span className="block text-[13px] text-muted">Made one before with another password? Change it on {school}&apos;s site to this one.</span>
        </div>
      </li>
    </ol>
  );
}

function CopyRow({ value, hidden, onShow, onCopy, label, mono = false, disabled = false }: { value: string | null; hidden: boolean; onShow: () => Promise<Login | null>; onCopy: (v: string) => void; label: string; mono?: boolean; disabled?: boolean }) {
  if (disabled) return <span className="block text-[13px] text-muted">Shown here once the agents have made it. Refresh in a minute.</span>;
  return (
    <span className="flex h-11 items-center gap-1.5 rounded-lg border border-line bg-surface pl-3.5 pr-1">
      <span className={`min-w-0 flex-1 truncate text-[15px] ${mono ? "font-mono tracking-wide" : ""}`}>{hidden ? "••••••••••••" : value}</span>
      {hidden ? (
        <button type="button" onClick={() => void onShow()} className="inline-flex h-9 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800">
          <Eye className="size-3.5" aria-hidden />
          Show
        </button>
      ) : null}
      <button
        type="button"
        onClick={async () => {
          const v = value ?? (label === "email" ? (await onShow())?.email : (await onShow())?.password);
          if (v) onCopy(v);
        }}
        className="inline-flex h-9 items-center gap-1.5 rounded-md bg-neutral-100 px-2.5 text-[13px] font-medium hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700"
        aria-label={`Copy ${label}`}
      >
        <Copy className="size-3.5" aria-hidden />
        Copy
      </button>
    </span>
  );
}

// the login the agents made for this school: one quiet row until they ask to see it
function LoginCard({ school, login, reveal, copy }: { school: string; login: Login | null; reveal: () => Promise<Login | null>; copy: (t: string, what: string) => void }) {
  return (
    <div className="rounded-2xl border border-line text-sm">
      <div className="flex items-center justify-between gap-3 py-1 pl-4 pr-1">
        <span className="flex min-w-0 items-center gap-2.5">
          <KeyRound className="size-4 shrink-0 text-muted" aria-hidden />
          <span className="truncate">
            <span className="font-semibold">Your {school} login</span>
            <span className="hidden text-muted sm:inline"> for signing in yourself</span>
          </span>
        </span>
        {!login && (
          <button type="button" onClick={() => void reveal()} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800">
            <Eye className="size-4" aria-hidden />
            Show
          </button>
        )}
      </div>
      {login ? (
        <dl className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 border-t border-line px-4 py-3">
          <dt className="text-muted">Site</dt>
          <dd className="truncate">{login.host}</dd>
          <dt className="text-muted">Email</dt>
          <dd className="flex items-center gap-2">
            <span className="truncate">{login.email}</span>
            <button onClick={() => copy(login.email, "Email")} className="rounded p-1 text-muted hover:bg-neutral-100 hover:text-foreground dark:hover:bg-neutral-800" aria-label="Copy email">
              <Copy className="size-3.5" />
            </button>
          </dd>
          <dt className="text-muted">Password</dt>
          <dd className="flex items-center gap-2">
            <code className="truncate rounded bg-neutral-100 px-1.5 py-0.5 dark:bg-neutral-800">{login.password}</code>
            <button onClick={() => copy(login.password, "Password")} className="rounded p-1 text-muted hover:bg-neutral-100 hover:text-foreground dark:hover:bg-neutral-800" aria-label="Copy password">
              <Copy className="size-3.5" />
            </button>
          </dd>
          {login.answers?.length ? (
            <>
              <dt className="text-muted">Security answers</dt>
              <dd className="text-xs text-muted">
                If the site asked security questions, the agents answered them in order with <code className="rounded bg-neutral-100 px-1 dark:bg-neutral-800">{login.answers.join(", ")}</code>. They&apos;re made up, not about you.
              </dd>
            </>
          ) : null}
          <dd className="col-span-2 pt-1 text-xs text-muted">
            <Link href="/logins" className="mr-1 font-semibold text-brand hover:underline">
              All your logins.
            </Link>
            The agents made this account for you. Change the password on the site once you&apos;ve submitted, if you like.
          </dd>
        </dl>
      ) : null}
    </div>
  );
}
