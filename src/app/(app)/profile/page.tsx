import Link from "next/link";
import { ListChecks } from "lucide-react";
import { Clamp } from "@/components/ui/clamp";
import { ButtonLink } from "@/components/ui/button";
import { Filters, Tag } from "@/components/ui/chip";
import { Empty, h2Class, Panel, Section } from "@/components/ui/page";
import { softClass, ThingPic } from "@/components/ui/soft";
import { requireUser } from "@/lib/supabase/server";
import { loadProfile, profileGaps, completeness, sortWork, LEVEL_LABEL, REGIONS } from "@/lib/profile";
import { Decisions, type Decision } from "@/components/decisions";
import { CleanupButton } from "@/components/cleanup-button";
import { PortalDetailsForm } from "./portal-details";
import type { PortalDetails, RecommenderRow } from "@/lib/portal-fields";
import { Badge } from "@/components/profile/badge";
import { ChapterGrid } from "@/components/profile/chapter-grid";
import { AnswerLine, MissingAnswers } from "@/components/profile/answer-line";
import { aiDown } from "@/lib/ai-health";
import { chapterStates, formReadiness, type Level } from "@/lib/profile-chapters";
import { answerOf, questionFor } from "@/lib/profile-questions";
import type { Thing } from "@/lib/look-art";
import { initialsOf } from "@/lib/app/shared";

export const dynamic = "force-dynamic";
export const metadata = { title: "Profile" };

const cap = (s: string | null | undefined) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const money = (n: number | null) => (n == null ? null : `$${n.toLocaleString("en-US")}`);

const TABS: [string, string][] = [
  ["overview", "About you"],
  ["chapters", "What forms ask"],
  ["details", "Every detail"],
  ["experience", "Work and studies"],
  ["stories", "Stories and skills"],
];

// one part of the profile: what it's about, and its lines, each opening where it is
function Group({ title, thing, children }: { title: string; thing: Thing; children: React.ReactNode }) {
  return (
    <section className={`${softClass} px-5 pb-1.5 pt-3`}>
      <div className="flex min-h-[56px] items-center justify-between gap-3">
        <h2 className={h2Class}>{title}</h2>
        <ThingPic thing={thing} size={54} />
      </div>
      {children}
    </section>
  );
}

