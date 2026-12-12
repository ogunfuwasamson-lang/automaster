import type { Guide } from "../types";

// batch 2 of the topics visitors from Google and AI assistants asked about that no guide covered (Dec 2026):
// Bangladesh, Sri Lanka, Cameroon, Somalia, Vietnam, Latin America, applying to Manchester and Warwick, business
// analytics and finance master's in the USA, engineering master's in Europe, and MBA and finance master's in Europe.
// every date and figure was read on its official page on 12 December 2026; anything an official page didn't
// confirm was left out.

const U = "2026-12-12";

const CHEVENING_TIMELINE = "https://www.chevening.org/scholarships/application-timeline/";
const CHEVENING_ELIG = "https://chevening.org/resource-hub/guidance/eligibility/";
const CSC_UK = "https://cscuk.fcdo.gov.uk/scholarships/commonwealth-masters-scholarships/";
const CSC_PHD = "https://cscuk.fcdo.gov.uk/scholarships/commonwealth-phd-scholarships/";
const CSC_AGENCIES = "https://cscuk.fcdo.gov.uk/national-nominating-agencies/";
const ERASMUS_CAT = "https://www.eacea.ec.europa.eu/scholarships/erasmus-mundus-catalogue_en";
const MANAAKI_COUNTRIES = "https://www.nzscholarships.govt.nz/check-eligible-countries/";
const EPOS = "https://www2.daad.de/deutschland/stipendium/datenbank/en/21148-scholarship-database/?status=&origin=&subjectGrps=&daad=&intention=&q=development&page=1&detail=50076777";
const SH_PARTNERS = "https://stipendiumhungaricum.hu/partners/";
const SH_NEWS = "https://stipendiumhungaricum.hu/news/stipendium-hungaricum-scholarship-applications-opening-soon/";
const TURKIYE_CAL = "https://www.turkiyeburslari.gov.tr/calendar";
const TURKIYE_PROGRAMS = "https://www.turkiyeburslari.gov.tr/scholarshipsprograms";
const YTB_ISDB = "https://www.turkiyeburslari.gov.tr/announcements/ytb-islamic-development-bank-isdb-joint-scholarship-program-2026-applicaiton-period-122";
const YTB_ISDB_LIST = "https://storagetbbsweb.blob.core.windows.net/tbbsweb/Contents/ListofCountriesProgramsandDepartments.pdf";
const EIFFEL = "https://www.campusfrance.org/en/eiffel-scholarship-program-of-excellence";
const JJ = "https://www.worldbank.org/en/programs/scholarships/jj-wbgsp";
const JJ_COUNTRIES = "https://www.worldbank.org/en/programs/scholarships/brief/countries-eligible-for-jjwbgsp-scholarship";
const GKS_BOARD = "https://www.studyinkorea.go.kr/ko/notice/scholarshipsList.do?boardSort=3";
const US_FR = "https://www.govinfo.gov/content/pkg/FR-2025-12-19/html/2025-23570.htm";
const US_FACT = "https://www.whitehouse.gov/fact-sheets/2025/12/fact-sheet-president-donald-j-trump-further-restricts-and-limits-the-entry-of-foreign-nationals-to-protect-the-security-of-the-united-states/";
const UK_GRADUATE = "https://www.gov.uk/graduate-visa";
const UK_MONEY = "https://www.gov.uk/student-visa/money";
const HBKU_ADMIT = "https://www.hbku.edu.qa/en/admissions";
const HBKU_FUND = "https://www.hbku.edu.qa/scholarship";
const MCF = "https://mastercardfdn.org/en/what-we-do/our-programs/mastercard-foundation-scholars-program/";

// ---------------------------------------------------------------- Bangladesh

const CHEVENING_BD = "https://www.chevening.org/scholarship/bangladesh/";
const AA_BD = "https://www.australiaawardsbangladesh.org/";
const MEXT_BD = "https://www.bd.emb-japan.go.jp/itpr_ja/00_000706.html";
const MEXT_BD_GENERAL = "https://www.bd.emb-japan.go.jp/itpr_en/scholarshipnotice.html";
const CF_BD = "https://www.bangladesh.campusfrance.org/";

export const bangladesh: Guide = {
  slug: "scholarships-for-bangladeshi-students",
  title: "Scholarships for Bangladeshi students to study abroad: Commonwealth, Chevening, World Bank and more",
  seoTitle: "Scholarships for Bangladeshi students (2027)",
  description:
    "The scholarships Bangladeshis can use for a master's or PhD abroad: Commonwealth master's and PhD, Chevening, the World Bank's JJ/WBGSP (opens 18 January 2027), Australia Awards (reopens early 2027), MEXT, Hungary and Türkiye.",
  category: "Funding",
  updated: U,
  keywords: ["scholarships for Bangladeshi students", "Commonwealth scholarship Bangladesh", "Chevening Bangladesh", "JJWBGSP Bangladesh", "Australia Awards Bangladesh", "MEXT Bangladesh", "fully funded scholarships Bangladesh"],
  answer:
    "Bangladeshis can apply for most of the big funded routes: Commonwealth Master's and PhD Scholarships in the UK, Chevening, the World Bank's Joint Japan scholarship, Australia Awards, MEXT, Stipendium Hungaricum and Türkiye Bursları. The next windows that open are the World Bank scholarship (18 January to 26 February 2027), Türkiye Bursları (usually 10 January to 20 February) and Australia Awards Bangladesh, which says it reopens in early 2027. Commonwealth and Chevening closed in October 2026 for 2027 entry.",
  body: `
## Opening next

| Scholarship | Where | Next window |
|---|---|---|
| [Joint Japan/World Bank (JJ/WBGSP)](/scholarships/joint-japan-world-bank) | Partner universities worldwide | 18 January to 26 February 2027, then 29 March to 21 May 2027 |
| [Türkiye Bursları](/scholarships/turkiye-burslari) | Türkiye | Usually 10 January to 20 February; the 2027 round isn't announced yet |
| [Stipendium Hungaricum](/scholarships/stipendium-hungaricum) | Hungary | 2027/28 announced as opening soon on 26 November 2026 |
| Australia Awards Bangladesh | Australia | Closed now; it says it reopens in early 2027 |
| [Eiffel](/scholarships/eiffel-excellence) | France | Your French university applies for you by 6 January 2027 |
| [Erasmus Mundus](/scholarships/erasmus-mundus) | Europe | Most programmes take applications from October to January |

## Commonwealth Scholarships

Bangladesh is on the list for both Commonwealth Master's Scholarships and Commonwealth PhD Scholarships (the PhD awards are for least developed countries and fragile states). The 2027/28 rounds closed at 16:00 BST on 20 October 2026, and outcomes are expected by July 2027.

You don't apply to the UK directly. In Bangladesh the nominating agency is the Secondary and Higher Education Division of the Ministry of Education, which picks the candidates it sends to the Commission. Watch the ministry's notices from mid-2027 for the 2028/29 round. See [Commonwealth Scholarships 2027](/guides/commonwealth-scholarships-2027).

## Chevening

Chevening Bangladesh's 2027-2028 round is closed. It opened in August 2026 and closed in October 2026; shortlisted candidates are told in mid-February 2027, interviews run from March to April, and results come in mid-June. You need at least two years' work experience (2,800 hours), an undergraduate degree that gets you into a UK master's, and applications to three eligible UK courses. See [Chevening 2027-2028](/guides/chevening-scholarship-2027-2028).

## World Bank: JJ/WBGSP

Bangladesh is on the World Bank's list of countries eligible for the Joint Japan/World Bank Graduate Scholarship in 2027. The windows for developing-country nationals are 18 January to 26 February 2027 (Window 1 programmes) and 29 March to 21 May 2027 (Window 2). It funds a development-related master's at a partner university, and you need work experience in development.

## Australia Awards Bangladesh

Applications are closed now, and the programme says they reopen in early 2027. The page doesn't give exact dates yet.

## Japan: MEXT

Every 2027 MEXT category through the Embassy of Japan in Dhaka is closed. For the 2027 round, Research Students had to be born on or after 2 April 1992, and applications went through Bangladesh's Ministry of Education. The embassy's general page describes the usual pattern: applications to the ministry in May, then the written exam and interview in June and July. See [MEXT 2027](/guides/mext-scholarship-2027).

## Hungary and Türkiye

- **Stipendium Hungaricum:** Bangladesh is a sending partner. The 2027/28 call is announced but not yet open.
- **Türkiye Bursları:** open to citizens of every country, for master's applicants under 30 and PhD applicants under 35. The general window has been 10 January to 20 February.
- **YTB–IsDB joint scholarship:** on the 2026 country list, Bangladesh was listed for associate, bachelor's and PhD study but not for a master's.

See [Hungary and Türkiye on scholarship](/guides/study-in-hungary-and-turkiye-on-scholarship).

## Germany, France and Korea

- **DAAD EPOS:** development-related master's and PhD courses in Germany for graduates from developing countries with at least two years' work experience. The monthly payment is €992 for graduates, and you can apply to up to three courses, each with its own deadline. See [DAAD 2027](/guides/daad-scholarships-2027).
- **France:** Campus France Bangladesh runs the Études en France application. The Eiffel scholarship is open to Bangladeshis, but the French university applies for you.
- **Korea:** the 2027 Global Korea Scholarship graduate call isn't posted yet. See [GKS 2027](/guides/global-korea-scholarship-2027).

## Not open to Bangladeshis

Manaaki New Zealand Scholarships don't list Bangladesh as an eligible country.
`,
  faq: [
    ["Who nominates Bangladeshi candidates for Commonwealth Scholarships?", "The Secondary and Higher Education Division of Bangladesh's Ministry of Education. You apply through it, not directly to the UK, and the 2027/28 round closed on 20 October 2026."],
    ["Can Bangladeshis apply for the World Bank's JJ/WBGSP in 2027?", "Yes. Bangladesh is on the 2027 eligible list, and the windows are 18 January to 26 February 2027 and 29 March to 21 May 2027."],
    ["Is Manaaki New Zealand open to Bangladeshi students?", "No. Bangladesh isn't on the Manaaki New Zealand eligible-country list."],
  ],
  sources: [
    ["Commonwealth Master's Scholarships", CSC_UK],
    ["Commonwealth PhD Scholarships", CSC_PHD],
    ["CSC: national nominating agencies", CSC_AGENCIES],
    ["Chevening in Bangladesh", CHEVENING_BD],
    ["Chevening: application timeline", CHEVENING_TIMELINE],
    ["Chevening: eligibility", CHEVENING_ELIG],
    ["World Bank: JJ/WBGSP", JJ],
    ["World Bank: countries eligible in 2027", JJ_COUNTRIES],
    ["Australia Awards Bangladesh", AA_BD],
    ["Embassy of Japan in Bangladesh: MEXT 2027", MEXT_BD],
    ["Embassy of Japan in Bangladesh: scholarship notice", MEXT_BD_GENERAL],
    ["Stipendium Hungaricum: partners", SH_PARTNERS],
    ["Stipendium Hungaricum: applications opening soon", SH_NEWS],
    ["Türkiye Scholarships: programmes", TURKIYE_PROGRAMS],
    ["Türkiye Scholarships: calendar", TURKIYE_CAL],
    ["YTB–IsDB joint scholarship: 2026 country list", YTB_ISDB_LIST],
    ["DAAD: EPOS development-related postgraduate courses", EPOS],
    ["Campus France Bangladesh", CF_BD],
    ["Campus France: Eiffel scholarship", EIFFEL],
    ["Study in Korea: scholarship notices", GKS_BOARD],
    ["Manaaki New Zealand: eligible countries", MANAAKI_COUNTRIES],
    ["EACEA: Erasmus Mundus catalogue", ERASMUS_CAT],
  ],
  related: ["commonwealth-scholarships-2027", "chevening-scholarship-2027-2028", "scholarships/joint-japan-world-bank", "scholarships-for-indian-students", "scholarships-for-pakistani-students"],
};

