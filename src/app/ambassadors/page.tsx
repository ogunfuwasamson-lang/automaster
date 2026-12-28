import type { Metadata } from "next";
import { Band, Body, LibraryShell } from "@/components/library/library";
import { AmbassadorForm } from "./form";

export const metadata: Metadata = {
  title: "Become an Ivyward ambassador",
  description: "Help students you know apply abroad with Ivyward. When someone joins through your link and finishes setup, you both get one application free.",
  alternates: { canonical: "/ambassadors" },
};

const WHO = [
  ["Student leaders", "Class reps, association presidents and society leads with classmates heading for master's degrees."],
  ["Scholarship communities", "Admins of WhatsApp, Telegram and Facebook groups that share scholarships and admissions news."],
  ["Creators", "People who post about studying abroad on TikTok, YouTube, Instagram, X or LinkedIn."],
  ["Mentors and career offices", "Alumni mentors, career advisers and education NGOs who help students apply."],
];

export default function Ambassadors() {
  return (
    <LibraryShell crumbs={[["Ambassadors", "/ambassadors"]]}>
      <Band tone="blush" title="Bring your people with you." art="envelope">
        <p>Ivyward ambassadors help students in their university, school or community apply abroad. When someone joins through your link and finishes setup, you both get one application prepared and submitted free.</p>
      </Band>
      <Body>
        <section className="mt-12">
          <h2 className="font-serif text-[28px]">Who it&apos;s for</h2>
          <dl className="mt-4 grid gap-x-10 gap-y-6 sm:grid-cols-2">
            {WHO.map(([t, d]) => (
              <div key={t} className="border-l border-line pl-4">
                <dt className="font-medium">{t}</dt>
                <dd className="mt-1 text-[14.5px] leading-relaxed text-muted">{d}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="mt-12">
          <h2 className="font-serif text-[28px]">What you get</h2>
          <ul className="prose-iv mt-3">
            <li>Your own invite link, with a much higher limit on the free applications you can earn than regular members</li>
            <li>Ready-to-post material: guides, the scholarship finder and the monthly deadline list</li>
            <li>A free embed of the scholarship finder for your group&apos;s website or blog</li>
            <li>Early access to new features, and a direct line to the team for your community&apos;s questions</li>
          </ul>
        </section>
        <section className="mt-12">
          <h2 className="mb-4 font-serif text-[28px]">Apply</h2>
          <AmbassadorForm />
        </section>
      </Body>
    </LibraryShell>
  );
}
