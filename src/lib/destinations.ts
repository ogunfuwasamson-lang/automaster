// what an admitted international student needs to know about their destination country, beyond the visa steps
// (lib/journey-steps): the school's visa document, work rules while studying, work after the degree, what to do on
// arrival, and the government's minimum for living costs where it publishes one. general rules as the governments
// state them (late 2026); every line carries its official page, and the app always says to confirm there, because
// these rules change. pure, so it's tested.

export type Destination = {
  key: string;
  name: string; // "the United States"
  visaDoc: string; // what the school issues for the visa: "I-20", "CAS"
  visaUrl: string;
  bookUrl?: string; // where appointments are booked or the application starts
  waitUrl?: string; // published appointment wait times
  work: string; // while studying
  workUrl: string;
  postStudy: string; // after the degree
  postStudyUrl: string;
  arrival: { id: string; label: string; href?: string }[]; // after landing, beyond registering with the school
  // the government's minimum for living costs, a year, in its currency (null when it doesn't set one: the school
  // states it on the visa document)
  living: { amount: number; currency: string; note: string; url: string } | null;
  // a planning buffer for the visa, in weeks: the wait for an appointment (biometrics or the interview) and the time
  // to decide after it. not an official figure: the move plan uses the times the visa agent read on the official
  // pages (move_plans.facts.visa) as soon as it has them, and says when it's still using these
  visaWeeks: { wait: number; processing: number };
  health: string;
  carCountry: boolean; // students commonly need a car outside the big cities
  officialSenders: string[]; // email domains of the visa system, fee payments and visa centres for this country
};

const fold = (s: string | null | undefined) => (s ?? "").toLowerCase().trim();

const VISA_CENTRES = ["vfsglobal.com", "tlscontact.com", "blsinternational.com"];