// ---------------------------------------------------------------- Sri Lanka

const CHEVENING_LK = "https://www.chevening.org/scholarship/sri-lanka/";
const AA_LK = "https://www.australiaawardssrilanka.org/";
const CGS_LK_MASTERS = "https://www.mohe.gov.lk/images/pdf/Chinese_Web_Notice_2027_28_PG_Masters.pdf";
const CGS_LK_PHD = "https://www.mohe.gov.lk/images/pdf/Chinese_Web_Notice_2027_28_PG_PhD.pdf";
const MEXT_LK = "https://www.mohe.gov.lk/images/pdf/Japanese_Government_Web_pub.pdf";
const MEXT_TYPES = "https://www.studyinjapan.go.jp/en/planning/scholarship/types/";
const HCI_LK = "https://www.hcicolombo.gov.in/page/1-education-scholarship/";
const ICCR_LK = "https://www.mohe.gov.lk/images/pdf/ICCR_Webnotice1.pdf";

export const sriLanka: Guide = {
  slug: "scholarships-for-sri-lankan-students",
  title: "Scholarships for Sri Lankan students to study abroad: Commonwealth, Chevening, India, China and more",
  seoTitle: "Scholarships for Sri Lankan students (2027)",
  description:
    "The scholarships Sri Lankans can use to study abroad: Commonwealth master's and PhD, Chevening, India's ICCR awards (nominations around mid-March), the Chinese Government Scholarship, MEXT, Australia Awards and Hungary.",
  category: "Funding",
  updated: U,
  keywords: ["scholarships for Sri Lankan students", "Commonwealth scholarship Sri Lanka", "Chevening Sri Lanka", "ICCR scholarship Sri Lanka", "Chinese Government Scholarship Sri Lanka", "Australia Awards Sri Lanka", "MEXT Sri Lanka"],
  answer:
    "Sri Lankans can apply for Commonwealth Master's and PhD Scholarships, Chevening, India's ICCR scholarships, the Chinese Government Scholarship, MEXT, Australia Awards and Stipendium Hungaricum. India's ICCR round is the next big one, with the local nomination usually due in mid-March, and Australia Awards Sri Lanka says it reopens in early 2027. Commonwealth and Chevening closed in October 2026, and the Ministry of Higher Education's Chinese Government Scholarship round closed on 8 December 2026.",
  body: `
## Opening next

| Scholarship | Where | Next window |
|---|---|---|
| India: Aid to Sri Lanka (ICCR) | India | Portal from February; local nomination usually mid-March |
| Australia Awards Sri Lanka | Australia | Closed now; it says it reopens in early 2027 |
| [Türkiye Bursları](/scholarships/turkiye-burslari) | Türkiye | Usually 10 January to 20 February |
| [Stipendium Hungaricum](/scholarships/stipendium-hungaricum) | Hungary | 2027/28 announced as opening soon |
| [Eiffel](/scholarships/eiffel-excellence) | France | Your French university applies for you by 6 January 2027 |
| [Erasmus Mundus](/scholarships/erasmus-mundus) | Europe | Most programmes take applications from October to January |

## Commonwealth Scholarships

Sri Lanka is on the lists for Commonwealth Master's and Commonwealth PhD Scholarships. The 2027/28 rounds closed at 16:00 BST on 20 October 2026. The nominating agency in Sri Lanka is the Ministry of Education (Higher Education Section), so you apply through it rather than straight to the UK. See [Commonwealth Scholarships 2027](/guides/commonwealth-scholarships-2027).

## Chevening

Chevening Sri Lanka's 2027-2028 round is closed. Shortlisted candidates hear in mid-February 2027, interviews run from March to April and results come in mid-June. You need two years' work experience and applications to three eligible UK courses. See [Chevening 2027-2028](/guides/chevening-scholarship-2027-2028).

## India

The High Commission of India in Colombo lists several government scholarships:

- **Aid to Sri Lanka Scholarship (ICCR):** about 200 students a year, for undergraduate, postgraduate and PhD study in India. MBBS, paramedical courses, law and fashion design are excluded. The ICCR A2A portal opens from February, and the local nomination is typically due in mid-March.
- **English test from 2027/2028:** all ICCR applicants need IELTS 6.0 or above, or TOEFL at CEFR B2 or above, according to the Ministry of Higher Education's notice.
- **CEWET Scholarship:** about 700 students, for applicants under 25. It has closed around late April (28 April in 2025 and 2026).
- **Mahatma Gandhi Scholarship:** 150 awards for A-Level study in Sri Lanka.

## China

The Ministry of Higher Education handles the Chinese Government Scholarship. The 2027/28 round closed on 8 December 2026, with 20 awards across undergraduate and postgraduate study. Master's applicants had to be under 35 on 31 December 2026 and PhD applicants under 40, with a four-year bachelor's at First or Second Upper and a pre-admission letter from a Chinese university for the interview at the end of December 2026. Chinese-taught courses ask for HSK 4. See [Chinese Government Scholarship 2027](/guides/chinese-government-scholarship-2027).

## Japan

The Ministry of Higher Education has published its shortlist of 20 candidates for the 2027 MEXT Research Scholarship interviews, so this year's application stage is over. MEXT research students must normally be under 35. See [MEXT 2027](/guides/mext-scholarship-2027).

## Australia, Hungary and Germany

- **Australia Awards Sri Lanka:** part of Australia Awards South Asia and Mongolia. Applications are closed and reopen in early 2027.
- **Stipendium Hungaricum:** Sri Lanka is a sending partner.
- **DAAD EPOS:** development-related courses in Germany for graduates with two years' work experience, paying €992 a month. See [DAAD 2027](/guides/daad-scholarships-2027).

## Not open to Sri Lankans

Sri Lanka isn't on the World Bank's 2027 JJ/WBGSP list or the Manaaki New Zealand list.
`,
  faq: [
    ["When is the ICCR scholarship deadline for Sri Lankans?", "The High Commission of India says the local nomination is typically due in mid-March, with the ICCR portal opening from February. From 2027/2028 you need IELTS 6.0 or TOEFL at CEFR B2."],
    ["Can Sri Lankans apply for the World Bank's JJ/WBGSP?", "Not in 2027. Sri Lanka isn't on the World Bank's list of eligible countries for 2027."],
    ["Who nominates Sri Lankan candidates for Commonwealth Scholarships?", "The Ministry of Education (Higher Education Section). The 2027/28 round closed on 20 October 2026."],
  ],
  sources: [
    ["Commonwealth Master's Scholarships", CSC_UK],
    ["Commonwealth PhD Scholarships", CSC_PHD],
    ["CSC: national nominating agencies", CSC_AGENCIES],
    ["Chevening in Sri Lanka", CHEVENING_LK],
    ["Chevening: application timeline", CHEVENING_TIMELINE],
    ["High Commission of India, Colombo: education and scholarships", HCI_LK],
    ["Ministry of Higher Education: ICCR notice", ICCR_LK],
    ["Ministry of Higher Education: Chinese Government Scholarship 2027/28, master's", CGS_LK_MASTERS],
    ["Ministry of Higher Education: Chinese Government Scholarship 2027/28, PhD", CGS_LK_PHD],
    ["Ministry of Higher Education: MEXT 2027 interview shortlist", MEXT_LK],
    ["Study in Japan: MEXT scholarship types", MEXT_TYPES],
    ["Australia Awards Sri Lanka", AA_LK],
    ["Stipendium Hungaricum: partners", SH_PARTNERS],
    ["Türkiye Scholarships: calendar", TURKIYE_CAL],
    ["DAAD: EPOS development-related postgraduate courses", EPOS],
    ["World Bank: countries eligible in 2027", JJ_COUNTRIES],
    ["Manaaki New Zealand: eligible countries", MANAAKI_COUNTRIES],
    ["Campus France: Eiffel scholarship", EIFFEL],
    ["EACEA: Erasmus Mundus catalogue", ERASMUS_CAT],
  ],
  related: ["commonwealth-scholarships-2027", "chinese-government-scholarship-2027", "scholarships-for-indian-students", "scholarships-for-bangladeshi-students", "scholarships/chevening"],
};

// ---------------------------------------------------------------- Cameroon

