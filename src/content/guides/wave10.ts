import type { Guide } from "../types";

// guides written from the questions behind Google and ChatGPT landings (Dec 2026) and from the interest in
// Mauritius and Australia as study destinations. every date and figure was checked on its official page on
// 11 December 2026; facts that couldn't be confirmed on an official page were left out.

const U = "2026-12-11";
const AFRICA_PRICE = "In Africa, Ivyward's checked shortlist is free and ₦10,000 (or the local equivalent) buys 60 credits, with no subscription: an application uses 10.";

const MASS = "https://tertiaryeducation.govmu.org/te/index.php/mass/";
const MASS_CALL = "https://tertiaryeducation.govmu.org/te/wp-content/uploads/2026/10/Call-for-Application-2027.pdf";
const MASS_GH = "https://scholarships.gov.gh/opportunities/the-mauritius-africa-scholarship-scheme-20262027-academic-year";
const UOM_INTL = "https://www.uom.ac.mu/index.php/international-students";
const UOM_VISA = "https://uom.ac.mu/index.php/visa";
const UOM_WORK = "https://uom.ac.mu/index.php/work-and-study";
const AU_500 = "https://www.studyaustralia.gov.au/en/plan-your-move/your-guide-to-visas/student-visa-subclass-500";
const AU_OCT = "https://immi.homeaffairs.gov.au/Visa-subsite/files/changes-to-student-visa-applications-factsheet.pdf";
const AU_FUNDS = "https://www.legislation.gov.au/F2019L01366/2024-05-10/2024-05-10/text/original/epub/OEBPS/document_1/document_1.html";
const AU_485 = "https://www.studyaustralia.gov.au/en/plan-your-move/your-guide-to-visas/temporary-graduate-visa-subclass-485";
const AU_PRICE = "https://immi.homeaffairs.gov.au/visas/getting-a-visa/fees-and-charges/current-visa-pricing";
const AAS_2027 = "https://www.studyaustralia.gov.au/en/tools-and-resources/news/australia-awards-scholarships-applications-2027";
const AAS_AFRICA = "https://australiaawardsafrica.org/resources/Africa-Profile-2027-Intake.pdf";
const KAUST_DATES = "https://admissions.kaust.edu.sa/how-to-apply/admission-timelines";
const KAUST_MS = "https://admissions.kaust.edu.sa/study/master's-degree";
const MBZUAI = "https://mbzuai.ac.ae/admissions/graduate-masters-admissions";

