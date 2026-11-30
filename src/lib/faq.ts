// questions people ask, answered first-sentence-first so a search snippet or an AI answer can quote the opening line.
// used on the landing page (and its FAQPage structured data) and in /llms.txt.

export const FAQ: [string, string][] = [
  [
    "What is Ivyward?",
    "Ivyward is a web app that takes international students from their first application to their first day in school. AI agents build a shortlist of programmes that fit you, draft and fact-check your essays from your own documents, fill in and submit each school's online application, and follow up on fee waivers, scholarships and funding. After an admission, your dashboard walks you through the visa, school fees, housing and travel. You review and sign everything before it goes to a school.",
  ],
  [
    "Does Ivyward help after I'm admitted?",
    "Yes. Confirm the admission with the school's email (Ivyward finds it once Gmail is connected) or by uploading the letter. Then the agents look for more funding at that school, and your dashboard lists the next steps up to your first day: the student visa for your destination with the government's official pages, the deposit and tuition, housing, your flight and arrival. Ivyward doesn't apply for your visa or pay your fees; it keeps you on track and Ivyward AI answers your questions.",
  ],
  [
    "I already have an admission. Can Ivyward still help?",
    "Yes. Upload the admission letter on your dashboard. Ivyward checks it, adds the school, and the agents start on funding and scholarships for it, with your visa, fees and travel steps after that.",
  ],
  [
    "How much does Ivyward cost?",
    "Starting is free: every new account gets 25 credits, enough for a first application, a shortlist from programmes Ivyward has already checked, with deadlines, fees and funding, and deadline alerts. The agents' work is paid in credits: an application (fit check, essays, fee waiver requests and the application form) uses 10, checking a programme or scholarship uses 1, a funding request 1. In Africa ₦10,000 (or the local equivalent) buys 60 credits that last 30 days, with no subscription. Everywhere else, Pro is $20 a month for 160 credits a month. Invite a friend: when they finish setup, you both get 10. Application fees go to schools directly, and the agents ask for fee waivers first.",
  ],
  [
    "Which degrees and countries does it cover?",
    "Bachelor's, master's (including MBA) and PhD programs in any field, at schools in any country with an online application. You choose the regions; the agents search them, from the top-ranked schools down.",
  ],
  [
    "Does it write my essays for me?",
    "It writes first drafts from facts in your profile and your conversations with Ivyward AI, then checks every claim against your documents. You edit them into your own words and approve each one. Nothing is sent without your signature.",
  ],
  [
    "Is it allowed to use AI on university applications?",
    "It depends on the school. Some ask applicants to disclose or limit AI help with essays, so check each school's policy. Ivyward only drafts from facts you gave it, flags any claim you can't back up, and leaves the final words and the signature to you, as the applicant.",
  ],
  [
    "What do I still have to do myself?",
    "Read and sign your application packets, pay application fees on each school's site, and tick the occasional bot check. Finding the application form, creating your account, filling every page and uploading documents is done for you.",
  ],
  [
    "What if a school's application site blocks automated browsers?",
    "The application moves to your own Chrome. With the free Ivyward runner extension, the agents finish it in a tab you can watch, signed in as you. When a bot check appears, the tab comes forward for you to tick; the agents never solve bot checks themselves.",
  ],
  [
    "What happens when an application form asks something my profile doesn't cover?",
    "Ivyward AI asks you. The answer is saved to your profile, so no other school has to ask again, and the agents carry on by themselves.",
  ],
  [
    "Can it apply for scholarships too?",
    "Yes. The agents find scholarships and funding that match your profile, and can apply for them the same way they apply to programs: drafts you approve, a packet you sign, then submission. After an admission they also ask for merit reconsideration and assistantships.",
  ],
  [
    "Can Ivyward get my application fees waived?",
    "It tries before you pay. The agents check each program's fee waiver rules, apply for any waiver you qualify for, and where there's no form they draft a short request for you to approve. The application waits for the answer, so you don't pay a fee that could have been waived.",
  ],
  [
    "Is there an AI that applies to universities for me?",
    "Yes. Ivyward's agents create your account on each university's application form, fill in every page from your profile, upload your documents and submit once you've approved the packet. You still sign, pay the application fee on the school's page, and tick any bot check. ChatGPT and other chatbots can help you write, but they don't fill in or submit application forms.",
  ],
  [
    "Does Ivyward work for Nigerian and other African students?",
    "Yes, it was built for international applicants, including those from Nigeria, Ghana and Kenya. It shortlists programs with funding and fee waivers, and asks for waivers for you. In Nigeria, ₦10,000 buys 60 credits, and an application uses 10.",
  ],
  [
    "Which university application systems does Ivyward work with?",
    "Most of them: Slate, Salesforce, PeopleSoft, UK systems like SITS, and schools' own application forms. When a school's site blocks cloud browsers, the free Ivyward extension finishes the application in your own Chrome.",
  ],
  [
    "Is my data safe?",
    "Passwords for schools' application sites are encrypted, card details never reach Ivyward, and your data is never used to train AI models or sold. You can pause every agent at once, disconnect Gmail at any time, and ask for your account to be deleted.",
  ],
];
