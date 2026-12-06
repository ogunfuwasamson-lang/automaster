"use client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

type State = {
  phoneId: string;
  wabaId: string;
  env: { token: boolean; appSecret: boolean; verifyToken: boolean };
  contacts: { active: number; pending: number };
  sentThisWeek: number;
  funnel?: { hello: number; confirmed: number; done: number; started: number; voice: number };
  week?: { started: number; byKind: Record<string, number>; answered: number; steps: Record<string, number>; stops: number };
  meta: { number: Record<string, string>; templates: { name: string; status: string; category: string }[] | { error: string } } | null;
};

// staff: WhatsApp's setup, what Meta says about the number and templates, and the two API steps
export function WhatsAppPanel() {
  const [s, setS] = useState<State | null>(null);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const load = () => fetch("/api/admin/whatsapp").then((r) => r.json()).then(setS).catch(() => setS(null));
  useEffect(() => {
    load();
  }, []);
  async function act(body: Record<string, string>, done: string) {
    setBusy(body.action);
    try {
      const r = await fetch("/api/admin/whatsapp", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "Didn't work");
      const n = j.submitted ? Object.keys(j.submitted).length : null;
      toast.success(n === null ? done : n ? `${n} template${n === 1 ? "" : "s"} sent to Meta for review` : "Meta already has every template");
      setPin("");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }
  if (!s) return <p className="text-[13.5px] text-muted">Loading WhatsApp…</p>;
  const tick = (ok: boolean) => (ok ? "set" : "missing");
  const num = s.meta?.number ?? {};
  const templates = s.meta && Array.isArray(s.meta.templates) ? s.meta.templates : [];
  return (
    <section className="space-y-4 rounded-2xl border border-line p-5">
      <div>
        <h2 className="font-serif text-[20px]">WhatsApp</h2>
        <p className="mt-1 text-[13.5px] text-muted">
          Number id {s.phoneId}. {s.contacts.active} applicants linked, {s.contacts.pending} waiting to send their code, {s.sentThisWeek} updates sent in the last 7 days.
        </p>
        {s.funnel && (
          <p className="mt-1 text-[13.5px] text-muted">
            Started on WhatsApp, last 30 days: {s.funnel.hello} said hi, {s.funnel.confirmed} confirmed an email, {s.funnel.done} finished setup, {s.funnel.started} started an application there. {s.funnel.voice} voice notes sent.
          </p>
        )}
      </div>
      {s.week && <WeekNumbers w={s.week} />}
      <dl className="grid gap-x-6 gap-y-1 text-[13.5px] sm:grid-cols-2">
        <dt className="text-muted">Access token (WHATSAPP_TOKEN)</dt>
        <dd>{tick(s.env.token)}</dd>
        <dt className="text-muted">App secret (WHATSAPP_APP_SECRET)</dt>
        <dd>{tick(s.env.appSecret)}</dd>
        <dt className="text-muted">Webhook verify token (WHATSAPP_VERIFY_TOKEN)</dt>
        <dd>{tick(s.env.verifyToken)}</dd>
        {"verified_name" in num && (
          <>
            <dt className="text-muted">Display name</dt>
            <dd>
              {num.verified_name} ({(num.name_status ?? "").toLowerCase().replace(/_/g, " ")})
            </dd>
            <dt className="text-muted">Number</dt>
            <dd>
              {num.display_phone_number}: {(num.code_verification_status ?? "").toLowerCase()}, {(num.status ?? "").toLowerCase()}, quality {(num.quality_rating ?? "").toLowerCase()}
            </dd>
          </>
        )}
        {"error" in num && (
          <>
            <dt className="text-muted">Meta</dt>
            <dd className="text-stop">{num.error}</dd>
          </>
        )}
      </dl>
      {templates.length > 0 && (
        <ul className="divide-y divide-line rounded-xl border border-line text-[13.5px]">
          {templates.map((t) => (
            <li key={t.name} className="flex justify-between gap-3 px-4 py-2">
              <span className="font-medium">{t.name}</span>
              <span className={t.status === "APPROVED" ? "text-go" : t.status === "REJECTED" ? "text-stop" : "text-muted"}>
                {t.status.toLowerCase()}, {t.category.toLowerCase()}
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-end gap-3 border-t border-line pt-4">
        <label className="text-[13.5px]">
          <span className="block text-muted">Two-step PIN for the number (6 digits, you choose it)</span>
          <input value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="off" className="mt-1 w-32 rounded-lg border border-line bg-surface px-3 py-2 tracking-widest" />
        </label>
        <Button size="sm" disabled={pin.length !== 6 || !!busy || !s.env.token} onClick={() => act({ action: "register", pin }, "Number registered on the Cloud API")}>
          Register the number
        </Button>
        <Button size="sm" variant="secondary" disabled={!!busy || !s.env.token} onClick={() => act({ action: "subscribe" }, "Webhooks connected")}>
          Connect webhooks
        </Button>
        <Button size="sm" variant="secondary" disabled={!!busy || !s.env.token} onClick={() => act({ action: "templates" }, "Templates sent to Meta")}>
          Send new templates to Meta
        </Button>
      </div>
    </section>
  );
}

// the last 7 days of messages we started: how many of each, how many were answered within a day, what people did
// from the chat, and STOPs (founder's plan, 6 dec 2026)
function WeekNumbers({ w }: { w: NonNullable<State["week"]> }) {
  const share = w.started ? Math.round((w.answered / w.started) * 100) : 0;
  const kinds = Object.entries(w.byKind).sort((a, b) => b[1] - a[1]);
  const steps = Object.entries(w.steps).sort((a, b) => b[1] - a[1]);
  const total = steps.reduce((a, [, n]) => a + n, 0);
  return (
    <div className="grid gap-4 text-[13.5px] sm:grid-cols-2">
      <div>
        <h3 className="font-medium">Messages we started, last 7 days</h3>
        <p className="text-muted">
          {w.started} sent, {w.answered} answered within a day ({share}%), {w.stops} STOP{w.stops === 1 ? "" : "s"}.
        </p>
        {kinds.length > 0 && (
          <ul className="mt-1 space-y-0.5">
            {kinds.map(([k, n]) => (
              <li key={k} className="flex justify-between gap-3">
                <span>{k}</span>
                <span className="tabular-nums">{n}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <h3 className="font-medium">Steps done from the chat, last 7 days</h3>
        <p className="text-muted">{total} in all.</p>
        {steps.length > 0 && (
          <ul className="mt-1 space-y-0.5">
            {steps.map(([k, n]) => (
              <li key={k} className="flex justify-between gap-3">
                <span>{k}</span>
                <span className="tabular-nums">{n}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
