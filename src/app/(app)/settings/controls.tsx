"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, CircleCheck, Mail, Puzzle, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { CAPABILITY_LABEL, MODE_LABEL, USER_SETTABLE } from "@/lib/dial";
import type { GrantMode } from "@/lib/policy";
import { Button, ButtonLink } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { ConfirmDelete } from "@/components/ui/confirm-delete";

async function post(url: string, body?: Record<string, unknown>, method = "POST") {
  const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "Something went wrong");
  return json;
}

export function Dial({ grants }: { grants: { capability: string; mode: GrantMode; undo_seconds: number }[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const order = Object.keys(CAPABILITY_LABEL);
  // the always-you steps after an admission have no grant row (lib/policy decides them before any grant): shown so
  // the applicant sees every line the agents can't cross
  const always = ["decide.offer", "email.personal", "travel.book"].filter((c) => !grants.some((g) => g.capability === c)).map((capability) => ({ capability, mode: "approve" as GrantMode, undo_seconds: 0 }));
  const sorted = [...grants, ...always].sort((a, b) => order.indexOf(a.capability) - order.indexOf(b.capability));
  return (
    <ul className="divide-y divide-line">
      {sorted.map((g) => {
        const label = CAPABILITY_LABEL[g.capability] ?? { name: g.capability, help: "" };
        const options = USER_SETTABLE[g.capability];
        return (
          <li key={g.capability} className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-medium">{label.name}</p>
              <p className="text-xs text-muted">{label.help}</p>
            </div>
            {options ? (
              <Select
                value={g.mode}
                disabled={busy === g.capability}
                aria-label={label.name}
                className="sm:w-52"
                onChange={async (e) => {
                  setBusy(g.capability);
                  try {
                    await post("/api/controls", { action: "set_grant", capability: g.capability, mode: e.target.value });
                    toast.success(`${label.name}: ${MODE_LABEL[e.target.value as GrantMode].toLowerCase()}`);
                  } catch (x) {
                    toast.error(x instanceof Error ? x.message : "Couldn't change it");
                  }
                  setBusy(null);
                  router.refresh();
                }}
              >
                {options.map((m) => (
                  <option key={m} value={m}>
                    {MODE_LABEL[m]}
                    {m === "auto_undo" && g.undo_seconds ? ` (${g.undo_seconds / 60} min)` : ""}
                  </option>
                ))}
              </Select>
            ) : (
              <span className="text-sm text-muted">Always asks you</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function FeeEnvelope({ usd }: { usd: number }) {
  const [v, setV] = useState(String(usd));
  const [saving, setSaving] = useState(false);
  const router = useRouter();
  return (
    <form
      className="space-y-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
          await post("/api/controls", { action: "set_fee_envelope", usd: Number(v || 0) });
          toast.success("Fee limit saved");
        } catch (x) {
          toast.error(x instanceof Error ? x.message : "Couldn't save");
        }
        setSaving(false);
        router.refresh();
      }}
    >
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span>Agents may pay up to</span>
        <span className="flex h-10 items-center rounded-lg border border-line bg-surface px-3 focus-within:border-focus">
          <span className="text-muted">$</span>
          <input inputMode="numeric" aria-label="Fee limit in dollars" value={v} onChange={(e) => setV(e.target.value.replace(/\D/g, ""))} className="w-16 bg-transparent pl-1 outline-none tabular" />
        </span>
        <span>in fees in total without asking.</span>
        <Button type="submit" variant="secondary" disabled={saving || Number(v || 0) === usd}>
          {saving ? "Saving…" : "Save"}
        </Button>
      </div>
      <p className="text-xs text-muted">With $0, the agents stop at every payment page and ask you to pay.</p>
    </form>
  );
}

export function DigestToggle({ enabled }: { enabled: boolean }) {
  const [on, setOn] = useState(enabled);
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4">
      <span>
        <span className="block text-sm font-medium">Daily note at 7am and a weekly report on Mondays</span>
        <span className="block text-xs text-muted">On your home page and by email. Reminders and urgent notices still come through.</span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        onClick={async () => {
          const next = !on;
          setOn(next);
          try {
            await post("/api/controls", { action: "set_digest", enabled: next });
            toast.success(next ? "Digest on" : "Digest off");
          } catch {
            setOn(!next);
            toast.error("Couldn't change it");
          }
        }}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${on ? "bg-neutral-900 dark:bg-go" : "bg-neutral-300 dark:bg-neutral-700"}`}
      >
        <span className={`absolute left-0 top-0.5 size-5 rounded-full bg-white shadow transition-transform ${on ? "translate-x-[22px]" : "translate-x-0.5"}`} />
      </button>
    </label>
  );
}

// news from Ivyward (new features, the scholarship channel): off with the link in any of those emails, or here
export function NewsToggle({ enabled }: { enabled: boolean }) {
  const [on, setOn] = useState(enabled);
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4">
      <span>
        <span className="block text-sm font-medium">News from Ivyward</span>
        <span className="block text-xs text-muted">A short email when something new can help your applications. A few a month at most.</span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        onClick={async () => {
          const next = !on;
          setOn(next);
          try {
            await post("/api/controls", { action: "set_news", enabled: next });
            toast.success(next ? "News emails on" : "News emails off");
          } catch {
            setOn(!next);
            toast.error("Couldn't change it");
          }
        }}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${on ? "bg-neutral-900 dark:bg-go" : "bg-neutral-300 dark:bg-neutral-700"}`}
      >
        <span className={`absolute left-0 top-0.5 size-5 rounded-full bg-white shadow transition-transform ${on ? "translate-x-[22px]" : "translate-x-0.5"}`} />
      </button>
    </label>
  );
}

export function MailCard({
  available,
  email,
  status,
  error,
  notice,
  via,
  signedInAs,
  portalEmails = [],
}: {
  available: boolean;
  email: string | null;
  status: string | null;
  error: string | null;
  notice: string | null;
  via?: "composio" | "google";
  signedInAs?: string | null;
  portalEmails?: string[];
}) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const NOTICE: Record<string, [string, "go" | "stop"]> = {
    connected: ["Gmail connected. Approved emails send from your address, and replies from schools appear on your home page.", "go"],
    declined: ["You cancelled on Google's screen, so nothing was connected.", "stop"],
    scope: ["Google didn't grant the Gmail permissions. Try again and allow each one.", "stop"],
    expired: ["That link expired. Try again.", "stop"],
    error: ["Couldn't connect Gmail. Try again.", "stop"],
    unavailable: ["Gmail isn't switched on for this app yet.", "stop"],
    down: ["Connecting Gmail isn't working on our side right now. We've been alerted; please try again later.", "stop"],
  };
  const n = notice ? NOTICE[notice] : null;
  // the portals send codes to the email the agents signed up with: that's the inbox to connect
  const wanted = portalEmails[0] ?? null;
  const mismatch = !!(email && wanted && !portalEmails.includes(email.toLowerCase()));
  return (
    <div className="space-y-4">
      {n && <p className={`rounded-lg border px-3.5 py-2.5 text-sm ${n[1] === "go" ? "border-go/40 bg-go/8" : "border-stop/40 bg-stop/8"}`}>{n[0]}</p>}
      {(signedInAs || wanted) && (
        <dl className="grid gap-1 rounded-lg border border-line px-3.5 py-2.5 text-xs sm:grid-cols-[auto_1fr] sm:gap-x-3">
          {signedInAs && (
            <>
              <dt className="text-muted">Signed in to Ivyward as</dt>
              <dd className="truncate font-medium">{signedInAs}</dd>
            </>
          )}
          {wanted && (
            <>
              <dt className="text-muted">Your application accounts use</dt>
              <dd className="truncate font-medium">{portalEmails.join(", ")}</dd>
            </>
          )}
        </dl>
      )}
      {mismatch && (
        <p className="rounded-lg border border-signal/40 bg-signal/8 px-3.5 py-2.5 text-sm">
          The connected Gmail ({email}) isn&apos;t the inbox your application accounts use. Schools send codes and reset links to {wanted}, so connect that one instead: disconnect, then connect again and pick {wanted} on Google&apos;s screen.
        </p>
      )}
      {!available ? (
        <p className="text-sm text-muted">Sending from the app isn&apos;t switched on yet. Until then, drafts open in your own email app.</p>
      ) : email ? (
        <>
          <div className="flex items-center gap-3">
            <span className={`grid size-10 place-items-center rounded-full ${status === "active" ? "bg-go/10 text-go" : "bg-stop/10 text-stop"}`}>
              {status === "active" ? <CircleCheck className="size-5" aria-hidden /> : <TriangleAlert className="size-5" aria-hidden />}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{email}</span>
              <span className={`block text-xs ${status === "active" ? "text-muted" : "text-stop"}`}>{status === "active" ? "Connected" : error ?? "Needs reconnecting"}</span>
            </span>
          </div>
          <p className="text-sm text-muted">
            The agents send approved emails as you, read the codes schools send when they create your accounts, and sort replies from your schools. They never delete or change anything in your inbox.
          </p>
          <div className="flex gap-2">
            {status !== "active" && <ButtonLink href="/api/mail/connect">Reconnect Gmail</ButtonLink>}
            <Button
              variant="ghost"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await post("/api/mail/disconnect").catch(() => {});
                toast.success("Gmail disconnected");
                setBusy(false);
                router.refresh();
              }}
            >
              Disconnect
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm">
            Connect Gmail so approved emails go out from your own address, the agents can read the codes schools send when they create your accounts, and replies from your schools land on your home page.
          </p>
          <p className="text-xs text-muted">They never delete or change anything in your inbox.</p>
          {wanted && <p className="text-sm">On Google&apos;s screen, choose <span className="font-medium">{wanted}</span>: that&apos;s where your schools send codes and reset links. Leave every permission ticked.</p>}
          {via === "composio" && (
            <p className="rounded-lg border border-line bg-surface px-3 py-2 text-xs leading-relaxed text-muted">
              Google will ask you to allow <span className="font-medium text-foreground">Composio</span>. That&apos;s the service Ivyward uses to connect to Gmail securely, so Google shows its name instead of ours. Ivyward only uses your Gmail for your applications, and you can disconnect it here at any time.
            </p>
          )}
          <ButtonLink href="/api/mail/connect" variant="signal">
            <Mail className="size-4" aria-hidden /> Connect Gmail
          </ButtonLink>
        </>
      )}
    </div>
  );
}

export function RunnerCard({ tokens }: { tokens: { id: string; label: string | null; created_at: string; last_used_at: string | null }[] }) {
  const router = useRouter();
  return (
    <details className="group rounded-3xl border border-line bg-surface shadow-card">
      <summary className="flex cursor-pointer select-none items-center gap-3 px-5 py-4">
        <Puzzle className="size-4 shrink-0 text-muted" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">Your Chrome</span>
          <span className="block text-xs text-muted">{tokens.length ? "Connected" : "For application forms that block cloud browsers"}</span>
        </span>
      </summary>
      <div className="space-y-4 border-t border-line px-5 py-4 text-sm">
        <p>When an application form won&apos;t let the cloud browser in, the agents finish that application in a background tab of your own Chrome. Set it up once.</p>
        <ButtonLink href="/connect-chrome" size="sm" variant="secondary">
          {tokens.length ? "Connect another browser" : "Connect Chrome"}
        </ButtonLink>
        {tokens.length ? (
          <ul className="divide-y divide-line rounded-lg border border-line">
            {tokens.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-2 px-3 py-2">
                <span className="text-muted">
                  {t.label ?? "Key"}, created {new Date(t.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}. {t.last_used_at ? `Last used ${new Date(t.last_used_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}` : "Not used yet"}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-stop"
                  onClick={async () => {
                    await post(`/api/runner/token?id=${t.id}`, undefined, "DELETE").catch(() => {});
                    toast.success("Key revoked");
                    router.refresh();
                  }}
                >
                  Revoke
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </details>
  );
}

export function DeleteAccount({ email }: { email: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-stop/25 bg-stop/[0.03] px-5 py-4">
      <div className="min-w-0">
        <p className="font-medium">Delete your account</p>
        <p className="mt-0.5 text-[13.5px] text-muted">Removes {email} and everything Ivyward holds for you.</p>
      </div>
      <ConfirmDelete
        title="Delete your Ivyward account?"
        lines={[
          "Your profile, documents and every uploaded file",
          "All applications, essays, briefs and fee and funding plans",
          "School logins the agents saved, and your Gmail connection",
          "Applications already sent to schools stay with those schools",
        ]}
        word="delete my account"
        action="Delete account"
        trigger={
          <Button variant="danger" size="sm">
            Delete account
          </Button>
        }
        onConfirm={async () => {
          const r = await fetch("/api/account", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ confirm: "delete my account" }) });
          if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "Couldn't delete the account");
          window.location.assign("/?deleted=1");
        }}
      />
    </div>
  );
}

export function CalendarCard({ available, connected, notice }: { available: boolean; connected: boolean; notice: string | null }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const NOTICE: Record<string, [string, "go" | "stop"]> = {
    connected: ["Google Calendar connected. Ivyward is adding your deadlines and school events now.", "go"],
    declined: ["You cancelled on Google's screen, so nothing was connected.", "stop"],
    expired: ["That link expired. Try again.", "stop"],
    error: ["Couldn't connect Google Calendar. Try again.", "stop"],
    unavailable: ["Google Calendar isn't switched on for this app yet.", "stop"],
  };
  const n = notice ? NOTICE[notice] : null;
  return (
    <div className="space-y-4">
      {n && <p className={`rounded-lg border px-3.5 py-2.5 text-sm ${n[1] === "go" ? "border-go/40 bg-go/8" : "border-stop/40 bg-stop/8"}`}>{n[0]}</p>}
      {connected ? (
        <>
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-full bg-go/10 text-go">
              <CircleCheck className="size-5" aria-hidden />
            </span>
            <span className="text-sm font-medium">Google Calendar connected</span>
          </div>
          <p className="text-sm text-muted">Your application deadlines, and the webinars, open days and interviews your schools email you about, are on your main calendar with reminders. Each one opens the application in Ivyward. Ivyward only changes events it added, never your own, and what it added stays if you disconnect.</p>
          <Button
            variant="ghost"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await post("/api/calendar/disconnect").catch(() => {});
              toast.success("Google Calendar disconnected");
              setBusy(false);
              router.refresh();
            }}
          >
            Disconnect
          </Button>
        </>
      ) : (
        <>
          <p className="text-sm">Connect Google Calendar and Ivyward adds every application deadline on your list, plus the webinars, open days and interviews your schools email you about, with reminders a week, two days and a day before. Each one opens the application in Ivyward. Without it, school events arrive as email invites and deadlines stay in Ivyward.</p>
          {available ? (
            <ButtonLink href="/api/calendar/connect" variant="secondary">
              <CalendarDays className="size-4" aria-hidden /> Connect Google Calendar
            </ButtonLink>
          ) : (
            <p className="text-xs text-muted">Direct connection isn&apos;t switched on yet, so invites come by email.</p>
          )}
        </>
      )}
    </div>
  );
}

