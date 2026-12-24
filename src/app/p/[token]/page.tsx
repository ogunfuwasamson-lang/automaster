import type { Metadata } from "next";
import { calledFrom } from "@/lib/names";
import { notFound } from "next/navigation";
import { Check } from "lucide-react";
import { admin } from "@/lib/supabase/admin";
import { loadMove } from "@/lib/move-data";
import { loadProfile } from "@/lib/profile";
import { SITE } from "@/lib/site";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Progress", robots: { index: false, follow: false } };

// the page an applicant shares with family or a sponsor (proactive idea, 4 dec 2026): how far their move has come,
// and nothing private (no emails, documents, amounts or addresses). the link is a random token they can switch off
export default async function Progress({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) notFound();
  const db = admin();
  const { data: link } = await db.from("progress_links").select("user_id").eq("token", token).is("revoked_at", null).maybeSingle();
  if (!link) notFound();
  const uid = link.user_id as string;
  const [m, { data: prof }] = await Promise.all([loadMove(uid), db.from("profiles").select("profile, portal_details").eq("id", uid).maybeSingle()]);
  const me = loadProfile(prof?.profile).identity;
  const first = calledFrom(prof?.portal_details, me.full_name, me.citizenship) ?? "Your student";
  const d = m.destination;
  const p = m.plan;
  const milestones = p ? p.tasks.filter((t) => ["funding.accept", "visa.doc", "visa.granted", "travel.flight", "travel.housing", "arrival.register", "arrival.first"].includes(t.key)) : [];
  return (
    <main className="mx-auto min-h-screen max-w-xl px-4 py-12 sm:py-16">
      <p className="label-mono">Ivyward</p>
      <h1 className="mt-2 font-serif text-[34px] leading-tight sm:text-[40px]">{d ? `${first} is going to ${d.school.split(",")[0]}` : `${first}'s applications`}</h1>
      {d ? (
        <>
          <p className="mt-2 text-[15px] text-muted">
            {d.programme}
            {m.settings?.city || d.city ? ` in ${m.settings?.city || d.city}` : ""}
            {p?.startDate ? `, starting ${new Date(`${p.startDate}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}` : ""}.
          </p>
          {p?.countdown && p.countdown.days > 0 && <p className="mt-6 font-serif text-[22px]">{p.countdown.days} day{p.countdown.days === 1 ? "" : "s"} to go</p>}
          {p && (
            <div className="mt-6 grid grid-cols-2 gap-3">
              {p.tracks.map((t) => (
                <div key={t.id} className="rounded-2xl border border-line bg-surface p-4">
                  <p className="text-[13px] font-medium">{t.label}</p>
                  <p className="mt-1 font-serif text-[24px] tabular">
                    {t.done}
                    <span className="text-[15px] text-muted">/{t.total} steps</span>
                  </p>
                </div>
              ))}
            </div>
          )}
          {milestones.length > 0 && (
            <ul className="mt-8 space-y-3">
              {milestones.map((t) => (
                <li key={t.key} className="flex items-start gap-3 text-[15px]">
                  <span className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full ${t.state === "done" ? "bg-go text-white" : "border border-line"}`} aria-hidden>
                    {t.state === "done" && <Check className="size-3.5" />}
                  </span>
                  <span className={t.state === "done" ? "" : "text-muted"}>{t.title.replace(/^Offer accepted: .*/, "Offer accepted")}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <p className="mt-3 text-[15px] text-muted">Their applications are in progress. This page shows their move once a school admits them.</p>
      )}
      <p className="mt-12 text-[13px] text-muted">
        Shared by {first} from <a href={SITE.url} className="underline underline-offset-2">Ivyward</a>. {first} can switch this page off at any time.
      </p>
    </main>
  );
}
