// what an admitted international student needs to know about their destination country, beyond the visa steps
// (lib/journey-steps): the school's visa document, work rules while studying, work after the degree, what to do on
// arrival, and the government's minimum for living costs where it publishes one. general rules as the governments
// state them (late 2026); every line carries its official page, and the app always says to confirm there, because
// these rules change. pure, so it's tested.
import type { Step } from "@/lib/journey-steps";

export type Living = {
  amount: number;
  year: number;
  currency: string;
  note: string;
  url: string;
  held?: number; // days in a row it has to have been in the account before they apply
  city?: { match: RegExp; amount: number; year: number; note: string };
  own?: { match: RegExp; note: string };
};

// when these facts were last read on the governments' pages. the worker tells the team when they're due another look
// (visaFactsDue): in december 2026 the uk's amount here was two increases old while the guides had the new one
export const VISA_FACTS_CHECKED = "2026-12-22";
export const VISA_FACTS_EVERY_DAYS = 45;
export const visaFactsDue = (today: string, checked = VISA_FACTS_CHECKED): boolean => Date.parse(`${today}T00:00:00Z`) - Date.parse(`${checked}T00:00:00Z`) > VISA_FACTS_EVERY_DAYS * 86_400_000;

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
  arrival: Step[]; // after landing, beyond registering with the school (lib/journey-steps arrivalSteps puts them in order)
  // the money for living costs the visa asks to see, in its currency (null when the government doesn't set one: the
  // school states it on the visa document). `year` is twelve months at the same rate, for comparing offers: the UK asks
  // for nine. `city`: a different rate there (London). `own`: a place that sets its own (Quebec). the same figures are in
  // the public guides (src/content/guides), and tests/visa-facts.test.ts fails when the two disagree
  living: Living | null;
  // a planning buffer for the visa, in weeks: the wait for an appointment (biometrics or the interview) and the time
  // to decide after it. not an official figure: the move plan uses the times the visa agent read on the official
  // pages (move_plans.facts.visa) as soon as it has them, and says when it's still using these
  visaWeeks: { wait: number; processing: number };
  enterFrom?: number; // the earliest they can land, in days before the course starts
  health: string;
  carCountry: boolean; // students commonly need a car outside the big cities
  officialSenders: string[]; // email domains of the visa system, fee payments and visa centres for this country
};

const fold = (s: string | null | undefined) => (s ?? "").toLowerCase().trim();

