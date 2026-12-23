// a stand-in for Ivyward's server, for the practice form: it answers the form engine from a made-up student's details with
// the same rules the real one uses (lib/runner-map), and keeps everything in memory. see school.ts for its two uses
import type { FillSheet } from "@/lib/fillsheet";
import { buildPassword, DEFAULT_POLICY, type PasswordPolicy } from "@/lib/password-policy";
import { type Fill, mapByRules, type PageField, resolve } from "@/lib/runner-map";
import type { School } from "./school";

export const SHEET: FillSheet = {
  application_id: "7b0a3f52-0000-4000-8000-000000000001",
  school: "Halden Technical University",
  program: "MSc Data Engineering",
  portal_url: null,
  attested: true,
  fields: {
    full_name: "Ada Chiamaka Okafor", first_name: "Ada", middle_name: "Chiamaka", last_name: "Okafor", email: "ada@example.com", phone: "+234 803 555 0142", date_of_birth: "1994-03-14",
    dob_year: "1994", dob_month: "03", dob_day: "14", citizenship: "Nigeria", country: "Nigeria", city: "Lagos", edu1_institution: "University of Ibadan", edu1_degree: "Bachelor's degree", degree: "Bachelor's degree", institution: "University of Ibadan",
    entry_term: "fall-2027", entry_season: "Fall", entry_year: "2027",
  },
  essays: [],
  files: [
    { key: "transcript", label: "Transcript", filename: "Transcript.pdf", url: "/api/runner/file?application=a&document=t" },
    { key: "cv", label: "CV", filename: "Ada-Okafor-CV.pdf", url: "/api/runner/file?application=a&document=c" },
  ],
  missing: [],
} as unknown as FillSheet;

export interface Ivyward {
  api(path: string, o?: { method?: string; body?: unknown }): { status: number; body: unknown };
  file(path: string): { name: string; mime: string; text: string };
  sent: { path: string; op: string; text: string }[];
  outcome: { kind: string; reason?: string; note?: string } | null;
  notes: string[];
  codeArrives: boolean; // the emailed code reaches the student's connected inbox
  drop: number; // answers to lose, as a phone on a train does
}
export function demoIvyward(site: School, address: () => string, over: Partial<{ start: object; codeArrives: boolean; toCloud: boolean }> = {}): Ivyward {
  const questions = new Map<string, { id: string; question: string; options: string[] }>();
  const answers = new Map<string, string>();
  let login: { login_email: string; password: string; status?: string } | null = null;
  const sheet = (): FillSheet => ({ ...SHEET, answers: [...answers].map(([question], i) => ({ key: `answer:${i}`, question })), fields: { ...SHEET.fields, ...Object.fromEntries([...answers].map(([, v], i) => [`answer:${i}`, v])) } }) as FillSheet;
  const me: Ivyward = {
    sent: [], outcome: null, notes: [], codeArrives: over.codeArrives ?? false, drop: 0,
    file: (path) => ({ name: /document=t/.test(path) ? "Transcript.pdf" : "Ada-Okafor-CV.pdf", mime: "application/pdf", text: "%PDF-1.4 " + "x".repeat(40_000) }),
    api: (path, o) => {
      const b = (o?.body ?? {}) as Record<string, unknown> & { op?: string };
      me.sent.push({ path, op: b.op ?? "", text: JSON.stringify(o?.body ?? null) });
      if (me.drop > 0) {
        me.drop--;
        return { status: 0, body: { error: "offline" } };
      }
      const ok = (body: unknown) => ({ status: 200, body });
      if (path === "/api/runner/tasks") return ok({ tasks: [{ id: SHEET.application_id, mode: "phone" }] });
      if (path.startsWith("/api/runner/sheet")) return ok(sheet());
      if (path === "/api/runner/check") return ok({ allowed: true, reason: "ok" });
      if (path === "/api/runner/map") {
        const { fills, unresolved } = mapByRules(b.fields as PageField[], sheet());
        return ok({ fills: [...fills, ...unresolved.map((f) => ({ id: f.id, action: "ask", reason: "not in your profile" }) as unknown as Fill)] });
      }
      if (path.startsWith("/api/runner/panel")) {
        if (!o?.method || o.method === "GET") return ok({ questions: [...questions.values()] });
        if (b.op === "answer") {
          const q = questions.get(b.id as string);
          if (q && b.answer) answers.set(q.question, String(b.answer));
          questions.delete(b.id as string);
        }
        return ok({ ok: true });
      }
      if (path !== "/api/runner/engine") return { status: 404, body: { error: "not found" } };
      switch (b.op) {
        case "start":
          return ok({ state: { steps: 0 }, url: `${address()}/`, portalUrl: `${address()}/`, canReadMail: true, level: "masters", known: Object.keys(SHEET.fields), accountEmail: SHEET.fields.email, school: "Halden", routes: {}, ...(over.start ?? {}) });
        case "login_get":
          return ok({ login });
        case "login_create":
          login = { login_email: b.email as string, password: buildPassword((b.policy as PasswordPolicy | null) ?? DEFAULT_POLICY, (n) => Math.floor(Math.random() * n)), status: "created" };
          return ok({ login });
        case "verification":
          return ok({ found: me.codeArrives ? { code: site.code, link: null } : null });
        case "fill_key":
          return ok({ fill: resolve(b.field as PageField, b.key as string, sheet()) });
        case "decide":
          return ok({ fills: [] });
        case "navigate":
          return ok({ action: null });
        case "review_submit":
          return ok({ review: { ok: true, problems: [] } });
        case "progress":
          me.notes.push(b.note as string);
          return ok({ ok: true });
        case "to_cloud":
          return ok({ ok: !!over.toCloud });
        case "finish": {
          me.outcome = b.outcome as Ivyward["outcome"];
          const st = b.state as { questions?: { label: string; options?: string[] }[] };
          if (me.outcome?.reason === "question") for (const q of st.questions ?? []) questions.set(q.label, { id: q.label, question: q.label, options: q.options ?? [] });
          return ok({ ok: true, note: me.outcome?.note });
        }
        default:
          return ok({ ok: true });
      }
    },
  };
  return me;
}
