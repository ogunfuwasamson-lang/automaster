import Link from "next/link";
import { LegalPage, CONTACT } from "@/components/legal/legal-page";
import { RETENTION } from "@/lib/retention-rules";

export const metadata = {
  title: "Delete your account",
  description: "How to delete your Ivyward account in the app or on the website, what goes with it, and what stays and for how long.",
  alternates: { canonical: "/delete-account" },
};

// anyone can open this, signed in or not: Google Play asks for an address that says how to have an account deleted, what
// goes and what stays. what it says is what lib/delete-account does, and docs/BACKUPS.md has the periods
export default function DeleteAccountPage() {
  return (
    <LegalPage title="Delete your Ivyward account" updated="25 December 2026">
      <section>
        <p>You can delete your Ivyward account, and everything in it, whenever you like. It happens straight away, and it can&apos;t be undone.</p>
      </section>
      <section>
        <h2>In the Ivyward app</h2>
        <ol className="list-decimal pl-5">
          <li>Open Ivyward, tap your picture at the top, then <strong>Settings</strong>.</li>
          <li>At the bottom, tap <strong>Delete your account</strong>.</li>
          <li>Read what goes and what stays, tap <strong>Delete everything</strong>, and confirm.</li>
        </ol>
      </section>
      <section>
        <h2>On the website</h2>
        <ol className="list-decimal pl-5">
          <li>
            <Link href="/settings">Sign in and open Settings</Link>.
          </li>
          <li>Under <strong>Your account</strong>, press <strong>Delete your account</strong>, and type the words it asks for.</li>
        </ol>
      </section>
      <section>
        <h2>If you can&apos;t sign in</h2>
        <p>
          Write to <a href={`mailto:${CONTACT}?subject=${encodeURIComponent("Delete my Ivyward account")}`}>{CONTACT}</a> from the email address on the account, and ask us to delete it. We&apos;ll check that it&apos;s you first.
        </p>
      </section>
      <section>
        <h2>If you pay for Pro</h2>
        <p>
          Pro stops renewing when you delete your account. There&apos;s one exception: Pro bought in the iPhone app can only be cancelled by you, in your iPhone&apos;s Settings, under your name, then Subscriptions. Do that first, or Apple keeps charging you. Credits you haven&apos;t used go with the account.
        </p>
      </section>
      <section>
        <h2>What&apos;s deleted</h2>
        <ul>
          <li>Your sign-in, email address and profile, and everything you told Ivyward AI.</li>
          <li>Every document you uploaded.</li>
          <li>Your applications here: shortlists, essays, drafts, packets, messages, offers and plans.</li>
          <li>The school logins the agents saved for you, and Ivyward&apos;s access to your Gmail and calendar.</li>
          <li>What the agents learned about how you write and what you want.</li>
        </ul>
      </section>
      <section>
        <h2>What stays</h2>
        <ul>
          <li>Applications you&apos;ve already sent stay with those schools. Emails sent as you stay in your own Gmail, and WhatsApp chats in your WhatsApp.</li>
          <li>The second copy of your files is deleted within 31 days, and the database&apos;s daily backups are replaced after 7.</li>
          <li>Each payment&apos;s amount, date and reference, for our accounts. They no longer lead to you.</li>
          <li>Counts of page visits, for up to {RETENTION.visitsMonths} months, with no name or email.</li>
          <li>If you joined as an ambassador or a creator, that agreement and what you were paid.</li>
        </ul>
      </section>
      <section>
        <h2>Or delete only part of it</h2>
        <p>Without closing your account, you can delete any document or application, unlink Gmail, your calendar or WhatsApp, and remove what the agents have learned about you. If you only need a break, pause every agent at once: nothing is searched, written or sent until you say so.</p>
      </section>
      <section>
        <p>
          More about what we keep and why is in the <Link href="/privacy">privacy policy</Link>.
        </p>
      </section>
    </LegalPage>
  );
}
