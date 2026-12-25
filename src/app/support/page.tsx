import Link from "next/link";
import { CONTACT, LegalPage } from "@/components/legal/legal-page";

export const metadata = {
  title: "Help and support",
  description: "How to reach a person at Ivyward, and what to do about a payment, an answer from the AI, signing in or your account.",
  alternates: { canonical: "/support" },
};

const mail = (subject: string) => `mailto:${CONTACT}?subject=${encodeURIComponent(subject)}`;

// how to reach the people behind Ivyward, without signing in: the address on the app's page in both stores
export default function Support() {
  return (
    <LegalPage title="Help and support">
      <section>
        <p>
          Write to <a href={mail("Hello Ivyward")}>{CONTACT}</a> and a person answers by email. Please don&apos;t send passwords, passport numbers or card details.
        </p>
      </section>
      <section>
        <h2>Something isn&apos;t working</h2>
        <p>
          <a href={mail("Something's broken")}>Tell us what happened</a> and what you were doing. A picture of the screen helps. In the app, open Settings, then Help, and tap <strong>Something&apos;s broken</strong>: it adds your phone and app version for you.
        </p>
      </section>
      <section>
        <h2>An answer from the AI was wrong or upsetting</h2>
        <p>Press <strong>Report</strong> under the answer, on the website or in the app. A person reads it, with the answer. For something an agent wrote elsewhere, such as an essay or a letter, use <strong>Report something an agent wrote</strong> in the app&apos;s Help, or write to us.</p>
      </section>
      <section>
        <h2>A payment</h2>
        <ul>
          <li>
            Bought on the website: <a href={mail("A payment")}>write to us</a> with the date and the amount.
          </li>
          <li>
            Bought in the iPhone app: Apple decides refunds. Ask at <a href="https://reportaproblem.apple.com">reportaproblem.apple.com</a>.
          </li>
          <li>
            Bought in the Android app: ask in Google Play, under <a href="https://play.google.com/store/account/orderhistory">your order history</a>.
          </li>
          <li>Application fees are paid to the school, on its own site, so the school answers for those.</li>
        </ul>
      </section>
      <section>
        <h2>Signing in</h2>
        <p>
          Use the same email address everywhere: the website and both apps open the same account. The email with your link or code can take a minute, and sometimes lands in spam. If it doesn&apos;t come, <a href={mail("I can't sign in")}>write to us</a> from that address.
        </p>
      </section>
      <section>
        <h2>Your account and your data</h2>
        <ul>
          <li>
            <Link href="/delete-account">Delete your account</Link>, or only part of it.
          </li>
          <li>
            <Link href="/privacy">What we keep, and why</Link>.
          </li>
          <li>
            <Link href="/guides">Guides</Link> to applying, funding and visas.
          </li>
        </ul>
      </section>
    </LegalPage>
  );
}
