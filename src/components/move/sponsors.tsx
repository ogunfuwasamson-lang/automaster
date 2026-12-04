"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import type { SponsorIdea, SponsorRow } from "@/lib/move-types";

// asking people they've worked with for support (founder's idea, 4 dec 2026): who to ask, where each request
// stands, and adding someone. adding is the applicant's consent to contact that person; each email waits for them
const STATUS: Record<string, { label: string; tone: string }> = {
  new: { label: "Your agents are drafting the email", tone: "text-muted" },
  drafted: { label: "Draft ready: read it and send it", tone: "text-signal font-medium" },
  sent: { label: "Sent. Waiting for a reply", tone: "text-muted" },
  followed_up: { label: "Followed up once. Waiting for a reply", tone: "text-muted" },
  replied: { label: "Replied: read it in Messages", tone: "text-signal font-medium" },
  pledged: { label: "Pledged support", tone: "text-go font-medium" },
  declined: { label: "Said not this time", tone: "text-muted" },
  stopped: { label: "Stopped", tone: "text-muted" },
};
const REL: Record<SponsorRow["relationship"], string> = { manager: "Line manager", employer: "Employer (HR or a director)", former_boss: "Former boss or CEO", mentor: "Mentor", other: "Someone else" };

export function Sponsors({ rows, ideas, credits }: { rows: SponsorRow[]; ideas: SponsorIdea[]; credits: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(!rows.length);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ name: "", email: "", relationship: "manager" as SponsorRow["relationship"], organization: "", role: "", ask: "", consent: false });
  const set = (k: keyof typeof f, v: string | boolean) => setF((x) => ({ ...x, [k]: v }));

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await fetch("/api/sponsors", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "add", ...f, consent: f.consent || undefined }) });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return toast.error(json.error ?? "Couldn't add them");
    toast.success(`Added. Your agents are drafting the email to ${f.name.split(" ")[0]}.`);
    setF({ name: "", email: "", relationship: "manager", organization: "", role: "", ask: "", consent: false });
    setOpen(false);
    router.refresh();
  }
  async function remove(id: string) {
    const res = await fetch("/api/sponsors", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "remove", id }) });
    if (!res.ok) return toast.error("Couldn't remove them");
    toast.success("Removed");
    router.refresh();
  }

  return (
    <div className="space-y-4">
      {ideas.length > 0 && (
        <div className="rounded-2xl border border-line bg-background p-4">
          <p className="text-[13px] font-semibold">Who your agents suggest asking</p>
          <ul className="mt-2 space-y-2">
            {ideas.map((i) => (
              <li key={i.organization} className="text-[13.5px] leading-snug">
                <span className="font-medium">{i.organization}:</span> {i.who}. <span className="text-muted">{i.why}</span>{" "}
                {i.programme_url && (
                  <a href={i.programme_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 underline underline-offset-2">
                    Their programme <ExternalLink className="size-3" aria-hidden />
                  </a>
                )}{" "}
                <button type="button" className="font-medium text-brand underline underline-offset-2" onClick={() => { set("organization", i.organization); setOpen(true); }}>
                  Add someone there
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {rows.length > 0 && (
        <ul className="divide-y divide-dashed divide-line rounded-2xl border border-line">
          {rows.map((r) => {
            const s = STATUS[r.status] ?? STATUS.new;
            return (
              <li key={r.id} className="flex items-start gap-3 p-3.5">
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-semibold">
                    {r.name}
                    <span className="font-normal text-muted">
                      {" "}
                      · {REL[r.relationship]}
                      {r.organization ? `, ${r.organization}` : ""}
                    </span>
                  </span>
                  <span className={`mt-0.5 block text-[13px] ${s.tone}`}>
                    {r.status === "pledged" && r.pledge_usd ? `Pledged about $${r.pledge_usd.toLocaleString("en-US")}` : s.label}
                    {r.reply_summary ? `: ${r.reply_summary}` : ""}
                  </span>
                  {(r.status === "drafted" || r.status === "replied") && r.message_id && (
                    <Link href={`/messages?m=${r.message_id}`} className="mt-1 inline-block text-[13px] font-medium underline underline-offset-4">
                      {r.status === "drafted" ? "Read and send" : "Read the reply"}
                    </Link>
                  )}
                </span>
                {["new", "drafted"].includes(r.status) && (
                  <button type="button" aria-label={`Remove ${r.name}`} className="rounded-md p-1.5 text-muted hover:bg-neutral-100 hover:text-foreground dark:hover:bg-neutral-800" onClick={() => remove(r.id)}>
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {open ? (
        <form onSubmit={add} className="space-y-3 rounded-2xl border border-line p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Their name">
              <Input value={f.name} onChange={(e) => set("name", e.target.value)} required minLength={2} />
            </Field>
            <Field label="Their email">
              <Input type="email" value={f.email} onChange={(e) => set("email", e.target.value)} required />
            </Field>
            <Field label="Who they are to you">
              <Select value={f.relationship} onChange={(e) => set("relationship", e.target.value)}>
                {Object.entries(REL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Company or organisation">
              <Input value={f.organization} onChange={(e) => set("organization", e.target.value)} />
            </Field>
          </div>
          <Field label="What would you like to ask for?" hint="Optional. Tuition support, study leave, a laptop, your flight, a reference letter. Leave it blank and your agents suggest what fits.">
            <Textarea rows={2} value={f.ask} onChange={(e) => set("ask", e.target.value)} />
          </Field>
          <label className="flex cursor-pointer items-start gap-3 text-[13px] leading-relaxed">
            <input type="checkbox" checked={f.consent} onChange={(e) => set("consent", e.target.checked)} className="mt-0.5 size-4 accent-[var(--color-foreground)]" />
            <span>I know this person, and I&apos;m happy for Ivyward to draft an email to them. I&apos;ll read it and send it from my own email; nothing goes without me.</span>
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" disabled={busy || !f.consent}>
              {busy ? "Adding…" : "Add and draft the email"}
            </Button>
            {rows.length > 0 && (
              <Button size="sm" variant="ghost" type="button" onClick={() => setOpen(false)}>
                Cancel
              </Button>
            )}
            <span className="text-[12px] text-muted">Each first email uses 1 credit when you send it ({credits} left). One gentle follow-up at most, free.</span>
          </div>
        </form>
      ) : (
        <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
          <UserPlus className="size-4" aria-hidden /> Add someone to ask
        </Button>
      )}
    </div>
  );
}