// "£10,827", "CA$23,448"
export const inMoney = (amount: number, currency: string) => new Intl.NumberFormat("en-GB", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount);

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
      arrival: [
        // "no later than the program start date listed on your form i-20": after that the school may end the record
        { id: "permit", label: "Check in with the international student office by your first day, so your SEVIS record is active", href: "https://studyinthestates.dhs.gov/2014/07/when-report-changes-your-dso", by: 0 },
        // DHS final rule, in force since 15 september 2026: a fixed date instead of "duration of status"
        { id: "i94", label: "Check the \"admit until\" date on your I-94: it's how long you can stay (up to four years)", href: "https://i94.cbp.dhs.gov" },
      ],
      living: null,
      visaWeeks: { wait: 8, processing: 2 },
      enterFrom: 30,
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
      postStudy: "The Graduate visa lets you stay and work for 18 months after a bachelor's or master's (applications from 1 January 2027), or 3 years after a PhD.",
      postStudyUrl: "https://www.gov.uk/graduate-visa",
      arrival: [
        { id: "evisa", label: "Check your eVisa works with your passport details", href: "https://www.gov.uk/evisa" },
        { id: "gp", label: "Register with a GP (a local doctor)", href: "https://www.nhs.uk/nhs-services/gps/how-to-register-with-a-gp-surgery/" },
      ],
      living: {
        amount: 1203 * 9,
        year: 1203 * 12,
        currency: "GBP",
        note: "£1,203 a month for up to 9 months, held for 28 days in a row",
        held: 28, // and those 28 days end no more than 31 before the application
        url: "https://www.gov.uk/student-visa/money",
        city: { match: /\blondon\b/i, amount: 1570 * 9, year: 1570 * 12, note: "£1,570 a month in London for up to 9 months, held for 28 days in a row" },
      },
      visaWeeks: { wait: 2, processing: 3 },
      enterFrom: 30, // a month, for a course longer than six months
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
      living: {
        amount: 23448,
        year: 23448,
        currency: "CAD",
        note: "for one person for a year, on top of tuition and travel",
        url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada/study-permit/get-documents/financial-support.html",
        own: { match: /\b(montr[eé]al|qu[eé]bec|laval|sherbrooke|gatineau|trois-rivi[eè]res|chicoutimi|rimouski|mcgill|concordia)\b/i, note: "Quebec sets its own amount for living costs, and you need its acceptance certificate (CAQ) before the study permit" },
      },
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
      living: { amount: 29710, year: 29710, currency: "AUD", note: "for one person for a year", url: "https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-listing/student-500#HowTo" },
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
      arrival: [
        { id: "address", label: "Register your address (Anmeldung) within two weeks of moving in", href: "https://www.daad.de/en/study-and-research-in-germany/first-steps-germany/registering/", within: 12 },
        { id: "permit", label: "Apply for your residence permit, before your visa runs out", by: 30 },
      ],
      living: { amount: 11904, year: 11904, currency: "EUR", note: "€992 a month, usually in a blocked account", url: "https://www.auswaertiges-amt.de/en/sperrkonto/388600" },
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
      living: { amount: 10701.6, year: 10701.6, currency: "EUR", note: "€891.80 a month since 1 December 2026; it follows the French minimum wage", url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F2231" },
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
      living: { amount: 10000, year: 10000, currency: "EUR", note: "for the first year, with proof you can fund the later ones", url: "https://www.irishimmigration.ie/coming-to-study-in-ireland/information-on-student-finances/" },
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
      visaUrl: "https://ind.nl/en/residence-permits/study/student-residence-permit-for-university-or-higher-professional-education",
      work: "Up to 16 hours a week with a work permit your employer applies for, or full time in June to August.",
      workUrl: "https://ind.nl/en/residence-permits/study",
      postStudy: "The orientation year lets you stay to look for work after your degree.",
      postStudyUrl: "https://ind.nl/en/residence-permits/work/residence-permit-for-orientation-year",
      arrival: [{ id: "address", label: "Register with your municipality within 5 days of arriving, and get your citizen service number (BSN)", href: "https://www.government.nl/documents/question-and-answer/when-should-i-register-with-the-personal-records-database-as-a-resident", within: 4 }],
      living: { amount: 14011.68, year: 14011.68, currency: "EUR", note: "€1,167.64 a month from 1 January 2027", url: "https://ind.nl/en/news/fees-and-required-amounts-for-2027-known" },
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
      visaUrl: "https://www.immigration.govt.nz/visas/fee-paying-student-visa/",
      work: "Up to 25 hours a week during term if your visa allows work, and full time in scheduled breaks.",
      workUrl: "https://www.immigration.govt.nz/visas/fee-paying-student-visa/",
      postStudy: "The Post Study Work Visa lets you work after a qualifying degree.",
      postStudyUrl: "https://www.immigration.govt.nz",
      arrival: [{ id: "ird", label: "Get an IRD number before you work", href: "https://www.ird.govt.nz" }],
      living: { amount: 20000, year: 20000, currency: "NZD", note: "for a year, or NZ$1,667 a month for shorter study", url: "https://www.immigration.govt.nz/visas/fee-paying-student-visa/" },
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
      arrival: [
        { id: "police", label: "Register your address with the local police within 24 hours of arriving (a hotel does it for you)", within: 1 },
        { id: "permit", label: "Apply for your residence permit within 30 days of arriving", within: 20 },
      ],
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

// place: the school's city, or its name when the city isn't known: London and Quebec have amounts of their own
export function destinationFor(country: string | null | undefined, place?: string | null): Destination {
  const c = fold(country);
  const d = (c && TABLE.find((t) => t.match.test(c))?.d) || GENERIC;
  const l = d.living;
  if (l?.city && place && l.city.match.test(place)) return { ...d, living: { ...l, amount: l.city.amount, year: l.city.year, note: l.city.note } };
  return d;
}
// what the visa asks to see for living costs there, in words. null when the place sets its own and we don't hold it
export const ownRule = (d: Destination, place: string | null | undefined): string | null => (d.living?.own && place && d.living.own.match.test(place) ? d.living.own.note : null);

// rough yearly USD for a local amount, for an estimate only (the funding gap says "about"); the official page has
// the real figure
// ECB reference rates, 14 december 2026, rounded
const USD_PER: Record<string, number> = { USD: 1, GBP: 1.29, EUR: 1.08, CAD: 0.69, AUD: 0.65, NZD: 0.54 };
export function roughUsd(amount: number, currency: string): number | null {
  const r = USD_PER[currency.toUpperCase()];
  return r ? Math.round((amount * r) / 100) * 100 : null;
}

// every official sender across destinations: the inbox watcher reads these once a move plan exists
export const ALL_OFFICIAL_SENDERS = [...new Set([...TABLE.flatMap((t) => t.d.officialSenders), ...VISA_CENTRES])];
