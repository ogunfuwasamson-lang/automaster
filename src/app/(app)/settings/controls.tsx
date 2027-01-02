"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Lock, Mail, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { CAPABILITY_LABEL, MODE_LABEL, USER_SETTABLE } from "@/lib/dial";
import type { GrantMode } from "@/lib/policy";
import { Button, ButtonLink } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { Notice } from "@/components/ui/page";
import { Glyph, softClass } from "@/components/ui/soft";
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
  const mine = [...grants].filter((g) => USER_SETTABLE[g.capability]).sort((a, b) => order.indexOf(a.capability) - order.indexOf(b.capability));
  // the lines the agents can't cross, with or without a grant row (lib/policy decides them before any grant)
  const always = order.filter((c) => !USER_SETTABLE[c]);
  return (
    <div>
      <ul>
        {mine.map((g, n) => {
          const label = CAPABILITY_LABEL[g.capability] ?? { name: g.capability, help: "" };
          return (
            <li key={g.capability} className={`flex flex-col gap-2.5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6 ${n ? "border-t border-line" : "pt-0"}`}>
              <div className="min-w-0">
                <p className="text-[16.5px] font-semibold leading-[1.25]">{label.name}</p>
                <p className="mt-0.5 text-[15px] leading-[1.35] text-muted">{label.help}</p>
              </div>
              <Select
                value={g.mode}
                disabled={busy === g.capability}
                aria-label={label.name}
                className="sm:w-56 sm:shrink-0"
                onChange={async (e) => {
                  setBusy(g.capability);
                  try {
                    await post("/api/controls", { action: "set_grant", capability: g.capability, mode: e.target.value });
                    toast.success("Saved");
                  } catch (x) {
                    toast.error(x instanceof Error ? x.message : "Couldn't change it");
                  }
                  setBusy(null);
                  router.refresh();
                }}
              >
                {USER_SETTABLE[g.capability].map((m) => (
                  <option key={m} value={m}>
                    {MODE_LABEL[m]}
                    {m === "auto_undo" && g.undo_seconds ? ` (${g.undo_seconds / 60} min)` : ""}
                  </option>
                ))}
              </Select>
            </li>
          );
        })}
      </ul>
      <h3 className="mt-6 text-[19px] font-[650]">Always you</h3>
      <ul className="mt-2 grid gap-x-8 gap-y-2.5 sm:grid-cols-2">
        {always.map((c) => (
          <li key={c} className="flex items-center gap-3 text-[16px] leading-[1.35]">
            <Lock className="size-[17px] shrink-0 text-muted" aria-hidden />
            {CAPABILITY_LABEL[c].name}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function FeeEnvelope({ usd }: { usd: number }) {
  const [v, setV] = useState(String(usd));
  const [saving, setSaving] = useState(false);
  const router = useRouter();
  const now = Number(v || 0);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
          await post("/api/controls", { action: "set_fee_envelope", usd: now });
          toast.success("Saved");
        } catch (x) {
          toast.error(x instanceof Error ? x.message : "Couldn't save");
        }
        setSaving(false);
        router.refresh();
      }}
    >
      <label className="flex items-baseline rounded-[26px] bg-soft px-6 py-5 font-serif text-[56px] leading-none focus-within:shadow-[inset_0_0_0_2px_var(--foreground)]">
        <span aria-hidden>$</span>
        <input inputMode="numeric" aria-label="The most your agents may pay, in dollars" value={v} onChange={(e) => setV(e.target.value.replace(/\D/g, "").slice(0, 5))} className="w-full min-w-0 bg-transparent pl-1 outline-none tabular" />
      </label>
      <p className="mt-3 text-[16px] leading-[1.45] text-muted">{now ? `They pay schools' application fees up to $${now.toLocaleString("en-US")} in all, and ask you past that.` : "At $0 they stop at every payment page, and you pay."}</p>
      <Button type="submit" size="lg" className="mt-5 w-full" disabled={saving || now === usd}>
        {saving ? "Saving…" : "Save"}
      </Button>
    </form>
  );
}