export const mauritius: Guide = {
  slug: "study-in-mauritius",
  title: "Studying in Mauritius as an international student",
  seoTitle: "Study in Mauritius: universities, permit and costs",
  description:
    "How African and other international students get into a university in Mauritius: public universities, the August intake, the student entry permit, the MUR 150,000 proof of funds and the Government of Mauritius scholarship.",
  category: "Countries",
  updated: U,
  keywords: ["study in Mauritius", "University of Mauritius international students", "Mauritius student visa", "Mauritius student permit requirements", "study in Mauritius for African students", "Mauritius scholarship"],
  answer:
    "You apply directly to the university, mostly for an August start, and once enrolled you apply online for a student entry permit before you travel, then for a residence permit after you arrive. The permit asks for proof of at least MUR 150,000 in funds, a police certificate and a full medical report. Citizens of African Union and African Commonwealth countries can also apply for the Government of Mauritius scholarship, which covers tuition, a living allowance and return airfare at public universities; the 2027 round closes on 31 March 2027.",
  body: `
## Why students choose Mauritius

Mauritius teaches in English and French, sits within a few hours' flight of most of Southern and Eastern Africa, and its government funds students from across Africa to study at its public universities through the [Mauritius–Africa Scholarship Scheme](/guides/mauritius-africa-scholarship-scheme-2027).

## Where you can study

The public institutions that take part in the government scholarship are:

- University of Mauritius
- University of Technology, Mauritius
- Université des Mascareignes
- Academy of Design and Innovation
- Mahatma Gandhi Institute and Rabindranath Tagore Institute
- Polytechnics Mauritius
- Mauritius Institute of Education (postgraduate only)

Several foreign universities also run campuses on the island. If you choose a private provider, check with it that the programme is approved in Mauritius and recognised where you plan to work.

## Intakes and applying

The main intake is in **August**. You apply to the university itself: the University of Mauritius takes international applications through its own online portal, and for its August 2026 intake it accepted them until **10 April 2026** after an extension. Its 2027 dates had not been posted on 11 December 2026, so check its international students page.

## The student permit

1. **Enrol first.** After it enrols you, the university gives you a student enrolment key.
2. **Apply online** for a provisional student entry permit through the government's NELS portal, using that key. **Don't travel before the permit is issued**: the University of Mauritius warns that students who arrive without one may be sent home.
3. **After you arrive**, apply for a student residence permit. The provisional permit is valid for three months at first.

Documents the University of Mauritius lists for the permit:

- Passport valid for your whole programme, and a recent photo
- Your offer letter and your acceptance letter
- A police or character certificate issued in the last six months, in English or French
- **Proof of funds** showing a closing balance of at least **MUR 150,000**, plus a sponsor's letter and ID if someone else pays
- Proof of accommodation in Mauritius
- A full medical report with blood tests and a chest X-ray, plus extra tests for applicants from some countries, including Nigeria and India

## Working while you study

International students may be allowed to work up to **20 hours a week**. At the University of Mauritius you ask for permission through the Admissions and Student Records Office, which sends your request to the ministry.

## Funding

- **Mauritius–Africa Scholarship Scheme:** for citizens of African Union and African Commonwealth countries at public institutions. It covers tuition, a contribution to living expenses and return airfare. For 2027 it funds diplomas, bachelor's degrees, MPhil and PhD, not taught master's. [See the full guide](/guides/mauritius-africa-scholarship-scheme-2027).
- **University scholarships:** the University of Mauritius lists its own scholarships and assistance on its site; conditions vary.

## How Ivyward helps

${AFRICA_PRICE} The agents shortlist programmes and scholarships you're eligible for, keep each deadline, draft and fact-check your statements and fill in each portal. You review and sign everything.
`,
  faq: [
    ["How much money do I need to show for a Mauritius student permit?", "The University of Mauritius lists proof of funds with a closing balance of at least MUR 150,000, through certified bank statements or an attestation, plus a sponsor's letter and ID if someone else pays."],
    ["Can I travel to Mauritius and apply for the student permit there?", "No. You apply online for a provisional student entry permit after you enrol and must have it before you travel. You then apply for the residence permit once you arrive."],
    ["Can international students work in Mauritius?", "Yes, up to 20 hours a week, with permission requested through your university."],
    ["Is there a scholarship to study in Mauritius?", "Yes. The Government of Mauritius funds African students at public institutions through the Mauritius–Africa Scholarship Scheme. The 2027 round takes soft copies until 17 March 2027 and hard copies until 31 March 2027, through a nominating agency in your country."],
  ],
  sources: [
    ["University of Mauritius: visa and permit requirements", UOM_VISA],
    ["University of Mauritius: work and study", UOM_WORK],
    ["University of Mauritius: international students", UOM_INTL],
    ["Ministry of Tertiary Education, Science and Research: Mauritius–Africa Scholarship Scheme", MASS],
    ["Ghana Scholarships Authority: participating Mauritian institutions", MASS_GH],
  ],
  related: ["mauritius-africa-scholarship-scheme-2027", "scholarships-for-nigerian-and-african-students", "affordable-countries-to-study-abroad", "student-visa-proof-of-funds"],
};