const UK_BRAKE = "https://www.gov.uk/guidance/visa-brake-changes-to-the-uk-visa-system";
const UK_BRAKE_NEWS = "https://www.gov.uk/government/news/visa-brake-imposed-on-4-countries-after-widespread-visa-abuse";
const CAM_BRAKE = "https://www.internationalstudents.cam.ac.uk/student-visa-entry-clearance/visa-brake";
const CF_CM_CAL = "https://www.cameroun.campusfrance.org/fr/calendriers-de-la-campagne-de-candidature-2027-2028";
const CF_CM_FEE = "https://www.cameroun.campusfrance.org/fr/comment-obtenir-une-autorisation-de-paiement-des-frais-de-procedure-0";
const COMMONWEALTH_MEMBERS = "https://thecommonwealth.org/our-member-countries";

export const cameroon: Guide = {
  slug: "scholarships-for-cameroonian-students",
  title: "Scholarships for Cameroonian students to study abroad, and the UK visa pause",
  seoTitle: "Scholarships for Cameroonian students (2027)",
  description:
    "Where Cameroonians can study abroad on a scholarship in 2027: France through Campus France Cameroun (15 December 2026 and 1 February 2027), Eiffel, Germany, Türkiye and the Gulf, and why UK study visas are paused.",
  category: "Funding",
  updated: U,
  keywords: ["scholarships for Cameroonian students", "Campus France Cameroun 2027", "UK visa Cameroon students", "Commonwealth scholarship Cameroon", "Chevening Cameroon", "Eiffel scholarship Cameroon", "étudier à l'étranger Cameroun bourse"],
  answer:
    "Since 26 March 2026 the UK has refused new Student visa applications from Cameroonian nationals made outside the UK, so UK scholarships are hard to use for now, and Cameroon isn't on the 2027/28 Commonwealth Master's list. France is the main open route: Campus France Cameroun's 2027-2028 deadlines are 15 December 2026 for a first-year licence and 1 February 2027 for a master's or later years. The Eiffel scholarship (via your French university, by 6 January 2027), DAAD's EPOS courses in Germany, Türkiye Bursları and Gulf universities such as HBKU are also open to Cameroonians.",
  body: `
## The UK visa pause

The UK government put a "visa brake" on four countries, Afghanistan, Cameroon, Myanmar and Sudan, in March 2026. Any Student visa application made online from outside the UK by a Cameroonian main applicant after 12:01am on 26 March 2026 is refused, even if you already hold a CAS from a university.

- **Who is affected:** it goes by the main nationality on the application. Visas granted before the brake aren't cancelled, and people already in the UK can still extend if eligible.
- **Dual nationals:** the University of Cambridge says you can apply on the passport of a country that isn't on the list.
- **How long:** GOV.UK says the brake is reviewed regularly and isn't permanent, but gives no end date.

The GOV.UK guidance mentions no exception for scholarship holders. Cameroon also doesn't appear on Chevening's country list for the current round.

## Commonwealth Scholarships

Cameroon is a Commonwealth member, but it isn't one of the 43 countries on the 2027/28 Commonwealth Master's Scholarships list. That round closed on 20 October 2026.

## France: Campus France Cameroun

Most Cameroonians applying to France go through Études en France. The 2027-2028 calendar:

| Step | Date |
|---|---|
| DAP file (first year of licence) | Before 15 December 2026 |
| Other files (licence 2 or 3, master's and more) | Before 1 February 2027 |
| Paying the fee at TLS | 5 October 2026 to 16 February 2027 |
| Interviews | 12 October 2026 to 1 March 2027 |
| University answers | Until 30 April 2027 |
| Your final choice | Before 31 May 2027 |

The procedure costs 85,000 FCFA, plus a 16,000 FCFA TLS service fee, so 101,000 FCFA in all, and it isn't refunded. Parcoursup, for some first-year courses, runs from 18 January to 1 April 2027. See [How to apply to a French university](/guides/how-to-apply-to-a-french-university).

## Eiffel

The [Eiffel scholarship](/scholarships/eiffel-excellence) is open to all nationalities, for master's applicants up to 29 and PhD applicants up to 35. You don't apply yourself: your French university must send your file to Campus France by 6 January 2027, and results come from 12 April 2027.

## Germany and Türkiye

- **DAAD EPOS:** development-related master's and PhD courses in Germany for graduates from developing countries with at least two years' work experience. Graduates get €992 a month. Check that Cameroon is on DAAD's country list. See [DAAD 2027](/guides/daad-scholarships-2027).
- **Türkiye Bursları:** open to students from all countries. The general window has been 10 January to 20 February.
- **YTB–IsDB joint scholarship:** on the 2026 country list, Cameroon was listed for PhD study only.

Cameroon isn't a Stipendium Hungaricum partner.

## The Gulf

Hamad Bin Khalifa University in Qatar takes international graduate applications until 1 February 2027. Funded international master's students get 7,000 QAR a month for up to 21 months, and PhD students 9,000 QAR, with a tuition waiver of up to 100% depending on the programme. See [Fully funded master's in the Middle East](/guides/fully-funded-masters-in-the-middle-east).

## Mastercard Foundation and Erasmus Mundus

- **Mastercard Foundation Scholars:** you apply through a partner university or organisation, which sets its own deadline and rules.
- **Erasmus Mundus:** open to master's students from every country, with most deadlines between October and January.

## US visas

Cameroon isn't named in the US proclamation restricting entry that took effect on 1 January 2026.
`,
  faq: [
    ["Can Cameroonians get a UK student visa in 2027?", "Not from outside the UK while the visa brake lasts. Since 26 March 2026 the UK has refused new out-of-country Student visa applications from Cameroonian main applicants, even with a CAS. GOV.UK says it's reviewed regularly but gives no end date."],
    ["Is Cameroon eligible for Commonwealth Master's Scholarships 2027?", "No. Cameroon is a Commonwealth member, but it isn't on the 2027/28 eligible-country list."],
    ["When is the Campus France Cameroun deadline for a master's?", "Before 1 February 2027 for a master's or the later years of a licence. For the first year of a licence (DAP), it's before 15 December 2026."],
  ],
  sources: [
    ["GOV.UK: visa brake guidance", UK_BRAKE],
    ["GOV.UK: visa brake imposed on 4 countries", UK_BRAKE_NEWS],
    ["University of Cambridge: visa brake", CAM_BRAKE],
    ["Commonwealth Master's Scholarships", CSC_UK],
    ["The Commonwealth: member countries", COMMONWEALTH_MEMBERS],
    ["Campus France Cameroun: 2027-2028 calendar", CF_CM_CAL],
    ["Campus France Cameroun: procedure fee", CF_CM_FEE],
    ["Campus France: Eiffel scholarship", EIFFEL],
    ["DAAD: EPOS development-related postgraduate courses", EPOS],
    ["Türkiye Scholarships: calendar", TURKIYE_CAL],
    ["YTB–IsDB joint scholarship: 2026 country list", YTB_ISDB_LIST],
    ["Stipendium Hungaricum: partners", SH_PARTNERS],
    ["HBKU: admissions", HBKU_ADMIT],
    ["HBKU: scholarships", HBKU_FUND],
    ["Mastercard Foundation Scholars Program", MCF],
    ["EACEA: Erasmus Mundus catalogue", ERASMUS_CAT],
    ["Federal Register: Proclamation 10998", US_FR],
  ],
  related: ["how-to-apply-to-a-french-university", "study-in-france", "scholarships/eiffel-excellence", "scholarships-for-nigerian-and-african-students", "uk-student-visa-after-admission"],
};

// ---------------------------------------------------------------- Somalia

const CHEVENING_SO = "https://www.chevening.org/scholarship/somalia/";
const ISDB = "https://www.isdb.org/scholarships";
const DAAD_IN_REGION = "https://www.daad.de/en/information-services-for-higher-education-institutions/further-information-on-daad-programmes/in-countryin-region-programme-in-developing-countries/";

