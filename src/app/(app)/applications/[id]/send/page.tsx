import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { loadSheet } from "@/lib/runner";
import { schoolBook } from "@/lib/app/shared";
import { missingPapers, packOf, sizeOf } from "@/lib/send-pack";
import { longDay } from "@/lib/home-screen";
import { ART } from "@/lib/look-art";
import { Band, Under } from "@/components/ui/band";
import { ButtonLink } from "@/components/ui/button";
import { daysUntil } from "@/components/ui/status";
import { Pack } from "./pack";

export const dynamic = "force-dynamic";
export const metadata = { title: "Send it yourself" };

// a signed application, sent by the applicant's own hand: every answer in the order forms ask for it, one tap to copy, the
// essays, and the files (plan for the agents, step 3). most schools' sites turn our computers away, and nobody should wait
// for that while the date comes closer
export default async function SendPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await requireUser();
  if (!auth) redirect("/login");
  const { data: app } = await auth.sb
    .from("applications")
    .select("id, status, target_deadline, portal_url, fee_waiver_status, runner_state, programs(name, degree, url, app_fee_usd, schools(id, name, city, country)), artifacts(id, word_limit)")
    .eq("id", id)
    .maybeSingle();
  if (!app) notFound();
  if (app.status !== "packet_approved") redirect(`/applications/${id}`);
  const p = app.programs as unknown as { name: string; degree: string | null; url: string | null; app_fee_usd: number | null; schools: { id: string; name: string; city: string | null; country: string | null } };
  const [book, sheet, { data: logins }] = await Promise.all([schoolBook(auth.sb), loadSheet(auth.user.id, id), admin().from("portal_accounts").select("id").eq("user_id", auth.user.id).eq("application_id", id).limit(1)]);
  if (!sheet) redirect(`/applications/${id}`);

  const at = book.of(p.schools), art = ART[at.look];
  const award = p.degree === "Scholarship";
  const theirs = (app.runner_state as { accountBy?: string } | null)?.accountBy === "them"; // the account they made themselves
  const days = app.target_deadline ? daysUntil(app.target_deadline) : null;
  const form = app.portal_url ?? p.url;
  const limits = new Map(((app.artifacts ?? []) as { id: string; word_limit: number | null }[]).map((a) => [a.id, a.word_limit]));
  const fee = !p.app_fee_usd
    ? null
    : app.fee_waiver_status === "granted"
      ? `They waived the $${p.app_fee_usd} fee. If the form still asks for it, write to them before you pay.`
      : app.fee_waiver_status === "requested"
        ? `The fee is $${p.app_fee_usd}. We asked them to waive it, and they haven't answered.`
        : `The fee is $${p.app_fee_usd}. You pay it on their site.`;

  return (
    <div style={{ ["--sky" as string]: art.sky, ["--on-sky" as string]: art.light ? "#14111c" : "#ffffff" }}>
      <Band sky={{ look: at.look }} back={{ href: `/applications/${id}`, label: award ? "The application" : at.short }} over={award ? p.name : at.name} title="Send it yourself" under="Every answer, in the order forms ask for it. Tap one to copy it.">
        <div className="flex items-start justify-between gap-5">
          <h2 className="min-w-0 max-w-[17ch] text-balance font-serif text-[28px] leading-[1.08] lg:text-[33px]">{app.portal_url ? "Open their form beside this page" : "Find their form first"}</h2>
          {days !== null && days >= 0 && (
            <p className="shrink-0 text-right leading-none">
              <span className={`block text-[46px] font-[650] leading-[0.86] tracking-[-0.045em] tabular lg:text-[54px] ${days <= 7 ? "text-signal" : ""}`}>{days}</span>
              <span className="mt-1.5 block text-[14.5px] text-muted">{days === 1 ? "day left" : "days left"}</span>
            </p>
          )}
        </div>
        <p className="mt-3 max-w-[54ch] text-pretty text-[16px] leading-[1.42] text-muted">
          {app.portal_url ? "" : "We don't have its address. The programme's page has a button to apply. "}
          {app.target_deadline && days !== null && days >= 0 ? `It closes on ${longDay(app.target_deadline)}. Don't leave it for the last evening.` : "Check the closing date on their page."}
        </p>
        {form && (
          <div className="mt-4">
            <ButtonLink href={form} size="lg" external className="max-md:w-full">
              {app.portal_url ? "Open their form" : "Open the programme's page"}
            </ButtonLink>
          </div>
        )}
      </Band>
      <Under>
        <Pack
          id={id}
          school={at.short}
          hasLogin={!!logins?.length || theirs}
          theirs={theirs}
          parts={packOf(sheet)}
          essays={sheet.essays.map((e) => ({ id: e.artifact_id, title: e.title, prompt: e.prompt, text: e.text, limit: limits.get(e.artifact_id) ?? null, ...sizeOf(e.text) }))}
          files={sheet.files.map((f) => {
            const q = new URLSearchParams(f.url.split("?")[1]);
            const doc = q.get("document"), essay = q.get("artifact");
            return { key: f.key, label: f.label, filename: f.filename, href: `/api/applications/${id}/files?${doc ? `document=${doc}` : `artifact=${essay}`}`, essay: !!essay };
          })}
          absent={missingPapers(sheet.files)}
          fee={fee}
        />
      </Under>
    </div>
  );
}