export const mauritiusScholarship: Guide = {
  slug: "mauritius-africa-scholarship-scheme-2027",
  title: "Mauritius–Africa Scholarship Scheme 2027: who can apply and how",
  seoTitle: "Mauritius–Africa Scholarship 2027: dates and how to apply",
  description:
    "The Government of Mauritius scholarship for African students in 2027: who is eligible, the age limits, what it covers, the 17 and 31 March 2027 deadlines and how nomination works.",
  category: "Funding",
  updated: U,
  keywords: ["Mauritius Africa Scholarship Scheme 2027", "Government of Mauritius scholarship", "Mauritius scholarship for African students", "MASS 2027", "fully funded scholarship in Mauritius"],
  answer:
    "The Mauritius–Africa Scholarship Scheme pays tuition, a contribution to living expenses and return airfare for citizens of African Union and African Commonwealth countries at public institutions in Mauritius. For programmes starting in 2027 it funds diplomas, bachelor's degrees, MPhil and PhD. You first apply to the programme, then send the scholarship form through the nominating agency in your own country: soft copies are due by 17 March 2027 and hard copies by 31 March 2027.",
  body: `
## Who can apply

- **Citizenship:** resident citizens of active African Union member states or African Commonwealth countries.
- **Age, on 1 January 2028:** undergraduates must be over 18 and not yet 26; MPhil and PhD applicants must not yet be 40.
- **Study:** full-time, on-campus programmes at public higher education institutions in Mauritius.

## What it covers

- Tuition fees
- A contribution to living expenses
- Return airfare by the most economical route, at the start and end of your studies

The call doesn't publish the size of the living allowance.

## Levels funded for 2027

Undergraduate Diploma, National Diploma in Nursing, Undergraduate Degree, MPhil, MPhil/PhD and PhD. **Taught master's degrees aren't in the 2027 list**, although some summaries online still say so.

## How to apply

1. **Apply for your programme first** at a public institution in Mauritius for the 2027 academic year. The scholarship needs proof that you applied.
2. **Fill in the official 2027 form** on the ministry's site, electronically, then print it. Other forms aren't accepted.
3. **Go through your country's nominating agency**, usually the ministry of education or a scholarship board. It completes and endorses Section 5 of the form and can nominate **at most 15 candidates**.
4. **Meet both deadlines:** soft copies by **17 March 2027**, hard copies by **31 March 2027**.

MPhil and PhD applicants also need a research plan and should contact a proposed supervisor in Mauritius before applying.

## Where to send it

The Permanent Secretary, Ministry of Tertiary Education, Science and Research, Level 12, SICOM Tower, Ebene Cybercity, Ebene, Mauritius. Applications that don't come through a nominating agency aren't considered, and the ministry makes the final decision.

## How Ivyward helps

${AFRICA_PRICE} The agents check your eligibility, keep both deadlines and the nomination step in your plan, and draft and fact-check your research plan and statements. You review and sign everything.
`,
  faq: [
    ["When is the Mauritius–Africa Scholarship deadline for 2027?", "Soft copies of all documents are due by 17 March 2027 and hard copies by 31 March 2027, sent through your country's nominating agency."],
    ["Does the Mauritius scholarship fund a master's degree?", "For 2027 it funds diplomas, bachelor's degrees, MPhil, MPhil/PhD and PhD at public institutions. Taught master's degrees aren't listed."],
    ["What is the age limit for the Mauritius–Africa Scholarship?", "On 1 January 2028, undergraduates must be over 18 and not yet 26, and MPhil or PhD applicants must not yet be 40."],
    ["Can I apply directly to the Mauritian government?", "No. Your application must go through the nominating agency in your country of citizenship, which can endorse at most 15 candidates."],
  ],
  sources: [
    ["Ministry of Tertiary Education, Science and Research: Mauritius–Africa Scholarship Scheme 2027", MASS],
    ["Call for Applications 2027", MASS_CALL],
    ["Ghana Scholarships Authority: participating Mauritian institutions (2026 call)", MASS_GH],
  ],
  related: ["study-in-mauritius", "scholarships-for-nigerian-and-african-students", "scholarship-age-limits", "fully-funded-scholarships-2027"],
};