export const somalia: Guide = {
  slug: "scholarships-for-somali-students",
  title: "Scholarships for Somali students to study abroad: Chevening, Türkiye, IsDB, Qatar and more",
  seoTitle: "Scholarships for Somali students (2027)",
  description:
    "The scholarships Somalis can use to study abroad in 2027: Chevening, Türkiye Bursları and the YTB–IsDB award, the Islamic Development Bank's 2027-2028 round, HBKU in Qatar (1 February 2027) and DAAD in East Africa, plus the US entry ban.",
  category: "Funding",
  updated: U,
  keywords: ["scholarships for Somali students", "Chevening Somalia", "Türkiye Burslari Somalia", "IsDB scholarship 2027", "study abroad Somalia", "HBKU scholarship", "Somalia US visa students"],
  answer:
    "Somalis can apply for Chevening in the UK, Türkiye Bursları and the joint YTB–IsDB scholarship, the Islamic Development Bank's scholarships (open now for 2027-2028), funded places at HBKU in Qatar (deadline 1 February 2027), Erasmus Mundus and DAAD's in-region awards in East Africa. The United States has fully suspended entry for Somali nationals, student visas included, since 1 January 2026. Somalia isn't in the Commonwealth, so Commonwealth Scholarships aren't open to Somalis.",
  body: `
## US entry is suspended

A US presidential proclamation that took effect on 1 January 2026 fully restricts entry for Somali nationals, both immigrants and non-immigrants, so F, M and J student visas are included. People who already held a valid visa on that date and green-card holders are exempt, and case-by-case national-interest exceptions exist, but there's no exception for students.

## Chevening

Chevening runs in Somalia. The 2027-2028 round is closed; the next one would follow the usual timetable of opening in August and closing in October. Somalia has no UK visa application centre or TB testing, so scholars travel to another country for both, and Chevening may reimburse some of that cost at its discretion. Somalia isn't one of the four countries under the UK's 2026 visa brake. See [Chevening 2027-2028](/guides/chevening-scholarship-2027-2028).

## Türkiye

- **Türkiye Bursları:** open to students from every country, for master's applicants under 30 and PhD applicants under 35. The general window has been 10 January to 20 February.
- **YTB–IsDB joint scholarship:** for students from Islamic Development Bank member countries and Muslim communities. On the 2026 country list, Somalia was listed for associate, bachelor's, master's and PhD study. The 2026 window was 10 January to 20 February 2026.

See [Hungary and Türkiye on scholarship](/guides/study-in-hungary-and-turkiye-on-scholarship).

## Islamic Development Bank

The IsDB has opened applications for its 2027-2028 scholarship programmes: an M.Sc. scholarship for least developed member countries, a programme for Muslim communities in non-member countries, an undergraduate programme and a Merit Scholarship for High Technology at PhD and postdoctoral level. The page gives no closing date, so check each programme's booklet.

## Qatar: HBKU

Hamad Bin Khalifa University takes international graduate applications until 1 February 2027 (it opened on 1 October 2026). There's no separate scholarship form; you're considered when you apply.

- **Stipend:** 7,000 QAR a month for master's students (up to 21 months) and 9,000 QAR for PhD students (up to 45 months).
- **Tuition:** waived 100% for PhDs, 75% for STEM master's and 60% for other master's.
- **Travel:** one return flight. Housing isn't covered.

See [Fully funded master's in the Middle East](/guides/fully-funded-masters-in-the-middle-east).

## Germany and East Africa

DAAD's In-Country/In-Region Programme focuses on sub-Saharan Africa and funds study at universities in the region. A current call offers PhD scholarships in soil and water engineering at Jomo Kenyatta University of Agriculture and Technology in Kenya. DAAD's Nairobi office advises applicants from East Africa. See [DAAD 2027](/guides/daad-scholarships-2027).

## Erasmus Mundus and Mastercard Foundation

- **Erasmus Mundus:** open to master's students from every country, with most deadlines between October and January.
- **Mastercard Foundation Scholars:** you apply through a partner university, which sets its own deadline and rules.

## Not open to Somalis

Somalia isn't a Commonwealth member or a Stipendium Hungaricum partner.
`,
  faq: [
    ["Can Somali students get a US student visa in 2027?", "No new ones while the proclamation lasts. Since 1 January 2026 entry for Somali nationals is fully restricted, including F, M and J student visas, with only narrow exceptions."],
    ["Is Chevening open to Somalis?", "Yes. Chevening runs in Somalia, though the 2027-2028 round is closed. Scholars have to travel abroad for the UK visa and TB test, and Chevening may reimburse some of the cost."],
    ["Can Somalis apply for the YTB–IsDB scholarship?", "Yes. On the 2026 list Somalia was eligible at associate, bachelor's, master's and PhD level, and the window was 10 January to 20 February."],
  ],
  sources: [
    ["Federal Register: Proclamation 10998", US_FR],
    ["The White House: fact sheet on entry restrictions", US_FACT],
    ["Chevening in Somalia", CHEVENING_SO],
    ["GOV.UK: visa brake guidance", UK_BRAKE],
    ["Türkiye Scholarships: programmes", TURKIYE_PROGRAMS],
    ["Türkiye Scholarships: calendar", TURKIYE_CAL],
    ["Türkiye Scholarships: YTB–IsDB joint scholarship 2026", YTB_ISDB],
    ["YTB–IsDB joint scholarship: 2026 country list", YTB_ISDB_LIST],
    ["Islamic Development Bank: scholarships 2027-2028", ISDB],
    ["HBKU: admissions", HBKU_ADMIT],
    ["HBKU: scholarships", HBKU_FUND],
    ["DAAD: In-Country/In-Region Programme", DAAD_IN_REGION],
    ["EACEA: Erasmus Mundus catalogue", ERASMUS_CAT],
    ["Mastercard Foundation Scholars Program", MCF],
    ["The Commonwealth: member countries", COMMONWEALTH_MEMBERS],
    ["Stipendium Hungaricum: partners", SH_PARTNERS],
  ],
  related: ["scholarships/turkiye-burslari", "fully-funded-masters-in-the-middle-east", "scholarships-for-ethiopian-students", "scholarships-for-kenyan-students", "scholarships/chevening"],
};

// ---------------------------------------------------------------- Vietnam

const AA_VN_DATES = "https://australiaawardsvietnam.org/applicants/key-dates/";
const AA_VN_ELIG = "https://australiaawardsvietnam.org/applicants/eligibility-criteria/";
const CHEVENING_VN = "https://www.chevening.org/scholarships/vietnam/";
const MEXT_VN = "https://www.vn.emb-japan.go.jp/itpr_ja/index.html";
const CF_VN = "https://www.vietnam.campusfrance.org/";

export const vietnam: Guide = {
  slug: "scholarships-for-vietnamese-students",
  title: "Scholarships for Vietnamese students to study abroad: Australia Awards, Chevening, Manaaki and more",
  seoTitle: "Scholarships for Vietnamese students (2027)",
  description:
    "The scholarships Vietnamese students can use for a master's or PhD abroad: Australia Awards Vietnam's rules, Chevening, Manaaki New Zealand, MEXT, France's Eiffel (6 January 2027), Hungary and Erasmus Mundus.",
  category: "Funding",
  updated: U,
  keywords: ["scholarships for Vietnamese students", "học bổng du học thạc sĩ", "Australia Awards Vietnam", "Chevening Vietnam", "Manaaki New Zealand Vietnam", "MEXT Vietnam", "Eiffel scholarship Vietnam"],
  answer:
    "Vietnamese students can apply for Australia Awards Vietnam, Chevening, Manaaki New Zealand, MEXT, Stipendium Hungaricum, Erasmus Mundus and France's Eiffel scholarship. The closest deadlines are Eiffel (your French university applies by 6 January 2027) and Erasmus Mundus programmes, most of which close between October and January. Australia Awards Vietnam's Intake 2027 closed on 30 April 2026, and Chevening and Manaaki have also closed for this year.",
  body: `
## Australia Awards Vietnam

Australia's scholarship is the biggest funded route for Vietnamese master's applicants. The Intake 2027 round opened on 1 February 2026 and closed at 11am Vietnam time on 30 April 2026; dates for the next intake aren't published yet.

| Rule | Public sector | Private sector and Vietnamese NGOs | International NGOs |
|---|---|---|---|
| Minimum GPA | 6.5 | 7.0 | 7.0 |
| IELTS | 5.0 (no band below 4.5) | 6.0 (no band below 5.5) | 6.5 (no band below 6.0) |

- **Disadvantaged applicants:** a GPA of 6.0, and 12 months' work experience for disadvantaged rural applicants and people with disabilities.
- **Work experience:** at least 24 months full-time in Vietnam for everyone else.
- **Other rules:** a formal (chính quy) bachelor's degree, applying from Vietnam, an IELTS test taken on or after 1 January 2025, and two years back in Vietnam afterwards. Current military members can't apply. The page states no age limit.

See [Australia Awards](/guides/australia-awards-scholarships).

## Chevening

Chevening Vietnam's 2027-2028 round is closed. Shortlisted candidates hear in mid-February 2027, interviews run from March to April and results come in mid-June. You need two years' work experience, applications to three UK courses and a commitment to return home for two years. There's no upper age limit. See [Chevening 2027-2028](/guides/chevening-scholarship-2027-2028).

## New Zealand: Manaaki

Viet Nam is an eligible country for Manaaki New Zealand master's (one or two years), postgraduate diplomas and PhDs. Tertiary applications for this round have closed, and scholars start in the year after they apply. See [Study in New Zealand](/guides/study-in-new-zealand).

## Japan and Korea

- **MEXT:** the Embassy of Japan in Vietnam ran the 2027 round from April 2026, with written exams in June and interview results in July, so it's finished. It also recruited for the 2027 Young Leaders Program in August 2026. See [MEXT 2027](/guides/mext-scholarship-2027).
- **Global Korea Scholarship:** the 2027 graduate call isn't posted yet. See [GKS 2027](/guides/global-korea-scholarship-2027).

## France

Every Vietnamese student going to France uses the Études en France procedure through Campus France Vietnam. For the [Eiffel scholarship](/scholarships/eiffel-excellence), the French university sends your file by 6 January 2027; master's applicants can be up to 29 and PhD applicants up to 35. See [How to apply to a French university](/guides/how-to-apply-to-a-french-university).

## Europe and Türkiye

- **Erasmus Mundus:** master's students from every country can apply. Most programmes take applications between October and January, and full scholarships cover fees, travel, visa and a living allowance. See [Erasmus Mundus 2027](/guides/erasmus-mundus-2027).
- **Stipendium Hungaricum:** Vietnam is a sending partner. The 2027/28 call is announced but not yet open.
- **Türkiye Bursları:** open to every country; the general window has been 10 January to 20 February.

## Not open to Vietnamese applicants

Vietnam isn't on the World Bank's 2027 JJ/WBGSP list.
`,
  faq: [
    ["When does Australia Awards Vietnam open for the next intake?", "The next dates aren't published yet. The Intake 2027 round ran from 1 February to 30 April 2026, and the programme called those dates tentative."],
    ["What IELTS score does Australia Awards Vietnam need?", "5.0 for public-sector applicants (optional at the application stage), 6.0 for the private sector and 6.5 for international NGOs, with minimum bands of 4.5, 5.5 and 6.0."],
    ["Can Vietnamese students get Manaaki New Zealand scholarships?", "Yes, for master's, postgraduate diplomas and PhDs. This year's tertiary round has closed."],
  ],
  sources: [
    ["Australia Awards Vietnam: key dates", AA_VN_DATES],
    ["Australia Awards Vietnam: eligibility", AA_VN_ELIG],
    ["Chevening in Vietnam", CHEVENING_VN],
    ["Chevening: application timeline", CHEVENING_TIMELINE],
    ["Chevening: eligibility", CHEVENING_ELIG],
    ["Manaaki New Zealand: eligible countries", MANAAKI_COUNTRIES],
    ["Embassy of Japan in Vietnam: news", MEXT_VN],
    ["Study in Korea: scholarship notices", GKS_BOARD],
    ["Campus France Vietnam", CF_VN],
    ["Campus France: Eiffel scholarship", EIFFEL],
    ["EACEA: Erasmus Mundus catalogue", ERASMUS_CAT],
    ["Stipendium Hungaricum: partners", SH_PARTNERS],
    ["Türkiye Scholarships: calendar", TURKIYE_CAL],
    ["World Bank: countries eligible in 2027", JJ_COUNTRIES],
  ],
  related: ["australia-awards-scholarships", "study-in-new-zealand", "scholarships-for-indonesian-students", "mext-scholarship-2027", "scholarships/erasmus-mundus"],
};

// ---------------------------------------------------------------- Latin America

