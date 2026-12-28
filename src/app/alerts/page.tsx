import type { Metadata } from "next";
import Link from "next/link";
import { AlertSignup } from "@/components/growth/alert-signup";
import { Band, Body, LibraryShell } from "@/components/library/library";
import { closingSoon } from "@/lib/deadline-alerts";

export const metadata: Metadata = {
  title: "Scholarship deadline alerts by email",
  description: "A free monthly email of the big fully funded scholarships that close in the next few weeks: Chevening, Commonwealth, Erasmus Mundus, DAAD, MEXT and more.",
  alternates: { canonical: "/alerts" },
};

export default async function Alerts({ searchParams }: { searchParams: Promise<{ confirmed?: string; unsubscribed?: string; error?: string }> }) {
  const q = await searchParams;
  const soon = closingSoon();
  return (
    <LibraryShell crumbs={[["Scholarship alerts", "/alerts"]]}>
      <Band tone="sky" art="calendar" title="Never miss a scholarship deadline">
        <p>Once a month, the big fully funded scholarships that usually close in the next few weeks, with links to the official pages.</p>
      </Band>
      <Body>
        {q.confirmed && <p className="mb-6 rounded-xl border border-line bg-surface p-4 font-medium" role="status">You&apos;re subscribed. The first alert arrives on the 1st of next month.</p>}
        {q.unsubscribed && <p className="mb-6 rounded-xl border border-line bg-surface p-4 font-medium" role="status">You&apos;re unsubscribed. No more alerts will be sent.</p>}
        {q.error && <p className="mb-6 rounded-xl border border-line bg-surface p-4 font-medium" role="alert">That link didn&apos;t work. Sign up again below.</p>}

        <AlertSignup source="alerts-page" />
        {soon.length > 0 && (
          <section>
            <h2 className="font-serif text-[27px]">Usually closing soon</h2>
            <ul className="mt-3 divide-y divide-line border-y border-line">
              {soon.map((s) => (
                <li key={s.slug} className="py-3.5">
                  <Link href={`/scholarships/${s.slug}`} className="font-serif text-[19px] hover:text-brand">
                    {s.name}
                  </Link>
                  <p className="mt-0.5 text-[14.5px] text-muted">{s.deadline}</p>
                </li>
              ))}
            </ul>
          </section>
        )}
      </Body>
    </LibraryShell>
  );
}