const TABLE: { match: RegExp; d: Destination }[] = [
  {
    match: /united states|^usa?$|^us$|america/,
    d: {
      key: "us",
      name: "the United States",
      visaDoc: "I-20",
      visaUrl: "https://travel.state.gov/content/travel/en/us-visas/study/student-visa.html",
      waitUrl: "https://travel.state.gov/content/travel/en/us-visas/visa-information-resources/global-visa-wait-times.html",
      work: "On campus, up to 20 hours a week during term. Work off campus only with authorisation (CPT or OPT).",
      workUrl: "https://studyinthestates.dhs.gov/",
      postStudy: "Optional Practical Training (OPT): up to 12 months of work after the degree, and up to 24 months more after a STEM degree.",
      postStudyUrl: "https://studyinthestates.dhs.gov/",
      arrival: [{ id: "permit", label: "Check in with the international student office so your SEVIS record is active" }],
      living: null,
      visaWeeks: { wait: 8, processing: 2 },
      health: "Most schools enrol you in their student health plan unless you show equal cover.",
      carCountry: true,
      officialSenders: ["state.gov", "fmjfee.com", "usvisa-info.com", "ustraveldocs.com", "ice.gov", "dhs.gov"],
    },
  },
  {
    match: /united kingdom|^uk$|england|scotland|wales|northern ireland|britain/,
    d: {
      key: "uk",
      name: "the United Kingdom",
      visaDoc: "CAS",
      visaUrl: "https://www.gov.uk/student-visa",
      bookUrl: "https://www.gov.uk/student-visa/apply",
      work: "Up to 20 hours a week during term for a degree-level course, full time in official holidays.",
      workUrl: "https://www.gov.uk/student-visa/what-you-can-and-cannot-do",
      postStudy: "The Graduate visa lets you stay and work after your degree. The government has announced it will be shortened, so check its current length.",
      postStudyUrl: "https://www.gov.uk/graduate-visa",
      arrival: [
        { id: "evisa", label: "Check your eVisa works with your passport details", href: "https://www.gov.uk/evisa" },
        { id: "gp", label: "Register with a GP (a local doctor)", href: "https://www.nhs.uk/nhs-services/gps/how-to-register-with-a-gp-surgery/" },
      ],
      living: { amount: 1136 * 9, currency: "GBP", note: "£1,136 a month for 9 months outside London, £1,483 a month in London", url: "https://www.gov.uk/student-visa/money" },
      visaWeeks: { wait: 2, processing: 3 },
      health: "You pay the Immigration Health Surcharge with the visa, which covers the NHS.",
      carCountry: false,
      officialSenders: ["gov.uk", "homeoffice.gov.uk", "ukvi.gov.uk", "service.gov.uk"],
    },
  },
  {
    match: /canada/,
    d: {
      key: "canada",
      name: "Canada",
      visaDoc: "letter of acceptance (and a provincial attestation letter if your programme needs one)",
      visaUrl: "https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada/study-permit.html",
      work: "Up to 24 hours a week off campus during classes, if your study permit allows work.",
      workUrl: "https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada/work.html",
      postStudy: "A post-graduation work permit, up to 3 years depending on your programme.",
      postStudyUrl: "https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada/work/after-graduation.html",
      arrival: [{ id: "sin", label: "Get a Social Insurance Number before you work", href: "https://www.canada.ca/en/employment-social-development/services/sin.html" }],
      living: { amount: 22895, currency: "CAD", note: "the minimum for one person a year, on top of tuition and travel", url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada/study-permit/get-documents.html" },
      visaWeeks: { wait: 3, processing: 8 },
      health: "Each province has its own rules: many schools enrol international students in a health plan.",
      carCountry: true,
      officialSenders: ["canada.ca", "cic.gc.ca", "ircc.gc.ca", "gc.ca"],
    },
  },
  {
    match: /australia/,
    d: {
      key: "australia",
      name: "Australia",
      visaDoc: "Confirmation of Enrolment (CoE)",
      visaUrl: "https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-listing/student-500",
      work: "Up to 48 hours a fortnight during term, unlimited in breaks.",
      workUrl: "https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-listing/student-500",
      postStudy: "The Temporary Graduate visa (subclass 485) lets you work after your degree. Check its current length.",
      postStudyUrl: "https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-listing/temporary-graduate-485",
      arrival: [{ id: "tfn", label: "Get a Tax File Number before you work", href: "https://www.ato.gov.au/individuals-and-families/tax-file-number" }],
      living: { amount: 29710, currency: "AUD", note: "the minimum for one person a year", url: "https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-listing/student-500#HowTo" },
      visaWeeks: { wait: 1, processing: 6 },
      health: "Overseas Student Health Cover (OSHC) for your whole stay is a visa condition.",
      carCountry: true,
      officialSenders: ["homeaffairs.gov.au", "immi.gov.au", "border.gov.au"],
    },
  },
  {
    match: /germany|deutschland/,
    d: {
      key: "germany",
      name: "Germany",
      visaDoc: "admission letter",
      visaUrl: "https://www.auswaertiges-amt.de/en/visa-service",
      work: "Up to 140 full days or 280 half days a year.",
      workUrl: "https://www.make-it-in-germany.com/en/",
      postStudy: "A residence permit of up to 18 months to look for work after your degree.",
      postStudyUrl: "https://www.make-it-in-germany.com/en/",
      arrival: [{ id: "permit", label: "Register your address (Anmeldung), then apply for your residence permit" }],
      living: { amount: 11904, currency: "EUR", note: "about €992 a month, usually in a blocked account", url: "https://www.auswaertiges-amt.de/en/visa-service" },
      visaWeeks: { wait: 8, processing: 8 },
      health: "Health insurance is required to enrol, usually public student insurance.",
      carCountry: false,
      officialSenders: ["diplo.de", "auswaertiges-amt.de", "videx.diplo.de", ...VISA_CENTRES],
    },
  },
  {
    match: /france/,
    d: {
      key: "france",
      name: "France",
      visaDoc: "admission letter (and your Campus France file where Études en France applies)",
      visaUrl: "https://france-visas.gouv.fr",
      work: "Up to 964 hours a year (about 60% of full time).",
      workUrl: "https://www.campusfrance.org/en",
      postStudy: "A residence permit to look for work or start a business after a master's.",
      postStudyUrl: "https://www.campusfrance.org/en",
      arrival: [{ id: "permit", label: "Validate your VLS-TS online within 3 months of arriving", href: "https://administration-etrangers-en-france.interieur.gouv.fr" }],
      living: null,
      visaWeeks: { wait: 3, processing: 3 },
      health: "Register with the French social security for students once enrolled.",
      carCountry: false,
      officialSenders: ["france-visas.gouv.fr", "campusfrance.org", "diplomatie.gouv.fr", "interieur.gouv.fr", ...VISA_CENTRES],
    },
  },
  {
    match: /ireland/,
    d: {
      key: "ireland",
      name: "Ireland",
      visaDoc: "letter of acceptance",
      visaUrl: "https://www.irishimmigration.ie/coming-to-study-in-ireland/",
      work: "Up to 20 hours a week during term and 40 in holidays.",
      workUrl: "https://www.irishimmigration.ie/coming-to-study-in-ireland/",
      postStudy: "The Third Level Graduate Programme (Stamp 1G) lets you stay and work after your degree.",
      postStudyUrl: "https://www.irishimmigration.ie/my-situation-has-changed-since-i-arrived-in-ireland/third-level-graduate-programme/",
      arrival: [{ id: "permit", label: "Register with immigration for your Irish Residence Permit" }],
      living: null,
      visaWeeks: { wait: 2, processing: 8 },
      health: "Private medical insurance is a condition of your permission.",
      carCountry: false,
      officialSenders: ["irishimmigration.ie", "justice.ie", "dfa.ie", ...VISA_CENTRES],
    },
  },
  {
    match: /netherlands|holland/,
    d: {
      key: "netherlands",
      name: "the Netherlands",
      visaDoc: "university's residence permit application (it applies to the IND for you)",
      visaUrl: "https://ind.nl/en/residence-permits/study",
      work: "Up to 16 hours a week with a work permit your employer applies for, or full time in June to August.",
      workUrl: "https://ind.nl/en/residence-permits/study",
      postStudy: "The orientation year lets you stay to look for work after your degree.",
      postStudyUrl: "https://ind.nl/en/residence-permits/work/residence-permit-for-orientation-year",
      arrival: [{ id: "permit", label: "Register with your municipality to get your BSN" }],
      living: null,
      visaWeeks: { wait: 1, processing: 6 },
      health: "Check whether you need Dutch health insurance once you work.",
      carCountry: false,
      officialSenders: ["ind.nl", "netherlandsworldwide.nl", ...VISA_CENTRES],
    },
  },
  {
    match: /new zealand/,
    d: {
      key: "nz",
      name: "New Zealand",
      visaDoc: "offer of place",
      visaUrl: "https://www.immigration.govt.nz",
      work: "Part-time work during term if your visa allows it: check the hours on your visa.",
      workUrl: "https://www.immigration.govt.nz",
      postStudy: "The Post Study Work Visa lets you work after a qualifying degree.",
      postStudyUrl: "https://www.immigration.govt.nz",
      arrival: [{ id: "ird", label: "Get an IRD number before you work", href: "https://www.ird.govt.nz" }],
      living: null,
      visaWeeks: { wait: 1, processing: 6 },
      health: "Medical and travel insurance is a condition of your visa.",
      carCountry: true,
      officialSenders: ["immigration.govt.nz", "govt.nz"],
    },
  },
  {
    match: /china/,
    d: {
      key: "china",
      name: "China",
      visaDoc: "admission notice and JW201 or JW202 form",
      visaUrl: "https://www.visaforchina.cn",
      work: "Part-time work only with your school's approval noted on your residence permit.",
      workUrl: "https://www.visaforchina.cn",
      postStudy: "Graduates need a work permit sponsored by an employer.",
      postStudyUrl: "https://www.visaforchina.cn",
      arrival: [{ id: "permit", label: "Apply for your residence permit within 30 days of arriving" }],
      living: null,
      visaWeeks: { wait: 2, processing: 1 },
      health: "Schools usually require their student insurance.",
      carCountry: false,
      officialSenders: ["visaforchina.cn", "visaforchina.org", "mfa.gov.cn"],
    },
  },
];

const GENERIC: Destination = {
  key: "other",
  name: "your destination",
  visaDoc: "admission letter",
  visaUrl: "",
  work: "Check whether your student visa lets you work, and for how many hours.",
  workUrl: "",
  postStudy: "Check whether the country offers a permit to work after your degree.",
  postStudyUrl: "",
  arrival: [],
  living: null,
  visaWeeks: { wait: 4, processing: 6 },
  health: "Check what health insurance your school and visa require.",
  carCountry: false,
  officialSenders: VISA_CENTRES,
};

export function destinationFor(country: string | null | undefined): Destination {
  const c = fold(country);
  return (c && TABLE.find((t) => t.match.test(c))?.d) || GENERIC;
}

// rough yearly USD for a local amount, for an estimate only (the funding gap says "about"); the official page has
// the real figure
const USD_PER: Record<string, number> = { USD: 1, GBP: 1.27, EUR: 1.08, CAD: 0.72, AUD: 0.65, NZD: 0.6 };
export function roughUsd(amount: number, currency: string): number | null {
  const r = USD_PER[currency.toUpperCase()];
  return r ? Math.round((amount * r) / 100) * 100 : null;
}

// every official sender across destinations: the inbox watcher reads these once a move plan exists
export const ALL_OFFICIAL_SENDERS = [...new Set([...TABLE.flatMap((t) => t.d.officialSenders), ...VISA_CENTRES])];