const CHEVENING_MX = "https://www.chevening.org/scholarships/mexico/";
const CHEVENING_CO = "https://www.chevening.org/scholarships/colombia/";
const CHEVENING_PE = "https://www.chevening.org/scholarships/peru/";
const CHEVENING_CL = "https://www.chevening.org/scholarships/chile/";
const COLFUTURO = "https://www.colfuturo.org/programas/credito-beca/convocatoria";
const COLFUTURO_HOME = "https://www.colfuturo.org/";
const SECIHTI = "https://secihti.mx/becas-al-extranjero/";
const SECIHTI_2026 = "https://secihti.mx/convocatoria_categoria/becas-al-extranjero/";
const PRONABEC = "https://www.pronabec.gob.pe/beca-generacion-bicentenario/";
const FULBRIGHT_CO = "https://www.fulbright.edu.co/";
const FULBRIGHT_CL = "https://fulbrightchile.cl/";
const FULBRIGHT_PE = "https://www.fulbright.pe/becaposgradofulbright";
const COMEXUS = "https://comexus.org.mx/becas_mexicanos_home.php";

export const latinAmerica: Guide = {
  slug: "scholarships-for-latin-american-students",
  title: "Scholarships for Latin American students to study abroad: Colfuturo, PRONABEC, SECIHTI, Chevening and more",
  seoTitle: "Scholarships for Latin American students (2027)",
  description:
    "The scholarships students from Mexico, Colombia, Peru, Chile and the rest of Latin America can use for a master's or PhD abroad: Colfuturo (4 January to 4 March 2027), PRONABEC, SECIHTI, Fulbright, Chevening, Hungary and Europe.",
  category: "Funding",
  updated: U,
  keywords: ["scholarships for Latin American students", "Colfuturo 2027", "PRONABEC Generación del Bicentenario", "SECIHTI becas al extranjero", "Fulbright Mexico Colombia Peru Chile", "Chevening Latin America", "becas para latinoamericanos"],
  answer:
    "Latin American students can combine international scholarships (Chevening, Fulbright, Erasmus Mundus, Eiffel, Stipendium Hungaricum) with their own country's programmes. The next window to open is Colombia's Colfuturo, from 4 January to 4 March 2027, which lends up to USD 50,000 and turns up to 65% into a grant if you graduate and return. Mexico's SECIHTI says its next call abroad will be published soon, Peru's PRONABEC posts its extraordinary 2026 selections on 15 December 2026, and Chevening and most Fulbright rounds are closed for now.",
  body: `
## Opening next

| Programme | Country | Next date |
|---|---|---|
| Colfuturo Crédito-Beca | Colombia | 4 January to 4 March 2027; results 18 May 2027 |
| PRONABEC Generación del Bicentenario | Peru | Extraordinary 2026 call: selections 15 December 2026 |
| SECIHTI Becas al Extranjero | Mexico | 2027 call "to be published soon" |
| [Eiffel](/scholarships/eiffel-excellence) | France | Your French university applies by 6 January 2027 |
| [Erasmus Mundus](/scholarships/erasmus-mundus) | Europe | Most programmes take applications from October to January |
| [Stipendium Hungaricum](/scholarships/stipendium-hungaricum) | Hungary | 2027/28 announced as opening soon |

## Colombia: Colfuturo

Colfuturo's Programa Crédito-Beca 2027 opens on 4 January 2027 and closes on 4 March 2027, with results on 18 May 2027. It's a loan of up to USD 50,000 for a master's or doctorate abroad, and up to 65% of it becomes a grant if you finish the degree and return to Colombia.

## Peru: PRONABEC

The Beca Generación del Bicentenario pays for a master's or doctorate at a top university abroad: tuition, travel, accommodation, insurance and other costs. The page says there's no age limit. The latest round is the extraordinary 2026 call: applications ran from 30 October to 13 November 2026, selected candidates are published on 15 December 2026, and studies must start between 1 July 2026 and 31 December 2027.

## Mexico: SECIHTI

SECIHTI (formerly CONAHCYT) funds master's for up to 24 months, doctorates for up to 48 and direct doctorates for up to 60. Its page says the next call "will be published soon". Last cycle, the 2026 call ran from 23 March to 22 May 2026, with results on 7 August 2026.

## Fulbright

| Country | Programme | Status on 12 December 2026 |
|---|---|---|
| Mexico | Fulbright-García Robles (Posgrado Regular and Posgrado STEM Regional), through COMEXUS | Dates not shown |
| Colombia | Master's in the US from the second half of 2027 | Closed |
| Chile | Beca Fulbright de Magíster | Closed |
| Peru | Beca de Posgrado (master's or doctorate, up to 21 months) | Closed |

See [Fulbright](/scholarships/fulbright-foreign-student).

## Chevening

Chevening's 2027-2028 round is closed in Mexico, Colombia, Peru and Chile. Shortlisted candidates hear in mid-February 2027, interviews run from March to April and results come in mid-June. See [Chevening 2027-2028](/guides/chevening-scholarship-2027-2028).

## Europe and Hungary

- **Stipendium Hungaricum:** Mexico, Colombia, Peru, Chile, Argentina, Ecuador and Brazil are sending partners. Bolivia takes part through the SEGIB member states group.
- **Eiffel:** open to every nationality, for master's applicants up to 29 and PhD applicants up to 35.
- **Erasmus Mundus:** open to master's students from every country; each joint programme sets its own deadline.
- **World Bank JJ/WBGSP:** of these countries, only Bolivia is on the 2027 list. Its windows are 18 January to 26 February and 29 March to 21 May 2027.

## Visas

- **UK:** a Student visa asks you to show £1,570 a month for up to nine months in London, or £1,203 outside London. The Graduate Route is 18 months for applications from 1 January 2027.
- **US:** Mexico, Colombia, Peru and Chile aren't named in the entry restrictions that took effect on 1 January 2026; Cuba and Venezuela face partial restrictions and Haiti full ones.

This guide is also in Spanish: [Becas para latinoamericanos](/es/guias/becas-para-latinoamericanos).
`,
  faq: [
    ["When does Colfuturo 2027 open?", "On 4 January 2027. It closes on 4 March 2027 and results come on 18 May 2027."],
    ["How much does Colfuturo lend, and how much is forgiven?", "Up to USD 50,000 for a master's or doctorate abroad, and up to 65% turns into a grant if you graduate and return to Colombia."],
    ["Does PRONABEC's Beca Generación del Bicentenario have an age limit?", "No. PRONABEC's page says there's no age limit for this scholarship."],
  ],
  sources: [
    ["Colfuturo: Crédito-Beca convocatoria", COLFUTURO],
    ["Colfuturo", COLFUTURO_HOME],
    ["PRONABEC: Beca Generación del Bicentenario", PRONABEC],
    ["SECIHTI: Becas al Extranjero", SECIHTI],
    ["SECIHTI: convocatoria 2026", SECIHTI_2026],
    ["COMEXUS: becas para mexicanos", COMEXUS],
    ["Fulbright Colombia", FULBRIGHT_CO],
    ["Fulbright Chile", FULBRIGHT_CL],
    ["Fulbright Perú: Beca de Posgrado", FULBRIGHT_PE],
    ["Chevening in Mexico", CHEVENING_MX],
    ["Chevening in Colombia", CHEVENING_CO],
    ["Chevening in Peru", CHEVENING_PE],
    ["Chevening in Chile", CHEVENING_CL],
    ["Chevening: application timeline", CHEVENING_TIMELINE],
    ["Stipendium Hungaricum: partners", SH_PARTNERS],
    ["Campus France: Eiffel scholarship", EIFFEL],
    ["EACEA: Erasmus Mundus catalogue", ERASMUS_CAT],
    ["World Bank: countries eligible in 2027", JJ_COUNTRIES],
    ["GOV.UK: Student visa money", UK_MONEY],
    ["GOV.UK: Graduate visa", UK_GRADUATE],
    ["Federal Register: Proclamation 10998", US_FR],
  ],
  related: ["fully-funded-masters-scholarships-international-students", "erasmus-mundus-2027", "scholarships/fulbright-foreign-student", "scholarships/chevening", "study-in-hungary-and-turkiye-on-scholarship"],
};

// ---------------------------------------------------------------- Manchester and Warwick

const MAN_APPLY = "https://www.manchester.ac.uk/study/masters/admissions/how-to-apply/";
const AMBS_APPLY = "https://www.alliancembs.manchester.ac.uk/study/masters/how-to-apply/";
const MAN_BAAI = "https://www.manchester.ac.uk/study/masters/courses/list/22043/msc-business-analytics-and-artificial-intelligence/";
const MAN_FIN = "https://www.manchester.ac.uk/study/masters/courses/list/01383/msc-finance/";
const MAN_DSAI = "https://www.manchester.ac.uk/study/masters/courses/list/22194/msc-data-science-and-artificial-intelligence-business-and-management/";
const MAN_INTL_FEES = "https://www.manchester.ac.uk/study/masters/fees-and-funding/international-student-fees/";
const MAN_ENTRY = "https://www.manchester.ac.uk/study/international/admissions/postgraduate-application-process/postgraduate-entry-requirements/";
const MAN_NG = "https://www.manchester.ac.uk/study/international/country-specific-information/nigeria/";
const MAN_GFS = "https://www.manchester.ac.uk/study/international/finance-and-scholarships/funding/global-futures-scholarship/";
const MAN_GREAT = "https://www.manchester.ac.uk/study/international/finance-and-scholarships/funding/great-scholarships/";
const MAN_EQUITY = "https://www.manchester.ac.uk/study/masters/fees-and-funding/masters-student-funding/equity-merit-scholarships/";
const WAR_APPLY = "https://warwick.ac.uk/study/postgraduate/apply/";
const WAR_ENGLISH = "https://warwick.ac.uk/study/postgraduate/apply/english/";
const WAR_FEES = "https://warwick.ac.uk/services/finance/studentfinance/fees/postgraduatefees/";
const WAR_DEPOSIT = "https://warwick.ac.uk/services/finance/studentfinance/fees/tuitiondeposits";
const WAR_NG = "https://warwick.ac.uk/study/international/countryinformation/africa/nigeria";
const WAR_GH = "https://warwick.ac.uk/study/international/countryinformation/africa/ghana/";
const WBS_FIN_APPLY = "https://www.wbs.ac.uk/courses/masters/finance/how-to-apply/";
const WBS_FIN = "https://www.wbs.ac.uk/courses/masters/finance/";
const WBS_FIN_REQ = "https://www.wbs.ac.uk/courses/masters/finance/requirements/";
const WBS_SCHOL = "https://www.wbs.ac.uk/courses/masters/scholarships/";

