import type { Metadata } from "next";
import Link from "next/link";
import { AlertSignup } from "@/components/growth/alert-signup";
import { Crumbs, LibraryShell, ShortAnswer } from "@/components/library/library";
import { FundingList } from "@/components/library/funding-list";
import { publicFunding } from "@/lib/funding-public";
import { byMonth, monthText } from "@/lib/funding-pages";

// the next twelve months of deadlines for awards international students can apply for. Rendered on request (the
// build can't reach the database); the catalog is kept in memory for an hour
export const dynamic = "force-dynamic";

const TITLE = "Funding deadlines for international students, month by month";

export const metadata: Metadata = {
  title: TITLE,
  description: "Every upcoming deadline for scholarships, fellowships, grants and loans that international students can apply for, soonest first, each checked against its official page.",
  alternates: { canonical: "/funding/deadlines" },
};

export default async function FundingDeadlines() {
  const today = new Date().toISOString().slice(0, 10);
  const months = byMonth(await publicFunding(), today);
  const total = months.reduce((n, m) => n + m.rows.length, 0);
  return (
    <LibraryShell crumbs={[["Funding", "/funding"], ["Deadlines", "/funding/deadlines"]]}>
      <div className="mx-auto max-w-4xl px-5 pb-20 pt-10 sm:pt-14">
        <Crumbs items={[["Funding", "/funding"], ["Deadlines", "/funding/deadlines"]]} />
        <h1 className="mt-5 text-[38px] leading-[1.06] sm:text-[52px]">{TITLE}</h1>
        <ShortAnswer>
          {total
            ? `${total.toLocaleString("en")} deadlines in the next twelve months, soonest first. Only awards whose official page says international students can apply are listed.`
            : "No deadlines are listed yet. The funding catalog is being loaded."}
        </ShortAnswer>
        {months.length > 1 && (
          <nav className="mt-6 flex flex-wrap gap-2 text-[14px]" aria-label="Months">
            {months.map((m) => (
              <a key={m.month} href={`#m-${m.month}`} className="rounded-full border border-line px-3 py-1 hover:border-foreground/30">
                {monthText(m.month)} ({m.rows.length})
              </a>
            ))}
          </nav>
        )}
        {months.map((m) => (
          <section key={m.month} id={`m-${m.month}`} className="mt-10 scroll-mt-20">
            <h2 className="font-serif text-[27px] leading-tight">{monthText(m.month)}</h2>
            <FundingList rows={m.rows} today={today} />
          </section>
        ))}
        <AlertSignup source="funding:deadlines" />
        <p className="mt-10 text-[13.5px] leading-relaxed text-muted">
          Dates change every cycle: confirm on the official page before you apply.{" "}
          <Link href="/funding" className="underline decoration-current/30 underline-offset-4">
            All funding, by country
          </Link>
          .
        </p>
      </div>
    </LibraryShell>
  );
}