export const australiaAwards: Guide = {
  slug: "australia-awards-scholarships",
  title: "Australia Awards Scholarships: who qualifies and when to apply",
  seoTitle: "Australia Awards Scholarships: eligibility and dates",
  description:
    "What the Australia Government's Australia Awards Scholarships cover, the rules for African applicants (25 or older, five years' work, IELTS 6.5), the February to April window and the two-year return rule.",
  category: "Funding",
  updated: U,
  keywords: ["Australia Awards Scholarships", "Australia Awards Africa", "fully funded scholarship Australia", "Australia Awards 2028", "Australian government scholarship for Africans"],
  answer:
    "Australia Awards Scholarships pay full tuition, return airfare, an establishment allowance, a fortnightly living contribution and health cover for students from selected developing countries. The round for 2027 starts ran from 1 February to 30 April 2026 and has closed. In Africa the awards have been for master's study, and applicants needed to be at least 25, have five years' relevant work experience, be employed, and score IELTS 6.5 with no band under 6.0. Scholars must leave Australia for at least two years afterwards.",
  body: `
## What the scholarship covers

- Full tuition fees
- Return air travel
- An establishment allowance for accommodation, textbooks and study materials
- A fortnightly contribution to living expenses
- Overseas Student Health Cover
- Academic and language support

## Who can apply from Africa

For the 2027 intake, Australia Awards Africa took applications from citizens of Algeria, Angola, Botswana, Côte d'Ivoire, the DR Congo, Egypt, Ethiopia, Ghana, Guinea, Kenya, Madagascar, Malawi, Mauritius, Morocco, Mozambique, Namibia, Nigeria, Rwanda, Sierra Leone, South Africa, Tanzania, The Gambia, Uganda, Zambia and Zimbabwe. Applicants had to:

- Be at least **25** on 1 February 2027
- Have at least **five years** of work experience after graduating, in a field related to the study
- Be **employed** when applying, and apply from their home country
- Score at least **IELTS 6.5 with no band below 6.0**, or the TOEFL or PTE equivalent

Priority fields were agriculture and food security, climate change, foreign policy and international security, gender, disability and social inclusion, and mining and energy.

## When to apply

The round for 2027 starts opened on **1 February 2026** and closed on **30 April 2026**. Applications go through the Australian government's online system, OASIS. The 2028 round's dates hadn't been published on 11 December 2026; if it follows the same pattern, prepare your references and English test before February.

## The two-year rule

Scholars sign a contract and must leave Australia for **at least two years** after the scholarship ends.

## How Ivyward helps

${AFRICA_PRICE} The agents check your eligibility, track when the next round opens, and draft and fact-check your answers from your record. You review and sign everything.
`,
  faq: [
    ["When do Australia Awards applications open?", "The round for 2027 starts opened on 1 February 2026 and closed on 30 April 2026. The 2028 round's dates weren't published as of 11 December 2026."],
    ["What is the age limit for Australia Awards Africa?", "There's a minimum, not a maximum: for the 2027 intake, applicants had to be at least 25 on 1 February 2027."],
    ["Do I need work experience for Australia Awards?", "In Africa, yes: at least five years after graduating, in a field related to your study, and you must be employed when you apply."],
    ["Can I stay in Australia after an Australia Award?", "No. Scholars must leave Australia for at least two years after the scholarship ends."],
  ],
  sources: [
    ["Study Australia: Australia Awards Scholarships applications for 2027", AAS_2027],
    ["Australia Awards Africa: Africa profile, 2027 intake", AAS_AFRICA],
  ],
  related: ["study-in-australia", "fully-funded-masters-scholarships-international-students", "scholarship-age-limits", "fully-funded-scholarships-2027"],
};

