import Link from "next/link";
import { LegalPage, Contact } from "@/components/legal/legal-page";

export const metadata = {
  title: "Privacy policy",
  description: "What Ivyward and its phone apps keep, how the agents use it, how Gmail is connected through Composio, and the controls you have over your data.",
  alternates: { canonical: "/privacy" },
};

export default function Privacy() {
  return (
    <LegalPage title="Privacy policy" updated="2 January 2027">
      <section>
        <p>Ivyward runs university applications for you with AI agents. This page explains what we collect on the website and in the Ivyward apps for iPhone and Android, why, and what control you have. We don&apos;t sell your data, and we don&apos;t use it to advertise to you. Ivyward is run by Flolyt Technology Limited, a company registered in Nigeria (RC 9040168), which is responsible for the information on this page.</p>
      </section>
      <section>
        <h2>What we keep</h2>
        <ul>
          <li>Your account: your email address and sign-in records.</li>
          <li>Your profile: what you tell Ivyward AI, what we read from documents you upload (CV, transcripts, certificates), and answers you give to portal questions.</li>
          <li>Background questions some forms ask, such as ethnicity, religion, disability or sexual orientation, only if you choose to answer them. Each has &ldquo;Prefer not to say&rdquo;, and your answer is used only for the forms that ask.</li>
          <li>Your applications: shortlisted programs, essays and drafts, the packets you approve and sign, and a log of everything the agents do for you.</li>
          <li>School logins the agents create for you, encrypted at rest. You can see them under School logins.</li>
          <li>Emails between you and schools, when you connect Gmail, and what the agents did about them (event registrations, waiver requests, reminders).</li>
          <li>Documents you choose to upload, including a passport copy if you add one: it&apos;s kept private and only uploaded to portals that ask for it.</li>
          <li>Your country, worked out from your connection when you first sign in, to show prices in your currency. Payment records: amount, date and reference, never card details.</li>
          <li>An answer from the agents that you report to us, with what you say about it, so that a person can look into it.</li>
        </ul>
      </section>
      <section id="apps">
        <h2>The apps for iPhone and Android</h2>
        <p>The apps use the same account as the website, and everything on this page covers them too. Some things only happen on a phone:</p>
        <ul>
          <li><strong>The phone itself.</strong> We keep which app it is, its version and the phone&apos;s system version, when it was last used, and, if you turn alerts on, the address that Apple or Google gives us to reach it. The apps have no advertising and no trackers, and they never ask where you are.</li>
          <li><strong>Alerts.</strong> They reach your phone through Apple or Google, so what an alert says passes through them. You choose which ones you get, and you can turn them all off.</li>
          <li><strong>Passport and ID numbers.</strong> If you scan your passport or type an ID number, the number and its dates stay locked on your phone. When a school&apos;s form asks for them, the app puts them in the form from there. They aren&apos;t sent to Ivyward or to the AI. You can also choose to add your name, birthday and nationality from the passport to your profile.</li>
          <li><strong>Filling in a school&apos;s form.</strong> When a school only trusts your own device, its site opens inside the app. The agents read the questions on the page to answer them, and you press Submit. The site keeps you signed in on your phone, as a browser does. A page that takes payment is never read.</li>
          <li><strong>Camera.</strong> Used when you scan a paper, a code or your passport. A paper you scan becomes a document in your account. Nothing else you point it at is kept.</li>
          <li><strong>Microphone.</strong> Used only while you&apos;re talking to your agents or practising an interview. Your phone turns what you say into words by itself where it can, and with Apple&apos;s or Google&apos;s speech service where it can&apos;t. Ivyward gets the words, not the sound.</li>
          <li><strong>Calendar, contacts and photos.</strong> The app looks at your calendar only if you let it, to see when you&apos;re free, and it does that on your phone. If you choose a person from your contacts, or a picture, only that one reaches Ivyward.</li>
          <li><strong>Payments.</strong> Credits and Pro bought in an app are paid to Apple or Google, under their terms. They tell us what was bought, when and for how much, never your card.</li>
          <li><strong>Your age range.</strong> In some places the law has the App Store and Google Play say whether someone is old enough for an app. There, the app asks your phone for an age range, such as 16 to 17, only to know whether it can open. It stays on your phone and never reaches Ivyward.</li>
          <li><strong>If the app breaks.</strong> Apple or Google may send us a report of where in the app it happened, if you let them. A test copy of the app sends us that report itself. It has the kind of phone and the place in the app, never what was on the screen.</li>
        </ul>
      </section>
      <section id="telegram">
        <h2>The Telegram bot</h2>
        <p>
          Our bot on Telegram asks what you want to study and where, and shows programmes that fit. It works without an account. We keep your answers, the number Telegram gives your chat with us, and which advert or link brought you. We don&apos;t keep your name, username or phone number. Your messages pass through Telegram, under its own privacy policy. Send /stop to delete what we keep.
        </p>
      </section>
      <section>
        <h2>How long we keep it</h2>
        <ul>
          <li>Your account, profile, documents and applications: until you <Link href="/delete-account">delete your account</Link>, or ask us to. The second copy of a file goes within 31 days of the file being deleted, and the database&apos;s daily backups are replaced after 7.</li>
          <li>Page visits (which pages were opened, from where, on what kind of device): 13 months.</li>
          <li>What you tell the Telegram bot: until you send /stop or block it, or 13 months after you last used it.</li>
          <li>The full text of each request to our AI models and of its reply: 90 days. After that we keep only which model was used, how much it was used and what it cost.</li>
          <li>Records of the background work the agents did (each step they queued and how it ended): 90 days after it finished.</li>
          <li>The live browser&apos;s pictures and what you type in it: deleted when the session closes, and within a day if a session is cut off.</li>
        </ul>
      </section>
      <section>
        <h2>Gmail</h2>
        <p>
          If you connect Gmail, the agents use it to send emails you&apos;ve approved and to read messages from schools and application portals (replies, verification codes, logins a portal emails you). We keep only the messages that relate to your applications. We don&apos;t read unrelated mail for any other purpose, and Google user data is never used to train AI models or for advertising. You can disconnect Gmail in Settings at any time, which revokes our access.
        </p>
        <p>
          We connect to Gmail through Composio, an integration service. When you connect, Google asks you to allow Composio, which holds the Gmail access on Ivyward&apos;s behalf and passes our requests to Google. Messages the agents read or send pass through Composio to reach us. Composio acts only on Ivyward&apos;s instructions for your account and doesn&apos;t use your mail for anything else. Disconnecting Gmail in Settings removes that connection.
        </p>
      </section>
      <section>
        <h2>How the agents use your data</h2>
        <p>Your profile, documents and messages are sent to our AI provider (Anthropic) to research programs, draft essays, fill application forms and read school replies. The provider processes this data to answer our requests and does not use it to train its models.</p>
        <p>
          When the agents submit an application, they enter your answers on the school&apos;s own portal. When you open the live browser, screenshots of the portal are stored briefly to show them to you and deleted when the session ends. What you type there goes to the portal and isn&apos;t kept. It never takes card details: at a payment page it closes, and you pay on the school&apos;s own site in your own browser. The Chrome extension, if you install it, acts only on application portals and on Ivyward itself.
        </p>
        <p>
          The agents also learn how each school works and use it for everyone applying there: the link an application starts from, whether its portal lets accounts be created automatically, which form label takes which kind of answer, which school office addresses reply and how quickly, which fee-waiver routes worked, and the official essay prompts. These are facts about the school, stored without your name or email. Your answers, essays, emails, documents and passwords are never shared with other applicants.
        </p>
        <p>
          The agents learn from your own edits, revision notes and shortlist choices how you like to write and what you want, and use that only for you. You can see and remove each of these in Settings. Ivyward also learns general lessons from patterns across many applicants (for example, which kinds of emails get replies); these contain no personal details and are reviewed by our team before any agent uses them.
        </p>
      </section>
      <section>
        <h2>What we never take</h2>
        <ul>
          <li>Card or bank details: you pay application fees on the school&apos;s site yourself, and Ivyward&apos;s own fees are paid on Bachs&apos;s checkout page, or to Apple or Google in the apps, and they keep the card details.</li>
          <li>Government ID numbers: the agents never see or fill passport or national ID fields on an application form. You type them yourself, or let the app on your phone put them in from your phone&apos;s own locked storage. A passport number you enter for a travel booking is passed on for that booking and never stored.</li>
        </ul>
      </section>
      <section id="visits">
        <h2>Counting visits</h2>
        <p>To see which pages and links bring people to Ivyward, we count visits to the site, including from people who don&apos;t sign up. Your browser gets a random id in a cookie, kept for a year, except in the EU, the EEA, the UK and Switzerland, where we set no such cookie and count the day&apos;s pages by a scrambled mark that can&apos;t be turned back into an address. For each page we record the page, the campaign tag in the link, the referring site, your country (from Cloudflare, not your IP address, which we don&apos;t keep), whether it&apos;s a phone or a computer, and which app&apos;s browser opened it. No names, and nothing you type. If you come through a friend&apos;s or a creator&apos;s link, a cookie remembers that link for up to 60 days so they get credit when you join. If you make an account, its visits are linked to it. Cloudflare Web Analytics also counts visits, without cookies.</p>
      </section>
      <section>
        <h2>Where it&apos;s stored</h2>
        <p>Data is stored with our hosting and database providers (Agent37 and Supabase) and is encrypted in transit. Cloudflare keeps a second copy of the files you upload, so they aren&apos;t lost if something goes wrong with the first; nobody can open that copy through the site. Our email providers handle only the messages they carry: Unosend, Resend, Brevo and Amazon SES send Ivyward&apos;s own emails (including sign-in links and calendar invites), and Composio carries the Gmail and Google Calendar connections. If you link WhatsApp, your number and the messages and files you exchange with your agents there pass through WhatsApp (Meta). When the agents look up flights, places to stay or events for your move, the search (places, dates, number of travellers) goes to Monid, a search service, without your name. If you ask them to prepare a booking, the traveller details you enter for it go to Monid too, and through it to the travel provider. Bachs processes payments. Cloudflare Turnstile checks that sign-ins come from a person, not a bot. UserJot hosts feedback and support: when you use it, it receives your name and email so your messages reach us with your account. Portal passwords are additionally encrypted with our own keys.</p>
      </section>
      <section id="ai-assistants">
        <h2>Ivyward in ChatGPT, Claude and other AI assistants</h2>
        <p>
          Ivyward&apos;s app for AI assistants (the MCP server at tryivyward.com/mcp) answers questions about programmes, scholarships, scholarship deadlines, universities and student-visa steps. It needs no account and no sign-in, and it only reads Ivyward&apos;s own checked information.
        </p>
        <ul>
          <li>What it receives: only what the assistant sends to answer your question: a field of study, degree level, country or region, nationality, or a school&apos;s name. It never asks for your name, email, documents, passwords or payment details, and it doesn&apos;t receive your conversation.</li>
          <li>What it keeps: nothing. Questions aren&apos;t saved in our database, linked to an account or used to profile anyone. Our hosting provider keeps its standard web request logs (time, IP address and the address requested, not your question) for security and uptime, for a short period set by that provider.</li>
          <li>Who it shares with: no one. The answers come from Ivyward&apos;s own data. The assistant you use (for example ChatGPT or Claude) handles your conversation under its own privacy policy.</li>
          <li>Links in answers to Ivyward&apos;s site carry a tag (utm_source=ai-app) so we can count visits that came from an assistant. If you then make an account, the rest of this policy applies.</li>
          <li>Your control: you can remove the Ivyward app from your assistant at any time, and nothing about you stays with us.</li>
        </ul>
      </section>
      <section>
        <h2>Your control</h2>
        <ul>
          <li>Edit your profile and documents at any time, and delete any document you uploaded.</li>
          <li>Pause every agent at once from your home page.</li>
          <li>Delete your account and everything in it yourself, in the app or on the website: <Link href="/delete-account">how, and what goes</Link>. You can also ask us for a copy of your data.</li>
          <li>Report any answer from the agents that is offensive, unsafe or wrong, with the Report button under it. A person reads every report.</li>
        </ul>
      </section>
      <section>
        <h2>Contact</h2>
        <p>
          Questions about your data? <Contact />
        </p>
      </section>
    </LegalPage>
  );
}