export const manchesterWarwick: Guide = {
  slug: "how-to-apply-to-manchester-and-warwick-for-a-masters",
  title: "How to apply to Manchester and Warwick for a master's (2027 entry): fees, deadlines, grades and scholarships",
  seoTitle: "Apply to Manchester or Warwick for a master's (2027)",
  description:
    "How to apply to the University of Manchester and the University of Warwick for a taught master's in 2027: application fees, Alliance MBS stages (next 1 March 2027), Warwick's 2 August deadline, Nigerian grade equivalents, IELTS, deposits, fees and scholarships.",
  category: "Applying",
  updated: U,
  keywords: ["how to apply to University of Manchester masters", "Alliance Manchester Business School deadlines 2027", "Warwick masters application fee", "Warwick Business School MSc Finance", "Manchester Global Futures Scholarship", "Warwick 2:1 equivalent Nigeria", "Manchester deposit CAS"],
  answer:
    "Manchester's 2027 master's applications opened on 10 October 2026. Most courses charge no fee, but eight Alliance Manchester Business School MSc courses charge £60 each and fill in stages, the next closing on 1 March 2027. Warwick charges a £75 assessment fee per course, lets you apply to as many courses as you like and sets 2 August 2027 as the deadline for taught courses, though popular ones fill earlier. Both ask for a 2:1 or its overseas equivalent, and Warwick lists a Nigerian 2:1 as a CGPA of 3.5 to 4.49 out of 5.",
  body: `
## At a glance

| | Manchester | Warwick |
|---|---|---|
| Application fee | None for most courses; £60 per course for 8 Alliance MBS MSc courses | £75 per course for 2027 entry |
| How many courses | No limit stated | As many as you like |
| Deadline | Alliance MBS in stages; others have no fixed date on the general page | 2 August 2027 for taught courses |
| Deposit | £2,500 for international offer-holders on the courses below | £3,000 at Warwick Business School, within 4 weeks of the offer |
| Graduate Route after | 18 months for applications from 1 January 2027 | Same |

## Manchester: Alliance MBS stages

The eight Alliance MBS courses with the £60 fee are Accounting; Accounting and Finance; Business Analytics and Artificial Intelligence; Digital Marketing; Finance; International Business and Management; Marketing; and Management. Chevening, LPDP and Manchester Master's Bursary applicants don't pay it. Applications are reviewed in stages, and later stages may find courses close to full:

| Stage | Application received by | Decision by |
|---|---|---|
| 1 | 6 December 2026 (passed) | 19 February 2027 |
| 2 | 1 March 2027 | 2 May 2027 |
| 3 | 4 May 2027 | 18 June 2027 |
| 4 | 4 July 2027 | 30 July 2027 |
| 5 | 23 August 2027 | 31 August 2027 |

## Manchester: grades, English and fees

- **Grades:** MSc Business Analytics and AI and MSc Finance ask for a First or 2:1 with a 60% average; MSc Data Science and AI (Business and Management) asks for a high 2:1.
- **English:** usually IELTS 6.0 to 7.5 depending on the course; Data Science and AI asks for 7.0 with no part below 6.5. Nigerian applicants can usually use WAEC English at B3 or B2 taken in the last 7 years, and the requirement may be waived if your degree was taught entirely in English.
- **Deposit and CAS:** on a one-year taught master's, you pay the deposit before Manchester can issue your CAS.

| Course (2027/28) | International fee |
|---|---|
| MSc Business Analytics and Artificial Intelligence | £37,500 |
| MSc Finance | £39,700 |
| MSc Data Science and AI (Business and Management) | £37,000 |

## Manchester scholarships

- **Global Futures Scholarship:** more than 350 partial merit awards worth over £6 million in total for September 2027 entry, for residents of 23 countries including Nigeria, Ghana, India and Pakistan. You need an offer first; Manchester emails the form to eligible offer-holders.
- **GREAT Scholarships 2027:** at least £10,000, with places for Germany, Greece and Nigeria. Applications open to offer-holders in December 2026 and close on 4 May 2027.
- **Equity and Merit Scholarships:** full funding, but only for Ethiopia, Malawi, Rwanda, Tanzania, Uganda and Zimbabwe; this year's window closed on 31 August 2026.

## Warwick: grades and English

Warwick Business School's MSc Finance asks for a 2:1 in a relevant subject. Warwick's country pages give these equivalents:

| Country | 2:1 equivalent |
|---|---|
| Nigeria | 60–69%, or CGPA 3.00–3.49 out of 4, 3.5–4.49 out of 5, or 5.0–5.99 out of 7 |
| Ghana | 60–69%, or 3.0–3.49 |

Each course page names an English band: Band A is IELTS 6.5 with no part below 6.0, Band B is 7.0, Band C 7.5 and Band D 8.0. WBS MSc Finance asks for 7.0 in one sitting. Warwick's Nigeria page says some applicants can be exempt from the English test, so check it before you book one.

## Warwick: fees, deposit and scholarships

| Course (2027/28) | Overseas fee |
|---|---|
| MSc Business Analytics and Artificial Intelligence | £41,500 |
| MSc Finance | £48,000 |
| MSc Data Analytics | £39,330 |

WBS asks for a £3,000 deposit within four weeks of your offer, counted towards tuition; other departments set their own. WBS awards scholarships of up to 50% of tuition, over £1.5 million in total, on a rolling basis, and tells you when you get your offer.

## Money for the visa

For a Student visa you show £1,203 a month for up to nine months outside London, held for 28 days in a row ending within 31 days of your application. See [UK student visa after admission](/guides/uk-student-visa-after-admission).
`,
  faq: [
    ["Does the University of Manchester charge an application fee for master's?", "Not for most courses. Eight Alliance Manchester Business School MSc courses charge £60 per course, and Chevening, LPDP and Manchester Master's Bursary applicants are exempt."],
    ["What is the Warwick 2:1 equivalent for Nigerian students?", "60–69%, or a CGPA of 3.00–3.49 out of 4, 3.5–4.49 out of 5, or 5.0–5.99 out of 7."],
    ["What is the deadline for Warwick taught master's in 2027?", "2 August 2027 for courses starting in September or October 2027. Late applications may not be processed in time, and popular courses can fill earlier."],
  ],
  sources: [
    ["University of Manchester: how to apply for master's", MAN_APPLY],
    ["Alliance MBS: applying for a master's", AMBS_APPLY],
    ["Manchester: MSc Business Analytics and AI", MAN_BAAI],
    ["Manchester: MSc Finance", MAN_FIN],
    ["Manchester: MSc Data Science and AI (Business and Management)", MAN_DSAI],
    ["Manchester: international fees for master's", MAN_INTL_FEES],
    ["Manchester: postgraduate entry requirements", MAN_ENTRY],
    ["Manchester: students from Nigeria", MAN_NG],
    ["Manchester: Global Futures Scholarship", MAN_GFS],
    ["Manchester: GREAT Scholarships 2027", MAN_GREAT],
    ["Manchester: Equity and Merit Scholarships", MAN_EQUITY],
    ["University of Warwick: applying for postgraduate study", WAR_APPLY],
    ["Warwick: English language requirements", WAR_ENGLISH],
    ["Warwick: postgraduate taught fees", WAR_FEES],
    ["Warwick: tuition fee deposits", WAR_DEPOSIT],
    ["Warwick: Nigeria", WAR_NG],
    ["Warwick: Ghana", WAR_GH],
    ["WBS: MSc Finance, how to apply", WBS_FIN_APPLY],
    ["WBS: MSc Finance", WBS_FIN],
    ["WBS: MSc Finance entry requirements", WBS_FIN_REQ],
    ["WBS: MSc scholarships", WBS_SCHOL],
    ["GOV.UK: Graduate visa", UK_GRADUATE],
    ["GOV.UK: Student visa money", UK_MONEY],
  ],
  related: ["universities/manchester", "universities/warwick", "apply-for-masters-in-the-uk", "how-to-apply-to-ucl-for-a-masters", "uk-student-visa-after-admission"],
};

// ---------------------------------------------------------------- US business analytics and finance

const MIT_MBAN = "https://mitsloan.mit.edu/master-of-business-analytics";
const MIT_MBAN_APPLY = "https://mitsloan.mit.edu/master-of-business-analytics/admissions/how-to-apply";
const MIT_MBAN_COST = "https://mitsloan.mit.edu/master-of-business-analytics/admissions/tuition-and-financial-aid";
const MIT_MBAN_FAQ = "https://mitsloan.mit.edu/master-of-business-analytics/admissions/frequently-asked-questions";
const MIT_MFIN = "https://mitsloan.mit.edu/mfin";
const MIT_MFIN_APPLY = "https://mitsloan.mit.edu/mfin/admissions/how-to-apply";
const PRINCETON_MFIN = "https://bcf.princeton.edu/academic-programs/master-in-finance/apply-for-the-master-in-finance-program/";
const PRINCETON_MFIN_HOME = "https://bcf.princeton.edu/master-in-finance/";
const NYU_MSBA = "https://www.stern.nyu.edu/programs-admissions/ms-business-analytics-ai/admissions/process-and-timeline";
const NYU_MSBA_COST = "https://www.stern.nyu.edu/programs-admissions/ms-business-analytics-ai/admissions/program-cost-and-financial-aid";
const STEM_OPT = "https://studyinthestates.dhs.gov/stem-opt-hub";

