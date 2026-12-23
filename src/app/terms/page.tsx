import { LegalPage, Contact } from "@/components/legal/legal-page";

export const metadata = {
  title: "Terms of use",
  description: "The terms for using Ivyward, the AI agents that prepare and submit university applications you approve.",
  alternates: { canonical: "/terms" },
};

export default function Terms() {
  return (
    <LegalPage title="Terms of use" updated="23 December 2026">
      <section>
        <p>These terms cover your use of Ivyward. By creating an account, you agree to them.</p>
      </section>
      <section>
        <h2>What Ivyward does</h2>
        <p>
          AI agents help you research programs, draft and check essays, fill in and submit applications, and follow up with schools. You stay responsible for your applications: you review and sign each packet before it&apos;s submitted, and anything that speaks for you waits for your approval unless you choose otherwise in Settings.
        </p>
      </section>
      <section>
        <h2>Your information must be true</h2>
        <p>The agents use only what&apos;s in your profile and documents. You confirm that what you give us is accurate and that the essays you approve are your own account of yourself. Don&apos;t ask the agents to invent facts or submit anything you couldn&apos;t stand behind.</p>
      </section>
      <section>
        <h2>No guarantees about admission</h2>
        <p>Schools make their own decisions. We don&apos;t promise admission, scholarships or fee waivers, and we can&apos;t control portals that change, go down or block automated browsers.</p>
      </section>
      <section>
        <h2>Fees and plans</h2>
        <p>Starting is free: a shortlist from programmes Ivyward has already checked. The agents&apos; work is paid in credits: an application costs 10 credits (set aside when the agents start it, used when it is submitted, and returned if you drop it before then), checking a programme or a scholarship costs 1, and a funding request costs 1. Checks of programmes from Ivyward&apos;s own checked list cost nothing. In Africa credits are bought in packs: ₦10,000 (or the local equivalent) for 60 credits, which expire 30 days after purchase; packs are not a subscription. Elsewhere Pro is $20 a month for 160 credits a month, renewed monthly until you cancel; it runs to the end of the month you paid for, and its credits expire with that month. When a friend who joined through your invite link finishes setup, you each get 10 credits, which do not expire. Credits from packs bought before 24 November 2026 do not expire. Payments are processed by Bachs; card details never reach Ivyward. You pay application fees directly to schools; the agents never enter card details.</p>
      </section>
      <section>
        <h2>Acceptable use</h2>
        <p>Use Ivyward only for your own applications. Don&apos;t use it to apply in someone else&apos;s name, to break a school&apos;s rules, or to get around a portal&apos;s security.</p>
      </section>
      <section>
        <h2>Ending your account</h2>
        <p>You can stop using Ivyward at any time and ask us to delete your account. We may suspend accounts that break these terms.</p>
      </section>
      <section>
        <h2>Contact</h2>
        <p>
          Questions? <Contact />
        </p>
      </section>
    </LegalPage>
  );
}