function Item({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="min-h-[64px] border-t border-soft-line py-3 first-of-type:border-t-0">
      <p className="text-[15px] leading-[1.3] text-muted">{k}</p>
      <p className="mt-0.5 text-[16.5px] font-medium leading-[1.4] [overflow-wrap:anywhere]">{v || "Not yet"}</p>
    </div>
  );
}

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ tab?: string; setup?: string; fill?: string }> }) {
  const auth = await requireUser();
  if (!auth) return null;
  const { tab: t, setup, fill } = await searchParams;
  const tab = TABS.some(([k]) => k === t) ? t! : "overview";
  const [{ data }, { data: decisions }, { data: recs }, paused] = await Promise.all([
    auth.sb.from("profiles").select("profile, portal_details").single(),
    auth.sb.from("approvals").select("id, kind, title, summary, payload").eq("kind", "fact_confirm").eq("status", "pending").order("created_at"),
    auth.sb.from("recommenders").select("name, email, title, organization, relationship, phone").order("created_at"),
    aiDown().catch(() => false),
  ]);
  const p = loadProfile(data?.profile);
  // what they've already said on the application form, and the referees they've named, aren't missing
  const details = (data?.portal_details ?? {}) as PortalDetails;
  const level = (p.goals.study_level as Level | null) ?? null;
  const gaps = profileGaps(p, details, recs?.length ?? 0).flatMap((g) => questionFor(g.key, level) ?? []);
  const pct = completeness(p, details, recs?.length ?? 0);
  // a line that opens where it is (lib/profile-questions)
  const line = (key: string, shown: React.ReactNode) => <AnswerLine key={key} q={questionFor(key, level)!} value={answerOf(p, key)} shown={Array.isArray(shown) ? shown.join(", ") : shown} />;
  const where = p.identity.city ?? p.identity.country_of_residence;
  const target = [p.goals.study_level ? cap(LEVEL_LABEL[p.goals.study_level]) : null, p.goals.target_term].filter(Boolean).join(", ");
  const current = sortWork(p.work)[0];
  const role = [current ? [current.role, current.company].filter(Boolean).join(", ") : null, where].filter(Boolean).join(", ");

  return (
    <div className="lg:grid lg:grid-cols-[400px_minmax(0,1fr)] lg:gap-x-12">
      <div className="lg:sticky lg:top-[88px] lg:self-start">
        <Badge name={p.identity.full_name ?? "Your profile"} initials={initialsOf(p.identity.full_name, auth.user.email)} role={role || null} aim={target || null} done={pct} className="md:mx-auto md:max-w-[440px] lg:max-w-none" />
        <div className="hidden gap-2 pt-4 lg:grid">
          {gaps.length > 0 && (
            <ButtonLink href="/profile?tab=overview&fill=1#missing" size="lg">
              <ListChecks className="size-[18px]" aria-hidden />
              {gaps.length === 1 ? "Answer the last question" : `Answer ${gaps.length} questions`}
            </ButtonLink>
          )}
          <CleanupButton />
          <p className="mt-1 text-center text-[15px] text-muted">
            {pct}% filled in{gaps.length ? "" : ". Nothing is missing"}
          </p>
        </div>
      </div>

      <div className="relative min-w-0 max-md:-mt-7 max-md:rounded-t-[28px] max-md:bg-background max-md:px-4 max-md:pt-6 md:pt-8 lg:pt-0">
        <Filters label="Parts of your profile" className="mb-6" items={TABS.map(([k, label]) => ({ href: `/profile?tab=${k}`, label, on: tab === k, ...(k === "overview" && decisions?.length ? { count: decisions.length } : {}) }))} />

        {tab === "overview" && (
          <div className="space-y-4">
            {decisions?.length ? (
              <Panel tone="signal" className="p-5 md:p-6">
                <h2 className="font-serif text-[27px] leading-[1.08]">{decisions.length === 1 ? "Which one is right?" : "Which ones are right?"}</h2>
                <p className="mb-4 mt-1.5 text-[15.5px] leading-[1.4] text-muted">Your papers don&apos;t agree. Essays and forms only use what you choose.</p>
                <Decisions items={decisions as Decision[]} />
              </Panel>
            ) : null}

            {gaps.length > 0 && (
              <Panel tone="signal" id="missing" className="scroll-mt-24 px-5 pb-2 pt-4 md:px-6">
                <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4">
                  <h2 className={h2Class}>
                    Still missing <span className="ml-1 font-medium text-muted tabular">{gaps.length}</span>
                  </h2>
                  {!paused && (
                    <Link href="/profile?tab=overview&chat=open" className="inline-flex min-h-11 items-center text-[15px] font-semibold hover:underline">
                      Answer in the chat
                    </Link>
                  )}
                </div>
                {paused && <p className="text-[15.5px] leading-[1.4] text-muted">The chat is paused on our side, but answering here works.</p>}
                <MissingAnswers key={fill ? "fill" : "list"} questions={gaps} start={!!fill} />
              </Panel>
            )}

            <div className="grid gap-4 xl:grid-cols-2">
              <div className="space-y-4">
                <Group title="What you're aiming for" thing="telescope">
                  {line("goals.study_level", p.goals.study_level ? cap(LEVEL_LABEL[p.goals.study_level]) : null)}
                  {line("goals.fields", p.goals.fields)}
                  {level === "phd" || p.goals.research_interests?.length ? line("goals.research_interests", p.goals.research_interests) : null}
                  {line("goals.degree_types", p.goals.degree_types)}
                  {line("goals.target_term", p.goals.target_term)}
                  {line("goals.short_term_goal", p.goals.short_term_goal)}
                  {line("goals.long_term_goal", p.goals.long_term_goal)}
                  {line("goals.why_masters", p.goals.why_masters)}
                </Group>
                {p.confirmed_facts.length > 0 && (
                  <Group title="You confirmed" thing="seal">
                    {p.confirmed_facts.map((f) => (
                      <Item key={f.topic} k={cap(f.topic) ?? ""} v={f.value} />
                    ))}
                  </Group>
                )}
              </div>
              <div className="space-y-4">
                <Group title="Where, and how many" thing="globe">
                  {line("identity.citizenship", p.identity.citizenship ?? details.passport_country)}
                  {line("preferences.regions", p.preferences.regions?.map((r) => REGIONS[r] ?? r))}
                  {line("preferences.locations", p.preferences.locations === null ? null : p.preferences.locations.length ? p.preferences.locations : "No preference")}
                  {line("preferences.avoid", p.preferences.avoid === null ? null : p.preferences.avoid.length ? p.preferences.avoid : "Nothing to avoid")}
                  {line("preferences.stem_preferred", p.preferences.stem_preferred == null ? null : p.preferences.stem_preferred ? "Yes" : "No")}
                  {line("preferences.max_applications", p.preferences.max_applications)}
                  {line("recommenders.count_lined_up", p.recommenders.count_lined_up ?? (recs?.length || null))}
                </Group>
                <Group title="Paying for it" thing="coins">
                  {line("funding.need", cap(p.funding.need))}
                  {line("funding.annual_budget_usd", money(p.funding.annual_budget_usd))}
                  {line("funding.application_fee_budget_usd", money(p.funding.application_fee_budget_usd))}
                  {p.funding.notes ? <Item k="Notes" v={p.funding.notes} /> : null}
                </Group>
                <Group title="Tests and English" thing="pen">
                  {p.tests.map((x) => (
                    <Item key={x.name} k={x.name} v={[cap(x.status.replace(/_/g, " ")), x.score, x.date].filter(Boolean).join(", ")} />
                  ))}
                  {line("goals.gmat_gre_plan", cap(p.goals.gmat_gre_plan?.replace(/_/g, " ")))}
                  {line("english.route", cap(p.english.route))}
                </Group>
              </div>
            </div>
            <div className="pt-2 lg:hidden">
              <CleanupButton />
            </div>
          </div>
        )}

        {tab === "chapters" && <ChapterGrid states={chapterStates(details, level)} readiness={formReadiness(details, level)} />}

        {tab === "details" && (
          <section id="details">
            {setup ? (
              <Panel tone="signal" className="mb-6 p-5">
                <p className="text-[17px] font-semibold">The last step of setup</p>
                <p className="mt-1 max-w-[64ch] text-[15.5px] leading-[1.45]">Your agents are already building your shortlist. These details go into every form, so fill them in now and they won&apos;t have to stop and ask.</p>
              </Panel>
            ) : null}
            <PortalDetailsForm setup={!!setup} details={{ ...details, email: details.email || auth.user.email || null }} recommenders={(recs ?? []) as RecommenderRow[]} />
          </section>
        )}

        {tab === "experience" && (
          <div className="space-y-9">
            <Section title="Work">
              {p.work.length ? (
                <ol>
                  {sortWork(p.work).map((w, i, all) => (
                    <li key={i} className="flex items-stretch gap-4 md:gap-5">
                      <span aria-hidden className="flex w-4 shrink-0 flex-col items-center">
                        <span className={`mt-2 size-4 shrink-0 rounded-full ${i === 0 && !w.end ? "bg-brand shadow-[0_0_0_4px_color-mix(in_srgb,var(--brand)_16%,transparent)]" : "bg-soft-line"}`} />
                        {i < all.length - 1 && <span className="mt-2 w-0.5 flex-1 bg-soft-line" />}
                      </span>
                      <div className="min-w-0 flex-1 pb-8">
                        <p className="font-serif text-[23px] leading-[1.14]">{w.role}</p>
                        <p className="mt-1 text-[16px] text-muted">{[w.company, [w.start, w.end ?? "now"].filter(Boolean).join(" to "), w.location].filter(Boolean).join(", ")}</p>
                        {w.highlights.length > 0 && (
                          <ul className="mt-3 max-w-[68ch] space-y-2 text-[16.5px] leading-[1.45]">
                            {w.highlights.map((h) => (
                              <li key={h} className="flex gap-3">
                                <span className="mt-[9px] size-1.5 shrink-0 rounded-full bg-muted" aria-hidden />
                                {h}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <Empty thing="briefcase" title="Your work comes from your CV" body="Add it, and your jobs appear here." action={<ButtonLink href="/documents">Add my CV</ButtonLink>} />
              )}
            </Section>
            <Section title="Studies">
              {p.education.length ? (
                <ul className="grid gap-3 md:grid-cols-2">
                  {p.education.map((e, i) => (
                    <li key={i} className={`${softClass} flex items-start justify-between gap-4 p-5`}>
                      <div className="min-w-0">
                        <p className="font-serif text-[22px] leading-[1.14]">{[e.degree, e.field].filter(Boolean).join(", ") || "Degree"}</p>
                        <p className="mt-1 text-[16px]">{e.institution}</p>
                        <p className="mt-1 text-[15px] text-muted">{[[e.start, e.end].filter(Boolean).join(" to "), e.grade].filter(Boolean).join(", ")}</p>
                      </div>
                      <ThingPic thing="cap" size={56} />
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty thing="cap" title="Your studies come from your transcript" body="Add it, and your degrees appear here." action={<ButtonLink href="/documents">Add my transcript</ButtonLink>} />
              )}
            </Section>
          </div>
        )}

        {tab === "stories" && (
          <div className="space-y-9">
            <Section title="Stories for your essays" count={p.stories.length || undefined}>
              {p.stories.length ? (
                <ul className="grid gap-3 xl:grid-cols-2">
                  {p.stories.map((st) => (
                    <li key={st.title} className={`${softClass} p-5 md:p-6`}>
                      <p className="font-serif text-[23px] leading-[1.14]">{st.title}</p>
                      <div className="mt-2 text-[16px] leading-[1.5]">
                        <Clamp lines={4}>{st.summary}</Clamp>
                      </div>
                      {st.metrics.length > 0 && (
                        <div className="mt-3.5 flex flex-wrap gap-2">
                          {st.metrics.map((m) => (
                            <Tag key={m}>{m}</Tag>
                          ))}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty thing="mic" title="Tell one story" body="A moment you're proud of, in your own words. Your essays are written from it." action={<ButtonLink href={`/dashboard?chat=open&say=${encodeURIComponent("Let's do my profile chapter: Your story")}`}>Start</ButtonLink>} />
              )}
            </Section>
            {p.skills.length > 0 && (
              <Section title="Skills">
                <div className="flex flex-wrap gap-2">
                  {p.skills.map((sk) => (
                    <span key={sk} className="inline-flex min-h-10 items-center rounded-full bg-soft px-4 text-[15.5px] font-medium">
                      {sk}
                    </span>
                  ))}
                </div>
              </Section>
            )}
            {p.notes.length > 0 && (
              <Section title="Other things to know">
                <ul className="max-w-[72ch] space-y-2.5 text-[16.5px] leading-[1.45]">
                  {p.notes.map((n) => (
                    <li key={n} className="flex gap-3">
                      <span className="mt-[9px] size-1.5 shrink-0 rounded-full bg-muted" aria-hidden />
                      {n}
                    </li>
                  ))}
                </ul>
              </Section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