export const usAnalyticsFinance: Guide = {
  slug: "business-analytics-and-finance-masters-in-the-usa",
  title: "Business analytics and finance master's in the USA for international students: MIT, Princeton and NYU Stern",
  seoTitle: "Business analytics and finance master's in the USA",
  description:
    "Deadlines, fees, test rules and costs for four US business analytics and finance master's for Fall 2027: Princeton's Master in Finance (15 December 2026), MIT Sloan's MBAn and MFin (5 January 2027) and NYU Stern's MSBA, plus STEM OPT.",
  category: "Applying",
  updated: U,
  keywords: ["business analytics masters USA international students", "MIT MBAn deadline 2027", "MIT MFin application", "Princeton Master in Finance deadline", "NYU Stern MS Business Analytics", "STEM OPT business analytics", "MSBA without GMAT"],
  answer:
    "For Fall 2027, Princeton's Master in Finance closes on 15 December 2026, and MIT Sloan's Master of Business Analytics and Master of Finance both close at 3pm ET on 5 January 2027, each with a $150 fee. None of the three requires the GRE or GMAT. MIT's MBAn and MFin are STEM-designated, so eligible F-1 graduates can add a 24-month STEM OPT extension to their 12 months of OPT.",
  body: `
## Deadlines and costs

| Programme | Deadline for Fall 2027 | Fee | GRE/GMAT | Length | Cost |
|---|---|---|---|---|---|
| Princeton Master in Finance (BCF) | 15 December 2026 | See the Graduate School | Accepted, not required | Two years (a compressed option for a few) | See the Graduate School |
| MIT Sloan Master of Business Analytics | 5 January 2027, 3pm ET | $150 | Optional | 12 months | $96,884 tuition in 2026-27 |
| MIT Sloan Master of Finance | 5 January 2027, 3pm ET | $150 | Optional | 18 months, or 12 accelerated | See MIT Sloan |
| NYU Stern MS in Business Analytics and AI | 15 January 2027, then 1 March 2027 | $103 | Not required | Starts May 2027 | $95,900 programme fee |

## MIT Sloan Master of Business Analytics

MIT's MBAn is a 12-month, full-time programme on campus and STEM-designated. Decisions for the 5 January 2027 deadline come on 4 March 2027. The GMAT or GRE is optional. MIT doesn't take TOEFL or IELTS for the MBAn; it assesses your English at interview. Tuition for 2026-27 is $96,884, and the 2027-28 figure isn't published yet.

## MIT Sloan Master of Finance

The MFin runs for 18 months, with an option to finish in 12, and is STEM-designated. The 5 January 2027 deadline has decisions on 10 March 2027. The GMAT or GRE is optional.

## Princeton Master in Finance

Princeton's Bendheim Center for Finance runs a four-semester Master in Finance, with a compressed two-semester option for a small number of students. You apply through Princeton's Graduate School, and the Fall 2027 deadline is 15 December 2026. GRE or GMAT scores are accepted but not required.

## NYU Stern MS in Business Analytics and AI

This isn't a standard full-time F-1 programme. It's designed for people in full-time work, and the class of 2028 starts in May 2027. The remaining deadlines are 15 January 2027 and 1 March 2027, the fee is $103 and you don't need the GMAT or GRE. The programme fee for the 2027 class is $95,900.

## STEM OPT

F-1 graduates of a STEM-designated degree can apply for a 24-month STEM OPT extension on top of their 12 months of post-completion OPT, so up to three years of US work. Check that a programme is STEM-designated on its own page before you count on this. See [US F-1 visa after admission](/guides/us-f1-student-visa-after-admission).

## Visas by nationality

A US proclamation that took effect on 1 January 2026 restricts or suspends student visas for nationals of some countries. Check whether yours is named before you pay for applications. See [Apply to US universities as an international student](/guides/apply-to-us-universities-as-an-international-student).
`,
  faq: [
    ["Is the MIT Master of Business Analytics STEM-designated?", "Yes. MIT says its MBAn is a STEM-designated programme, so eligible F-1 graduates can extend their 12-month OPT by up to 24 months."],
    ["Does MIT's MBAn need TOEFL or IELTS?", "No. MIT doesn't accept TOEFL or IELTS for the MBAn; it assesses English at the interview."],
    ["When is the Princeton Master in Finance deadline for Fall 2027?", "15 December 2026. GRE or GMAT scores are accepted but not required."],
  ],
  sources: [
    ["MIT Sloan: Master of Business Analytics", MIT_MBAN],
    ["MIT Sloan: MBAn, how to apply", MIT_MBAN_APPLY],
    ["MIT Sloan: MBAn tuition and financial aid", MIT_MBAN_COST],
    ["MIT Sloan: MBAn FAQ", MIT_MBAN_FAQ],
    ["MIT Sloan: Master of Finance", MIT_MFIN],
    ["MIT Sloan: MFin, how to apply", MIT_MFIN_APPLY],
    ["Princeton BCF: apply for the Master in Finance", PRINCETON_MFIN],
    ["Princeton BCF: Master in Finance", PRINCETON_MFIN_HOME],
    ["NYU Stern: MS Business Analytics and AI, process and timeline", NYU_MSBA],
    ["NYU Stern: MS Business Analytics and AI, cost", NYU_MSBA_COST],
    ["Study in the States: STEM OPT hub", STEM_OPT],
    ["Federal Register: Proclamation 10998", US_FR],
  ],
  related: ["universities/mit", "universities/nyu", "masters-in-usa-without-gre", "apply-to-us-universities-as-an-international-student", "us-f1-student-visa-after-admission"],
};

// ---------------------------------------------------------------- Europe engineering

const DELFT_DATES = "https://www.tudelft.nl/en/education/admission-and-application/msc-international-diploma/dates-deadlines";
const ETH_FEES = "https://ethz.ch/students/en/studies/financial/tuition-fees.html";
const ETH_DATES = "https://ethz.ch/en/studies/master/application/dates.html";
const ETH_ESOP = "https://ethz.ch/en/studies/financial/scholarships/excellencescholarship.html";
const EPFL_ADMIT = "https://www.epfl.ch/education/master/admission/";
const AALTO_CIVIL = "https://www.aalto.fi/en/study-options/civil-engineering-master-of-science-technology";
const CHALMERS_FEES = "https://www.chalmers.se/en/education/application-and-admission/tuition-fees/";
const TUM_FEES = "https://www.tum.de/en/studies/fees/tuition";
const KTH_ML = "https://www.kth.se/en/studies/master/machine-learning/";
const POLIMI = "https://www.polimi.it/en/prospective-students/how-to-apply/admission-to-laurea-magistrale/foreign-qualification/deadlines";
const NL_ZOEKJAAR = "https://ind.nl/en/residence-permits/work/residence-permit-for-orientation-year";

export const europeEngineering: Guide = {
  slug: "engineering-masters-in-europe",
  title: "Engineering master's in Europe for international students: fees, deadlines and scholarships (2027)",
  seoTitle: "Engineering master's in Europe: fees and deadlines",
  description:
    "English-taught engineering master's in Europe for autumn 2027: EPFL (15 December 2026), Aalto (5 January 2027), TU Delft (15 January 2027), KTH, TUM, Politecnico di Milano, Chalmers and ETH Zurich, with fees and scholarships.",
  category: "Applying",
  updated: U,
  keywords: ["engineering masters in Europe for international students", "TU Delft deadline 2027", "ETH Zurich masters tuition", "EPFL masters deadline", "TUM tuition non-EU", "Aalto engineering masters fee", "Chalmers tuition"],
  answer:
    "For autumn 2027, the next engineering master's deadlines in Europe are EPFL on 15 December 2026 (or 31 March 2027), Aalto on 5 January 2027 and TU Delft on 15 January 2027 for its most popular programmes. Switzerland is the cheapest for non-Europeans: ETH Zurich charges CHF 2,190 a semester, though its window for international bachelor's holders closed on 30 November 2026. TUM charges non-EU students €4,600 or €6,800 a semester, Aalto €17,000 a year and Chalmers SEK 380,000 for a two-year master's.",
  body: `
## Deadlines and fees for autumn 2027

| University | Next deadline for non-EU applicants | Tuition for non-EU students |
|---|---|---|
| EPFL (Switzerland) | 15 December 2026, or 31 March 2027 | See EPFL |
| Aalto (Finland), e.g. Civil Engineering | 7 December 2026 to 5 January 2027 | €17,000 a year |
| TU Delft (Netherlands) | 15 January 2027 (group 1), 1 April 2027 (others) | See TU Delft |
| KTH (Sweden), e.g. MSc Machine Learning | 15 January 2027 | SEK 385,000 for the programme |
| Politecnico di Milano (Italy) | Second call 12 January to 25 February 2027 | See Polimi |
| TUM (Germany) | Set by each programme | €4,600 or €6,800 a semester |
| Chalmers (Sweden) | See Chalmers | SEK 95,000 a semester, SEK 380,000 for two years |
| ETH Zurich (Switzerland) | Closed 30 November 2026 for international bachelor's holders | CHF 2,190 a semester |

## TU Delft

Delft has two deadlines for non-EU applicants. Group 1 programmes close on 15 January: Aerospace Engineering, Applied Mathematics, Architecture, Computer Science, Computer and Embedded Systems Engineering, Data Science and AI Technology, Electrical Engineering, the design programmes and Management of Technology. Every other MSc closes on 1 April.

## ETH Zurich and EPFL

- **ETH Zurich:** foreign students pay CHF 2,190 a semester (three times the Swiss fee) from autumn 2025. For autumn 2027, international bachelor's holders had to apply between 1 and 30 November 2026; the April window is only for Swiss bachelor's holders. The Excellence Scholarship and Opportunity Programme (ESOP) pays CHF 13,500 a semester from 2027 plus a tuition waiver, for about 60 students in the top 10% of their bachelor's, who had to apply in the November window.
- **EPFL:** applications run from mid-November to 15 December, or from 16 December to 31 March, so you still have time for September 2027.

## Finland and Sweden

- **Aalto:** the MSc (Tech) in Civil Engineering costs €17,000 a year for non-EU students and takes applications from 7 December 2026 to 5 January 2027. Aalto offers a small number of tuition-fee waivers.
- **KTH:** the MSc Machine Learning closes on 15 January 2027 and costs SEK 385,000 in total. See [Master's in AI in Europe](/guides/masters-in-artificial-intelligence-in-europe).
- **Chalmers:** from 2027/28 most master's programmes cost non-EU students SEK 95,000 a semester. See [Study in Sweden](/guides/study-in-sweden).

## Germany and Italy

- **TUM:** non-EU students pay €4,600 or €6,800 a semester depending on the programme; each programme sets its own application window. See [Study in Germany](/guides/study-in-germany-tuition-free).
- **Politecnico di Milano:** applicants with foreign qualifications have a second call from 12 January to 25 February 2027.

## Staying to work

- **Netherlands:** graduates of a Dutch bachelor's or master's can get a one-year orientation year (zoekjaar) permit to look for work, within three years of graduating.
- **Other countries:** see [Post-study work visas by country](/guides/post-study-work-visas-by-country).
`,
  faq: [
    ["How much does ETH Zurich cost for international master's students?", "CHF 2,190 a semester, three times the CHF 730 Swiss students pay, from autumn 2025."],
    ["When is the TU Delft master's deadline for non-EU students?", "15 January for group 1 programmes such as Aerospace Engineering, Computer Science and Electrical Engineering, and 1 April for every other MSc."],
    ["Can I still apply to EPFL for September 2027?", "Yes. EPFL's windows run to 15 December, then from 16 December to 31 March."],
  ],
  sources: [
    ["TU Delft: dates and deadlines", DELFT_DATES],
    ["ETH Zurich: tuition fees", ETH_FEES],
    ["ETH Zurich: application dates autumn 2027", ETH_DATES],
    ["ETH Zurich: Excellence Scholarship and Opportunity Programme", ETH_ESOP],
    ["EPFL: master's admission", EPFL_ADMIT],
    ["Aalto: Master's in Civil Engineering", AALTO_CIVIL],
    ["KTH: MSc Machine Learning", KTH_ML],
    ["Chalmers: tuition fees", CHALMERS_FEES],
    ["TUM: tuition fees", TUM_FEES],
    ["Politecnico di Milano: deadlines", POLIMI],
    ["IND: orientation year residence permit", NL_ZOEKJAAR],
  ],
  related: ["universities/eth-zurich", "universities/tum", "scholarships-for-engineering-and-computer-science", "masters-in-artificial-intelligence-in-europe", "study-in-the-netherlands"],
};