const fact = "flex min-h-[58px] items-center justify-between gap-4 border-t border-soft-line py-3 first:border-t-0";
const Fact = ({ k, v }: { k: string; v: string }) => (
  <div className={fact}>
    <dt className="text-[15.5px] text-muted">{k}</dt>
    <dd className="min-w-0 text-right text-[16px] font-medium [overflow-wrap:anywhere]">{v}</dd>
  </div>
);

export function MailCard({ available, email, status, error, via, signedInAs, portalEmails = [] }: { available: boolean; email: string | null; status: string | null; error: string | null; via?: "composio" | "google"; signedInAs?: string | null; portalEmails?: string[] }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  // the schools' sites send codes to the email the agents signed up with: that's the inbox to connect
  const wanted = portalEmails[0] ?? null;
  const mismatch = !!(email && wanted && !portalEmails.includes(email.toLowerCase()));
  return (
    <div className="space-y-5 text-[16px] leading-[1.45]">
      {mismatch && (
        <Notice>
          This isn&apos;t the inbox your schools write to. They send codes and links to <span className="font-semibold">{wanted}</span>. Disconnect this one, connect again, and choose that address.
        </Notice>
      )}
      {(email || signedInAs || wanted) && (
        <dl className={`${softClass} px-5`}>
          {email && <Fact k="Gmail" v={email} />}
          {signedInAs && <Fact k="You sign in with" v={signedInAs} />}
          {wanted && <Fact k="Your schools have" v={portalEmails.join(", ")} />}
        </dl>
      )}
      {!available ? (
        <p className="text-muted">Sending from Ivyward isn&apos;t switched on yet. Until then, drafts open in your own email.</p>
      ) : email ? (
        <>
          {status !== "active" && <p className="font-semibold text-stop">{error ?? "It needs connecting again."}</p>}
          <p className="text-muted">Your agents send the emails you approve, read the codes schools send, and sort the replies. They never delete or change anything in your inbox.</p>
          <div className="flex flex-wrap gap-2">
            {status !== "active" && (
              <ButtonLink href="/api/mail/connect" size="lg">
                Connect it again
              </ButtonLink>
            )}
            <Button
              variant="secondary"
              size="lg"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await post("/api/mail/disconnect").catch(() => {});
                toast.success("Gmail is disconnected");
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
          <p>Emails you approve go out from your own address, and schools&apos; replies land in Messages. Your agents never delete or change anything in your inbox.</p>
          {wanted && (
            <p>
              On Google&apos;s screen, choose <span className="font-semibold">{wanted}</span>, and leave every permission ticked.
            </p>
          )}
          {via === "composio" && (
            <p className="text-muted">
              Google shows the name <span className="font-semibold text-foreground">Composio</span>. That&apos;s the service Ivyward uses to connect Gmail safely.
            </p>
          )}
          <ButtonLink href="/api/mail/connect" size="lg" className="w-full">
            <Mail className="size-5" aria-hidden /> Connect Gmail
          </ButtonLink>
        </>
      )}
    </div>
  );
}