type WaState = { status: "off" | "pending" | "active" | "stopped"; code?: string; link?: string; phone?: string };

// WhatsApp updates: they tick the consent, then send a code from their own WhatsApp to Ivyward's number, which links
// it. after that: one message when an application needs them, and their replies go to Ivyward AI
export function WhatsAppCard({ initial }: { initial: WaState }) {
  const [s, setS] = useState<WaState>(initial);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  async function act(action: "on" | "off") {
    setBusy(true);
    try {
      const next = (await post("/api/whatsapp", { action, consent: action === "on" ? agree : undefined })) as WaState;
      setS(next);
      if (action === "off") toast.success("WhatsApp updates off");
      else if (next.status === "active") toast.success("WhatsApp updates on");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function check() {
    setBusy(true);
    try {
      const next = (await post("/api/whatsapp", undefined, "GET")) as WaState;
      setS(next);
      if (next.status === "active") toast.success("Linked. WhatsApp updates are on");
      else toast("Not linked yet. Send the code, then check again.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (s.status === "active")
    return (
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <span>
          <span className="block text-sm font-medium">On, to {s.phone}</span>
          <span className="block text-xs text-muted">One message when an application needs you, at most once a week unless a deadline is close. Reply to ask Ivyward AI anything.</span>
        </span>
        <Button variant="secondary" size="sm" disabled={busy} onClick={() => act("off")}>
          Turn off
        </Button>
      </div>
    );

  if (s.status === "pending")
    return (
      <div className="space-y-3">
        <p className="text-sm">
          Send this code to Ivyward on WhatsApp to link your number: <span className="font-mono font-semibold tracking-wide">{s.code}</span>
        </p>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href={s.link!} external size="sm">
            Open WhatsApp
          </ButtonLink>
          <Button variant="secondary" size="sm" disabled={busy} onClick={check}>
            I&apos;ve sent it
          </Button>
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => act("off")}>
            Cancel
          </Button>
        </div>
        <p className="text-xs text-muted">On a computer? Message +234 911 031 2103 on WhatsApp with the code.</p>
      </div>
    );

  return (
    <div className="space-y-3">
      <span className="block text-sm font-medium">Get updates on WhatsApp</span>
      <span className="block text-xs text-muted">One message when an application needs you: a form to sign, a document a school asks for, a deadline close by. You can reply to ask Ivyward AI.</span>
      <label className="flex cursor-pointer items-start gap-2.5 text-sm">
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 size-4 accent-current" />
        <span>I agree to get messages from Ivyward on WhatsApp about my applications. I can stop them any time by replying STOP.</span>
      </label>
      <Button size="sm" disabled={!agree || busy} onClick={() => act("on")}>
        {s.status === "stopped" && s.phone ? "Turn back on" : "Turn on WhatsApp updates"}
      </Button>
    </div>
  );
}