export const middleEastFunded: Guide = {
  slug: "fully-funded-masters-in-the-middle-east",
  title: "Fully funded master's in the Middle East: KAUST and MBZUAI for 2027",
  seoTitle: "Fully funded master's in the Middle East (2027 dates)",
  description:
    "Two universities in the Gulf that fund admitted master's students in full: what KAUST and MBZUAI pay, and their Fall 2027 deadlines of 15 December 2026 and 3 January 2027.",
  category: "Funding",
  updated: U,
  keywords: ["fully funded masters in Middle East", "KAUST fellowship 2027", "MBZUAI scholarship", "fully funded masters Saudi Arabia", "fully funded masters UAE", "fully funded master's in AI"],
  answer:
    "KAUST in Saudi Arabia and MBZUAI in Abu Dhabi fund admitted master's students in full. KAUST's fellowship covers tuition, housing, health insurance and relocation for all admitted master's students, and its Fall 2027 deadline is 3 January 2027. MBZUAI's master's scholarship pays free tuition, a monthly stipend of AED 15,500 for international students, a yearly flight home and health insurance; most programmes close on 15 December 2026.",
  body: `
## KAUST (King Abdullah University of Science and Technology, Saudi Arabia)

- **Funding:** every admitted master's student gets the KAUST Fellowship, which covers tuition, housing, health insurance and relocation support. Students who already have outside sponsorship may not be eligible.
- **Length:** 1.5 years, or 2 years with a thesis.
- **Fall 2027 dates:** applications opened on 28 September 2026 and close on **3 January 2027**; decisions come on 25 February 2027 and classes start on 29 August 2027. KAUST says these dates may move.

## MBZUAI (Mohamed bin Zayed University of Artificial Intelligence, Abu Dhabi)

- **Funding:** master's scholarships are awarded on merit and research fit. They pay free tuition, a **monthly stipend of AED 15,500** for international students, one return flight home a year, health insurance, and a UAE residence visa and Emirates ID where eligible.
- **The exception:** the Master in Applied Artificial Intelligence is fee-paying (AED 170,000 in total) and gets no university funding.
- **Dates:** most programmes close on **15 December 2026** at 5pm Gulf time, with decisions by 31 March 2027. Computational Biology closes on 22 January 2027.
- **Fee:** AED 200 after the screening exam, waived if you score 75% or above or enrol.

## Other routes in the region

Some programmes elsewhere in the region are funded through scholarships rather than by the university. See [fully funded programmes in the Middle East](/programmes/middle-east/fully-funded) for the list Ivyward tracks.

## How Ivyward helps

Ivyward's checked shortlist is free. The agents find the funded programmes you qualify for, keep each deadline, draft and fact-check your statements and fill in each portal. You review and sign everything.
`,
  faq: [
    ["Is KAUST fully funded for master's students?", "Yes. All admitted master's students get the KAUST Fellowship, which covers tuition, housing, health insurance and relocation support. Students with outside sponsorship may not be eligible."],
    ["What is the KAUST deadline for Fall 2027?", "3 January 2027 for master's and PhD applicants, with decisions on 25 February 2027. KAUST says the dates may change."],
    ["How much is the MBZUAI stipend?", "AED 15,500 a month for international master's students, with free tuition, a yearly flight home and health insurance."],
    ["When is the MBZUAI application deadline?", "15 December 2026 at 5pm Gulf time for most graduate programmes; Computational Biology closes on 22 January 2027."],
  ],
  sources: [
    ["KAUST: admission timelines 2026–2027", KAUST_DATES],
    ["KAUST: master's degree", KAUST_MS],
    ["MBZUAI: graduate master's admissions", MBZUAI],
  ],
  related: ["fully-funded-masters-scholarships-international-students", "fully-funded-scholarships-2027", "scholarships-for-engineering-and-computer-science", "scholarships-closing-january-to-march-2027"],
};