export function RunnerCard({ tokens }: { tokens: { id: string; label: string | null; created_at: string; last_used_at: string | null }[] }) {
  const router = useRouter();
  const on = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return (
    <div className="space-y-5">
      {tokens.length ? (
        <ul className={`${softClass} px-5`}>
          {tokens.map((t) => (
            <li key={t.id} className={fact}>
              <span className="min-w-0">
                <span className="block text-[16px] font-semibold">{t.label && t.label !== "chrome" ? t.label : "Chrome"}</span>
                <span className="block text-[15px] text-muted">{t.last_used_at ? `Last used ${on(t.last_used_at)}` : `Added ${on(t.created_at)}, not used yet`}</span>
              </span>
              <Button
                variant="ghost"
                className="!text-stop"
                onClick={async () => {
                  await post(`/api/runner/token?id=${t.id}`, undefined, "DELETE").catch(() => {});
                  toast.success("Removed");
                  router.refresh();
                }}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      <ButtonLink href="/connect-chrome" size="lg" variant={tokens.length ? "secondary" : "primary"} className="w-full">
        {tokens.length ? "Add another computer" : "Add Ivyward to Chrome"}
      </ButtonLink>
    </div>
  );
}

// its row: the dialog asks them to type the words first
export function DeleteAccount({ email }: { email: string }) {
  return (
    <ConfirmDelete
      title="Delete your account?"
      lines={["Your profile, papers and every uploaded file", "Your applications, essays and plans", "School logins, and the link to your Gmail", `Applications already sent stay with those schools. Everything else held for ${email} goes`]}
      word="delete my account"
      action="Delete account"
      trigger={
        <button type="button" className="flex min-h-[60px] w-full items-center gap-3.5 text-left text-[16.5px] font-semibold text-stop underline-offset-4 hover:underline">
          <Glyph icon={Trash2} colour="red" />
          Delete your account
        </button>
      }
      onConfirm={async () => {
        const r = await fetch("/api/account", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ confirm: "delete my account" }) });
        if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "Couldn't delete the account");
        window.location.assign("/?deleted=1");
      }}
    />
  );
}

export function CalendarCard({ available, connected }: { available: boolean; connected: boolean }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <div className="space-y-5 text-[16px] leading-[1.45]">
      <ul className="space-y-2.5">
        {["Every closing date on your list, with reminders a week, two days and a day before.", "Webinars, open days and interviews your schools email you about.", "Ivyward only changes the events it added, never your own."].map((x) => (
          <li key={x} className="flex gap-3">
            <span className="mt-[9px] size-1.5 shrink-0 rounded-full bg-muted" aria-hidden />
            {x}
          </li>
        ))}
      </ul>
      {connected ? (
        <Button
          variant="secondary"
          size="lg"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await post("/api/calendar/disconnect").catch(() => {});
            toast.success("Google Calendar is disconnected");
            setBusy(false);
            router.refresh();
          }}
        >
          Disconnect
        </Button>
      ) : available ? (
        <ButtonLink href="/api/calendar/connect" size="lg" className="w-full">
          <CalendarDays className="size-5" aria-hidden /> Connect Google Calendar
        </ButtonLink>
      ) : (
        <p className="text-muted">It isn&apos;t switched on yet, so invites come by email.</p>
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
      if (action === "off") toast.success("WhatsApp is off");
      else if (next.status === "active") toast.success("WhatsApp is on");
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
      if (next.status === "active") toast.success("WhatsApp is linked");
      else toast("Not linked yet. Send the code, then check again.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (s.status === "active")
    return (
      <div className="space-y-5 text-[16px] leading-[1.45]">
        <dl className={`${softClass} px-5`}>
          <Fact k="Your number" v={s.phone ?? "Linked"} />
        </dl>
        <p className="text-muted">One message when an application needs you, at most once a week unless a date is close. Reply to ask Ivyward anything.</p>
        <Button variant="secondary" size="lg" disabled={busy} onClick={() => act("off")}>
          Turn off
        </Button>
      </div>
    );

  if (s.status === "pending")
    return (
      <div className="space-y-5 text-[16px] leading-[1.45]">
        <p>Send this code to Ivyward on WhatsApp.</p>
        <p className="rounded-[26px] bg-soft py-6 text-center font-serif text-[44px] leading-none tracking-[0.06em]">{s.code}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <ButtonLink href={s.link!} external size="lg">
            Open WhatsApp
          </ButtonLink>
          <Button variant="secondary" size="lg" disabled={busy} onClick={check}>
            I&apos;ve sent it
          </Button>
        </div>
        <p className="text-muted">On a computer? Send the code to +234 911 031 2103.</p>
        <Button variant="ghost" disabled={busy} onClick={() => act("off")}>
          Cancel
        </Button>
      </div>
    );

  return (
    <div className="space-y-5 text-[16px] leading-[1.45]">
      <p>One message when an application needs you: something to sign, a paper a school wants, a date coming close. You can reply to ask Ivyward anything.</p>
      <label className="flex cursor-pointer items-start gap-3.5 rounded-[22px] bg-soft p-4">
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 size-6 shrink-0 accent-current" />
        <span>I agree to get messages from Ivyward on WhatsApp about my applications. I can stop them any time by replying STOP.</span>
      </label>
      <Button size="lg" className="w-full" disabled={!agree || busy} onClick={() => act("on")}>
        {s.status === "stopped" && s.phone ? "Turn it back on" : "Link WhatsApp"}
      </Button>
    </div>
  );
}
