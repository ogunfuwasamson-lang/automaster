"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button, ButtonLink } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { softClass } from "@/components/ui/soft";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import type { SponsorIdea, SponsorRow } from "@/lib/move-types";

// asking people they've worked with for support (founder's idea, 4 dec 2026): who to ask, where each request
// stands, and adding someone. adding is the applicant's consent to contact that person; each email waits for them
const STATUS: Record<string, { label: string; tone: string }> = {
  new: { label: "Your agents are writing the email", tone: "text-muted" },
  drafted: { label: "The email is ready for you to read", tone: "font-semibold text-signal" },
  sent: { label: "Sent. Waiting for a reply", tone: "text-muted" },
  followed_up: { label: "Followed up once. Waiting for a reply", tone: "text-muted" },
  replied: { label: "They replied", tone: "font-semibold text-signal" },
  pledged: { label: "They promised to help", tone: "font-semibold text-go" },
  declined: { label: "Said not this time", tone: "text-muted" },
  stopped: { label: "Stopped", tone: "text-muted" },
};
const REL: Record<SponsorRow["relationship"], string> = { manager: "Line manager", employer: "Employer (HR or a director)", former_boss: "Former boss or CEO", mentor: "Mentor", other: "Someone else" };

export function Sponsors({ rows, ideas, credits }: { rows: SponsorRow[]; ideas: SponsorIdea[]; credits: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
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
    toast.success(`Added. Your agents are writing to ${f.name.split(" ")[0]}`);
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

  const dot = (r: SponsorRow) => (r.status === "pledged" ? "bg-go" : ["drafted", "replied"].includes(r.status) ? "bg-signal" : "bg-muted/50");
  return (
    <div className="space-y-4">
      {rows.length > 0 && (
        <ul className={`${softClass} px-4 md:px-5`}>
          {rows.map((r, n) => {
            const s = STATUS[r.status] ?? STATUS.new;
            return (
              <li key={r.id} className={`flex flex-wrap items-center gap-x-4 gap-y-3 py-4 ${n ? "border-t border-soft-line" : ""}`}>
                <span className="min-w-0 flex-1 basis-56">
                  <span className="block text-[17px] font-semibold leading-[1.25]">{r.name}</span>
                  <span className="mt-0.5 block text-[15.5px] leading-[1.35] text-muted">
                    {REL[r.relationship]}
                    {r.organization ? `, ${r.organization}` : ""}
                  </span>
                  <span className={`mt-1 flex items-start gap-2 text-[15.5px] leading-[1.35] ${s.tone}`}>
                    <span aria-hidden className={`mt-[7px] size-2 shrink-0 rounded-full ${dot(r)}`} />
                    {r.status === "pledged" && r.pledge_usd ? `Promised about $${r.pledge_usd.toLocaleString("en-US")}` : s.label}
                    {r.reply_summary ? `: ${r.reply_summary}` : ""}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  {(r.status === "drafted" || r.status === "replied") && r.message_id && <ButtonLink href={`/messages?m=${r.message_id}`}>{r.status === "drafted" ? "Read and send" : "Read the reply"}</ButtonLink>}
                  {["new", "drafted"].includes(r.status) && (
                    <button type="button" aria-label={`Remove ${r.name}`} className="grid size-11 place-items-center rounded-full bg-[var(--quiet)] text-muted transition-colors hover:text-stop" onClick={() => remove(r.id)}>
                      <Trash2 className="size-[18px]" aria-hidden />
                    </button>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {ideas.length > 0 && (
        <ul className={`grid gap-3 ${ideas.length > 1 ? "md:grid-cols-2" : ""}`}>
          {ideas.map((i) => (
            <li key={i.organization} className={`${softClass} flex flex-col p-5`}>
              <p className="text-[15px] text-muted">You could ask</p>
              <p className="mt-0.5 font-serif text-[24px] leading-[1.1]">{i.organization}</p>
              <p className="mt-2 text-[16px] leading-[1.45]">
                {i.who}. <span className="text-muted">{i.why}</span>
              </p>
              <div className="mt-auto flex flex-wrap gap-2 pt-4">
                <Button variant="secondary" onClick={() => { set("organization", i.organization); setOpen(true); }}>
                  Add someone there
                </Button>
                {i.programme_url && (
                  <ButtonLink href={i.programme_url} external variant="ghost">
                    Their programme <ExternalLink className="size-4" aria-hidden />
                  </ButtonLink>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <Sheet
        open={open}
        onOpenChange={setOpen}
        wide
        thing="envelope"
        title="Who could help?"
        description="Your agents write the email. You read it, and it goes from your own address."
        trigger={
          <Button variant={rows.length ? "secondary" : "primary"}>
            <UserPlus className="size-[18px]" aria-hidden /> Add someone to ask
          </Button>
        }
      >
        <form onSubmit={add} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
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
            <Field label="Where they work">
              <Input value={f.organization} onChange={(e) => set("organization", e.target.value)} />
            </Field>
          </div>
          <Field label="What you'd like to ask for" hint="Tuition, study leave, a laptop, your flight. Leave it empty and your agents suggest what fits.">
            <Textarea rows={2} value={f.ask} onChange={(e) => set("ask", e.target.value)} />
          </Field>
          <label className="flex cursor-pointer items-start gap-3.5 rounded-[22px] bg-soft p-4 text-[16px] leading-[1.45]">
            <input type="checkbox" checked={f.consent} onChange={(e) => set("consent", e.target.checked)} className="mt-0.5 size-6 shrink-0 accent-current" />
            <span>I know this person, and I&apos;m happy for Ivyward to write an email to them. Nothing goes without me.</span>
          </label>
          <Button size="lg" className="w-full" disabled={busy || !f.consent}>
            {busy ? "Adding…" : "Add them, and write the email"}
          </Button>
          <p className="text-center text-[15px] text-muted">Each first email uses 1 credit when you send it. You have {credits}.</p>
        </form>
      </Sheet>
    </div>
  );
}