export const australia2027: Guide = {
  slug: "study-in-australia",
  title: "Studying a master's in Australia as an international student",
  seoTitle: "Master's in Australia: intakes, visa rules and costs",
  description:
    "How Australian applications and intakes work, the student visa rules that changed on 2 October 2026, the AUD 29,710 living-cost requirement, work hours, post-study work and funding.",
  category: "Countries",
  updated: U,
  keywords: ["masters in Australia", "study in Australia for international students", "Australia student visa 2027", "subclass 500 financial requirement", "Australia student visa changes October 2026", "Australia Awards", "Temporary Graduate visa 485"],
  answer:
    "You apply directly to Australian universities, mainly for February and July starts, and use the Confirmation of Enrolment they send to apply for the student visa (subclass 500). The visa asks you to show AUD 29,710 a year for living costs plus tuition and travel. Since 2 October 2026 most applicants must apply from outside Australia and can no longer bring a partner or children unless an exemption applies, such as PhD study or a foreign government scholarship. Students can work up to 48 hours a fortnight during term.",
  body: `
## Intakes and applying

- Two main intakes: **February** (Semester 1) and **July** (Semester 2); some courses start at other times.
- Apply on the university's own site, usually three to six months before the start.
- After you accept an offer and pay the deposit, the university issues a **Confirmation of Enrolment (CoE)**, which you need for the visa.

## The student visa (subclass 500)

- **Money:** AUD 29,710 for 12 months of living costs for a single applicant, plus your first year's tuition and travel. A partner adds AUD 10,394 and each child AUD 4,449.
- **Genuine Student requirement:** you explain why you chose this course and Australia.
- **Health cover:** you arrange Overseas Student Health Cover before you apply.
- **Visa fee:** it has risen several times; check the Department of Home Affairs' current visa pricing before you budget.

## What changed on 2 October 2026

- **Apply from outside Australia.** Most people in Australia on another temporary visa can no longer apply for a student visa onshore, and offshore applicants must be outside Australia when they apply and when the visa is granted.
- **Family.** Offshore applicants can no longer include a partner or children unless they're doing a PhD, are sponsored by DFAT or Defence, hold a foreign government scholarship, or come from a Pacific or ASEAN country. Current student visa holders can no longer add family members later.
- Applications lodged before 2 October 2026 are assessed under the old rules.

## Working while you study

You can work up to **48 hours a fortnight** while your course is in session, and without a limit during scheduled breaks. Research master's and PhD students can work without a limit once their course starts.

## After you graduate

The Temporary Graduate visa (subclass 485) lets you stay and work after a degree. You must be **35 or under** when you apply, unless an exception applies, have held a student visa in the last six months, and apply from inside Australia. How long you can stay depends on your qualification.

## Funding

- **Australia Awards Scholarships** pay tuition, flights, living costs and health cover for students from selected developing countries. [See who qualifies and when](/guides/australia-awards-scholarships).
- **Research Training Program scholarships** fund many research master's and PhDs.
- University merit scholarships for coursework master's are usually partial.

## How Ivyward helps

Ivyward includes Australian programmes when Australia is one of your regions, fills in each university's application and finds the scholarships you qualify for. You review and sign everything.
`,
  faq: [
    ["How much money do I need for an Australian student visa?", "AUD 29,710 for 12 months of living costs for a single applicant, plus first-year tuition and travel. A partner adds AUD 10,394 and each child AUD 4,449."],
    ["Can I bring my family on an Australian student visa?", "Since 2 October 2026, offshore applicants can't include a partner or children unless an exemption applies, such as PhD study, DFAT or Defence sponsorship, a foreign government scholarship, or Pacific or ASEAN citizenship."],
    ["How many hours can international students work in Australia?", "Up to 48 hours a fortnight while the course is in session, and without a limit during scheduled breaks."],
    ["What is the age limit for Australia's post-study work visa?", "You must be 35 or under when you apply for the Temporary Graduate visa (subclass 485), unless an exception applies."],
  ],
  sources: [
    ["Department of Home Affairs: changes to student visa applications from 2 October 2026", AU_OCT],
    ["Study Australia: student visa (subclass 500)", AU_500],
    ["Federal Register of Legislation: evidence of financial capacity (LIN 19/198)", AU_FUNDS],
    ["Study Australia: Temporary Graduate visa (subclass 485)", AU_485],
    ["Department of Home Affairs: current visa pricing", AU_PRICE],
  ],
  related: ["australia-awards-scholarships", "student-visa-proof-of-funds", "post-study-work-visas-by-country", "fully-funded-phd-how-funding-works"],
};