// ---------------------------------------------------------------- Europe MBA and finance

const INSEAD_FEE = "https://www.insead.edu/master-programmes/master-business-administration/financing";
const INSEAD_ADMIT = "https://www.insead.edu/master-programmes/master-business-administration/admissions";
const INSEAD_SCHOL = "https://www.insead.edu/master-programmes/master-business-administration/insead-scholarships";
const HEC_MBA_DATES = "https://www.hec.edu/en/mba-executive-mba/mba/admissions/application-deadlines";
const HEC_MBA_SCHOL = "https://www.hec.edu/en/mba-executive-mba/mba/admissions/fees-funding/scholarships";
const HEC_MIF_FEES = "https://www.hec.edu/en/master-s-programs/master-international-finance/fees-and-financing";
const HEC_MIF_ADMIT = "https://www.hec.edu/en/masters-programs/msc-international-finance/admissions";
const LBS_MBA_FEES = "https://www.london.edu/masters-degrees/mba/fees-financing-and-scholarships";
const LBS_MIF = "https://www.london.edu/masters-degrees/masters-in-finance";
const OXFORD_MBA = "https://www.sbs.ox.ac.uk/programmes/mbas/oxford-mba";
const CAMBRIDGE_FEES = "https://www.jbs.cam.ac.uk/masters-degrees/mba/fees-funding/";
const CAMBRIDGE_APPLY = "https://www.jbs.cam.ac.uk/masters-degrees/mba/apply/";
const IESE_FEES = "https://www.iese.edu/mba/admissions-fees/";
const IESE_SCHOL = "https://www.iese.edu/loans-scholarships/";
const IE_FEES = "https://www.ie.edu/business-school/programs/full-time/international-mba/admissions-fees/";
const ESADE_FEES = "https://www.esade.edu/mba/en/programmes/full-time-mba/fees-and-financing";
const ESADE_ADMIT = "https://www.esade.edu/mba/en/programmes/full-time-mba/admissions";
const BOCCONI_FEES = "https://www.unibocconi.it/en/applying-bocconi/master-science-and-ma-programs/fees";
const BOCCONI_TIMELINE = "https://www.unibocconi.it/en/applying-bocconi/master-science-and-ma-programs/timeline";

export const europeMbaFinance: Guide = {
  slug: "mba-and-finance-masters-in-europe",
  title: "MBA and finance master's in Europe for international students: INSEAD, HEC, LBS, Oxford, Cambridge, IESE and more",
  seoTitle: "MBA and finance master's in Europe: fees and rounds",
  description:
    "Fees, application rounds and Africa scholarships for Europe's top MBAs and finance master's for 2027: INSEAD, HEC Paris, London Business School, Oxford, Cambridge, IESE, IE, ESADE and Bocconi.",
  category: "Applying",
  updated: U,
  keywords: ["MBA in Europe for international students", "INSEAD MBA fee 2027", "Oxford MBA deadline 2027", "HEC Paris Master in International Finance", "LBS Masters in Finance fee", "IESE Leaders in Africa scholarship", "Bocconi MSc Finance tuition"],
  answer:
    "The next MBA rounds in Europe are Cambridge Judge on 4 January 2027, Oxford Saïd on 6 January, IESE on 7 January, HEC Paris on 11 January, ESADE on 13 January and INSEAD on 19 January 2027 for its August 2027 class. Fees range from €82,500 at ESADE to £128,950 at London Business School. For finance, Bocconi's MSc costs €19,300 a year with a round closing on 26 January 2027, and HEC's Master in International Finance costs €48,485 with a round on 17 February 2027. IESE, INSEAD and HEC each run scholarships for African candidates.",
  body: `
## MBAs: fees and next rounds

| School | Fee | Length | Next deadlines |
|---|---|---|---|
| Cambridge Judge | £86,250 (September 2027) | 1 year | 4 January, 22 March, 4 May, 7 June 2027 |
| Oxford Saïd | £94,120 (2027-28) | 1 year | 6 January, 15 March, 30 April 2027 |
| IESE | €117,000 (September 2027) | 15 or 19 months | 7 January, 9 March, 6 May 2027 |
| HEC Paris | See HEC | 16 months | 11 January 2027, then about monthly to 8 November |
| ESADE | €82,500 (September 2027) | 12, 15 or 18 months | 13 January 2027, then monthly to 30 June |
| INSEAD | €112,603 (August 2027 and January 2028) | 1 year | 19 January and 9 March 2027 for August 2027 |
| London Business School | £128,950 (2027 intake) | 15 to 21 months | See LBS's calendar |
| IE Business School | €93,900 (September) | 11, 15 or 19/23 months | Rolling, no fixed deadline |

INSEAD's January 2028 class has rounds on 23 March, 27 April, 29 June and 3 August 2027.

## Scholarships for African candidates

- **IESE Leaders in Africa:** up to three scholarships covering up to 80% of MBA tuition, for African candidates.
- **INSEAD AMPA Endowed Scholarship for Africa:** two sub-Saharan African MBA candidates a year, at least €30,000 each. Check INSEAD's scholarships page for its deadlines.
- **HEC Paris Future Leaders of Africa:** up to €15,000 for 10 students from South Africa, Nigeria, Ghana, Kenya or Uganda. HEC's Excellence scholarship (up to 50% of tuition) is considered automatically.
- **ESADE TY Danjuma MBA Scholarship:** for African students.
- **Oxford Saïd:** lists AfOx Graduate Scholarships and Pershing Square Graduate Scholarships among its MBA awards.
- **London Business School:** considers admitted students for all its awards automatically.

## Finance master's

| Programme | Fee | Next rounds |
|---|---|---|
| Bocconi MSc (Finance and others) | €19,300 a year (2027-28 first year) | 26 January, 11 March, 29 April 2027 |
| HEC Paris Master in International Finance | €48,485 (2027/28) | 17 February and 28 April 2027, noon Paris time |
| London Business School Masters in Finance | £69,950, plus £200 student association fee | See LBS's calendar; starts August 2027 |

HEC's fee page also mentions €2,500 for international students, so check whether it's on top of the €48,485.

## Before you apply

Later rounds can have fewer places and less scholarship money left, so apply early where you can. See [MBA application guide](/guides/mba-application-guide) and [Scholarships for business and law](/guides/scholarships-for-business-and-law).
`,
  faq: [
    ["How much does the INSEAD MBA cost in 2027?", "€112,603 for both the August 2027 and January 2028 intakes."],
    ["Is there an MBA scholarship in Europe for Nigerian students?", "Yes. HEC Paris's Future Leaders of Africa scholarship gives up to €15,000 to students from Nigeria, South Africa, Ghana, Kenya or Uganda, and IESE's Leaders in Africa scholarship covers up to 80% of tuition for up to three African candidates."],
    ["When is the next Oxford MBA deadline?", "6 January 2027, with decisions on 5 March 2027. The later stages close on 15 March and 30 April 2027."],
  ],
  sources: [
    ["INSEAD: MBA financing and fees", INSEAD_FEE],
    ["INSEAD: MBA admissions", INSEAD_ADMIT],
    ["INSEAD: MBA scholarships", INSEAD_SCHOL],
    ["HEC Paris: MBA application deadlines", HEC_MBA_DATES],
    ["HEC Paris: MBA scholarships", HEC_MBA_SCHOL],
    ["HEC Paris: Master in International Finance fees", HEC_MIF_FEES],
    ["HEC Paris: Master in International Finance admissions", HEC_MIF_ADMIT],
    ["London Business School: MBA fees and scholarships", LBS_MBA_FEES],
    ["London Business School: Masters in Finance", LBS_MIF],
    ["Oxford Saïd: Oxford MBA", OXFORD_MBA],
    ["Cambridge Judge: MBA fees and funding", CAMBRIDGE_FEES],
    ["Cambridge Judge: MBA, how to apply", CAMBRIDGE_APPLY],
    ["IESE: MBA admissions and fees", IESE_FEES],
    ["IESE: loans and scholarships", IESE_SCHOL],
    ["IE Business School: International MBA fees", IE_FEES],
    ["ESADE: Full Time MBA fees", ESADE_FEES],
    ["ESADE: Full Time MBA admissions", ESADE_ADMIT],
    ["Bocconi: MSc fees", BOCCONI_FEES],
    ["Bocconi: MSc timeline", BOCCONI_TIMELINE],
  ],
  related: ["mba-application-guide", "scholarships-for-business-and-law", "universities/hec-paris", "universities/oxford", "universities/cambridge"],
};
