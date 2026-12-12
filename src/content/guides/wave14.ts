import type { Guide } from "../types";

// the last four topics visitors from Google and AI assistants asked about that no guide covered (Dec 2026):
// a PhD in the USA, a bachelor's in Asia on scholarship, nursing in the USA, and a master's in social work abroad
// for African students. every date and figure was read on its official page on 12 December 2026; anything an
// official page didn't confirm was left out.

const U = "2026-12-12";

const US_FR = "https://www.federalregister.gov/documents/2025/12/19/2025-23570/restricting-and-limiting-the-entry-of-foreign-nationals-to-protect-the-security-of-the-united-states";
const SEVIS_FEE = "https://www.ice.gov/sevis/i901";
const VISA_FEES = "https://travel.state.gov/content/travel/en/us-visas/visa-information-resources/fees/fees-visa-services.html";

// ---------------------------------------------------------------- PhD in the USA

const MIT_EECS = "https://oge.mit.edu/programs/electrical-engineering-and-computer-science/";
const MIT_STIPEND = "https://oge.mit.edu/graduate-admissions/costs-funding/stipend-rates/";
const MIT_WAIVER = "https://oge.mit.edu/graduate-admissions/applications/application-fee-waiver/";
const STANFORD_FEE = "https://gradadmissions.stanford.edu/apply/application-fee";
const BERKELEY_EECS = "https://eecs.berkeley.edu/academics/graduate/research-programs/admissions/";
const BERKELEY_WAIVER = "https://grad.berkeley.edu/admissions/steps-to-apply/fee-waiver/";
const CMU_CSD = "https://csd.cmu.edu/academics/doctoral/admissions";
const CORNELL_CS = "https://www.cs.cornell.edu/phd/admissions";
const CORNELL_STIPEND = "https://gradschool.cornell.edu/financial-support/stipend-rates/";
const UIUC_DATES = "https://siebelschool.illinois.edu/admissions/graduate/application-deadlines";
const UIUC_WAIVER = "https://siebelschool.illinois.edu/admissions/graduate";
const PURDUE_STEPS = "https://www.cs.purdue.edu/graduate/admission/steps.html";
const PURDUE_REQ = "https://www.cs.purdue.edu/graduate/admission/requirements.html";
const PURDUE_ENG = "https://www.cs.purdue.edu/graduate/admission/english.html";

export const usPhd: Guide = {
  slug: "phd-in-the-usa-for-international-students",
  title: "How to apply for a PhD in the USA as an international student (Fall 2027): deadlines, funding and visas",
  seoTitle: "PhD in the USA for international students (Fall 2027)",
  description:
    "How international students apply for a funded US PhD for Fall 2027: computer science deadlines at MIT, Berkeley, CMU, Cornell, Illinois and Purdue, the GRE, English tests, stipends, fee waivers, the $350 SEVIS fee and the 2026 visa restrictions.",
  category: "Applying",
  updated: U,
  keywords: ["PhD in USA for international students", "fully funded PhD USA", "computer science PhD deadline Fall 2027", "MIT EECS PhD deadline", "Cornell PhD stipend", "PhD without GRE USA", "PhD application fee waiver international"],
  answer:
    "Most US computer science and engineering PhDs for Fall 2027 close in December 2026: MIT EECS and Berkeley EECS on 1 December, Carnegie Mellon CS on 9 December, and Cornell CS and Illinois CS on 15 December. Admitted PhD students are usually fully funded, with tuition, health insurance and a stipend; Cornell's minimum 12-month stipend is $48,912, and MIT's doctoral research assistants earn about $53,000 a year. None of these departments requires the GRE, and fee waivers are mostly limited to US citizens and permanent residents. Since 1 January 2026 the US has suspended student visas for nationals of some countries, Nigeria among them.",
  body: `
## Fall 2027 computer science and EECS deadlines

| University | Deadline | GRE | English test |
|---|---|---|---|
| MIT EECS | 1 December 2026, 11:59pm ET (passed) | Not required | TOEFL iBT 100 or IELTS 7 minimum |
| UC Berkeley EECS | 1 December 2026, 8:59pm PT (passed) | Not required or accepted | Needed if your degree is from a non-English-speaking country |
| Purdue CS | 1 December 2026 (passed) | Not required | Recommended TOEFL 100 or IELTS 7.5 |
| Carnegie Mellon CS | 9 December 2026, 3pm ET (passed) | Optional | Follows the School of Computer Science policy |
| Cornell CS | 15 December | Not required | TOEFL or IELTS |
| Illinois CS | 15 December | See the department | Speaking minimums apply for teaching assistants |

Other fields often close later, in January, so check your department's own page. MIT's fee is $90 and Stanford's $125.

## How a US PhD is funded

Most science and engineering PhD offers come with full funding: tuition, health insurance and a monthly stipend, usually paid for research or teaching assistant work.

- **MIT:** EECS doctoral students get full tuition, a monthly stipend and medical insurance. Research assistants earn $4,418.42 a month ($53,018.91 a year) and teaching assistants $4,521.92 a month, under the November 2026 union agreement.
- **Cornell:** CS PhD students are fully supported. From 21 August 2026 the minimum stipend is $36,684 for nine months, or $48,912 for twelve months as a teaching or research assistant.
- **Carnegie Mellon:** CS PhD students get stipend, tuition, fees and health insurance, the same for domestic and international students.

See [How PhD funding works](/guides/fully-funded-phd-how-funding-works) and [Graduate assistantships explained](/guides/graduate-assistantships-explained).

## Application fee waivers

Waivers are hard to get for international applicants:

- **MIT:** only for applicants now at a US university who took part in certain research-preparation programmes; not for financial hardship alone.
- **Berkeley and Illinois CS:** US citizens and permanent residents only.
- **Carnegie Mellon CS:** the department can't issue waivers.

## What makes an application strong

US PhD admissions are run by faculty, so a clear research statement and letters from people who supervised your research count most. Many applicants email professors whose work fits theirs before applying. See [How to email a professor](/guides/how-to-email-a-professor) and [Statement of purpose guide](/guides/statement-of-purpose-guide).

## Visa costs and restrictions

- **Fees:** the SEVIS I-901 fee is $350 and the F-1 visa application fee is $185.
- **Restrictions:** Proclamation 10998, in force since 1 January 2026, suspends F, M and J visas for nationals of countries including Nigeria, Senegal, Côte d'Ivoire, Tanzania, Zambia and Zimbabwe, and all entry for nationals of countries including Somalia, Sudan, Iran, Haiti and South Sudan. It has no exception for students, though case-by-case waivers exist. Check the list before you pay application fees.

See [US F-1 visa after admission](/guides/us-f1-student-visa-after-admission).
`,
  faq: [
    ["Is a PhD in the USA free for international students?", "Usually, in science and engineering. Most admitted PhD students get tuition, health insurance and a stipend, for example at least $48,912 a year at Cornell on a 12-month assistantship."],
    ["Do I need the GRE for a US computer science PhD?", "Not at MIT, Berkeley, Cornell or Purdue, and it's optional at Carnegie Mellon. Berkeley EECS no longer accepts GRE scores at all."],
    ["Can Nigerians get a US student visa for a PhD in 2027?", "Proclamation 10998 has suspended F, M and J visas for Nigerian nationals since 1 January 2026, with case-by-case waivers only. Check the current rules before you apply."],
  ],
  sources: [
    ["MIT: Electrical Engineering and Computer Science admissions", MIT_EECS],
    ["MIT: stipend rates", MIT_STIPEND],
    ["MIT: application fee waiver", MIT_WAIVER],
    ["Stanford: application fee", STANFORD_FEE],
    ["UC Berkeley EECS: admissions", BERKELEY_EECS],
    ["UC Berkeley: fee waiver", BERKELEY_WAIVER],
    ["Carnegie Mellon: CS PhD admissions", CMU_CSD],
    ["Cornell: CS PhD admissions", CORNELL_CS],
    ["Cornell Graduate School: stipend rates", CORNELL_STIPEND],
    ["Illinois Siebel School: application deadlines", UIUC_DATES],
    ["Illinois Siebel School: graduate admissions", UIUC_WAIVER],
    ["Purdue CS: application steps", PURDUE_STEPS],
    ["Purdue CS: requirements", PURDUE_REQ],
    ["Purdue CS: English proficiency", PURDUE_ENG],
    ["ICE: I-901 SEVIS fee", SEVIS_FEE],
    ["US Department of State: visa fees", VISA_FEES],
    ["Federal Register: Proclamation 10998", US_FR],
  ],
  related: ["fully-funded-phd-how-funding-works", "graduate-assistantships-explained", "how-to-email-a-professor", "universities/mit", "universities/carnegie-mellon"],
};

// ---------------------------------------------------------------- bachelor's in Asia

const MEXT_UG = "https://www.mext.go.jp/content/20260420-mxt-kotokoku01-000049232_02.pdf";
const MEXT_INDEX = "https://www.mext.go.jp/a_menu/koutou/ryugaku/boshu/1415354_00011.htm";
const GKS_NOTICES = "https://www.studyinkorea.go.kr/ko/notice/scholarshipsList.do?boardSort=3";
const GKS_UG = "https://www.studyinkorea.go.kr/ko/plan/scholarship.do?tab=gks-tab1";
const TB_2026 = "https://www.turkiyeburslari.gov.tr/announcements/turkiye-scholarships-2026-applications-121";
const TB_CAL = "https://www.turkiyeburslari.gov.tr/calendar";
const TB_PROGRAMS = "https://www.turkiyeburslari.gov.tr/scholarshipsprograms";
const TB_FULL = "https://www.turkiyeburslari.gov.tr/fulltimeprograms";
const NUS_ASEAN = "https://www.nus.edu.sg/oam/scholarships/scholarships-for-freshmen-international-students/asean-undergraduate-scholarship";
const NUS_DATES = "https://www.nus.edu.sg/oam/scholarships/important-dates-and-application";
const HKU_DATES = "https://admissions.hku.hk/apply/international-qualifications#important-dates";
const HKU_FEES = "https://admissions.hku.hk/fees-and-scholarships/fees";
const CUHK_DATES = "https://admission.cuhk.edu.hk/application/overseas-other-qualifications-non-local-international-team/important-dates/";
const CUHK_SCHOL = "https://admission.cuhk.edu.hk/fees-financing-your-studies/scholarships/admission-scholarships-for-undergraduates-only/";

export const asiaBachelors: Guide = {
  slug: "bachelors-in-asia-on-scholarship",
  title: "A bachelor's degree in Asia on a scholarship: Japan, Korea, Türkiye, Singapore and Hong Kong (2027)",
  seoTitle: "Bachelor's degree in Asia on scholarship (2027)",
  description:
    "Undergraduate scholarships in Asia for international students: Japan's MEXT, Korea's GKS, Türkiye Bursları (10 January to 20 February), the NUS ASEAN scholarship, and HKU and CUHK admission scholarships, with ages, allowances and dates.",
  category: "Funding",
  updated: U,
  keywords: ["bachelor's scholarship in Asia for international students", "MEXT undergraduate scholarship age limit", "GKS undergraduate 2027", "Türkiye Bursları undergraduate", "NUS ASEAN Undergraduate Scholarship", "CUHK admission scholarship", "HKU international admission deadline"],
  answer:
    "The main fully funded routes to a bachelor's in Asia are Japan's MEXT scholarship (born on or after 2 April 2002 for 2027 entry, ¥117,000 a month), Korea's Global Korea Scholarship (under 25), and Türkiye Bursları (under 21, applications usually 10 January to 20 February). MEXT and GKS have closed for 2027 entry, so Türkiye Bursları and CUHK's regular round, which closes on 7 January 2027 with automatic admission scholarships, are the next to apply for. Singapore's NUS ASEAN Undergraduate Scholarship is only for citizens of ASEAN countries.",
  body: `
## At a glance

| Scholarship | Age | Covers | 2027 status |
|---|---|---|---|
| MEXT (Japan) | Born on or after 2 April 2002 | Tuition, flights, ¥117,000 a month | Closed; next round through embassies |
| GKS (Korea) | Under 25 | Flights, a year of Korean, tuition, monthly allowance | Closed; next round announced in September |
| Türkiye Bursları | Under 21 | Tuition, housing, insurance, flights, 6,500 TL a month | Usually 10 January to 20 February |
| NUS ASEAN (Singapore) | ASEAN citizens only | Subsidised tuition, S$5,800 living, S$3,000 housing a year | Considered with your NUS application |
| CUHK (Hong Kong) | None stated | HK$5,000 up to full tuition | Regular round closes 7 January 2027 |

## Japan: MEXT

MEXT's undergraduate scholarship waives exam, admission and tuition fees, pays economy flights to Japan and back, and gives ¥117,000 a month (¥2,000 to ¥3,000 more in some regions). It doesn't cover housing. It lasts five years with the preparatory year, or four with direct placement, and six for medicine. For April 2027 entry you had to be born on or after 2 April 2002. Each Japanese embassy sets its own application dates, so watch your embassy's page for the next round. See [MEXT scholarship](/guides/mext-scholarship-2027).

## Korea: Global Korea Scholarship

GKS for undergraduates pays your flights, a year of Korean language training, tuition and a monthly allowance for four to six years of study. You must be under 25, and neither you nor your parents can hold Korean citizenship. The 2027 cycle has finished: the guidelines came out on 9 September 2026 and the embassy track's second-round results on 2 December 2026. Each year NIIED announces in September, the embassy track takes applications in September and the university track from September to November. See [Global Korea Scholarship](/guides/global-korea-scholarship-2027).

## Türkiye: Türkiye Bursları

Türkiye Bursları places you at a Turkish university and pays tuition, a one-year Turkish course, housing, health insurance and a flight at the start and end, plus 6,500 TL a month for undergraduates. You must be under 21 with at least 70% in your school results. The usual window for all levels is 10 January to 20 February. See [Study in Hungary and Türkiye on scholarship](/guides/study-in-hungary-and-turkiye-on-scholarship).

## Singapore: NUS ASEAN Undergraduate Scholarship

For citizens of ASEAN countries other than Singapore. It covers 100% of subsidised tuition (you must take the MOE Tuition Grant), plus S$5,800 a year for living costs and S$3,000 a year for housing. The Tuition Grant comes with a three-year bond to work for a Singapore-registered company after you graduate. You're considered automatically when you apply to NUS. Students from outside ASEAN, Nigeria included, aren't eligible.

## Hong Kong: HKU and CUHK

- **HKU:** for 2027 entry with international qualifications, the first round closed on 25 November 2026; applications are then reviewed on a rolling basis until noon on 25 August 2027. Non-local tuition for 2027/28 is HK$280,000 a year for STEM and HK$250,000 for other subjects.
- **CUHK:** the regular round for international qualifications closes on 7 January 2027. Admission scholarships need no separate application and range from HK$5,000 to full tuition, including the HKSAR Government Scholarship (HK$80,000 a year), the Belt and Road Scholarship (tuition, for students from Belt and Road countries) and eight Vice-Chancellor's Scholarships of HK$50,000.

## Also open

China's government scholarship takes bachelor's students too. See [Chinese Government Scholarship](/guides/chinese-government-scholarship-2027), [How to apply for a bachelor's abroad](/guides/how-to-apply-for-a-bachelors-degree-abroad) and [Full financial aid for international undergraduates](/guides/full-financial-aid-for-international-undergraduates).
`,
  faq: [
    ["What is the age limit for the MEXT undergraduate scholarship?", "For April 2027 entry, applicants had to be born on or after 2 April 2002."],
    ["When do Türkiye Scholarships applications open?", "Usually on 10 January, closing on 20 February, for bachelor's, master's and PhD applicants alike."],
    ["Can Nigerians get the NUS ASEAN Undergraduate Scholarship?", "No. It's only for citizens of ASEAN countries other than Singapore."],
  ],
  sources: [
    ["MEXT: 2027 undergraduate scholarship guidelines (PDF)", MEXT_UG],
    ["MEXT: 2027 scholarship notices", MEXT_INDEX],
    ["Study in Korea: GKS notices", GKS_NOTICES],
    ["Study in Korea: GKS undergraduate", GKS_UG],
    ["Türkiye Bursları: 2026 applications", TB_2026],
    ["Türkiye Bursları: calendar", TB_CAL],
    ["Türkiye Bursları: scholarship programmes", TB_PROGRAMS],
    ["Türkiye Bursları: full-time programmes", TB_FULL],
    ["NUS: ASEAN Undergraduate Scholarship", NUS_ASEAN],
    ["NUS: scholarship dates and application", NUS_DATES],
    ["HKU: international qualifications dates", HKU_DATES],
    ["HKU: fees", HKU_FEES],
    ["CUHK: important dates, international qualifications", CUHK_DATES],
    ["CUHK: admission scholarships", CUHK_SCHOL],
  ],
  related: ["how-to-apply-for-a-bachelors-degree-abroad", "full-financial-aid-for-international-undergraduates", "mext-scholarship-2027", "global-korea-scholarship-2027", "scholarships/turkiye-burslari"],
};

// ---------------------------------------------------------------- nursing in the USA

const NCLEX_FEES = "https://www.nclex.com/fees-payment.page";
const NCLEX_REG = "https://www.nclex.com/registration.page";
const NCLEX_LOC = "https://www.nclex.com/testing-locations.page";
const NGN = "https://www.nclex.com/next-generation-nclex.page";
const TRUMERIT = "https://www.trumerit.org/";
const VISASCREEN = "https://www.trumerit.org/services/certification/visascreen-visa-credentials-assessment/";
const CES = "https://www.trumerit.org/services/credentials-evaluation/credentials-evaluation-service-professional-report/";
const TRUMERIT_FEES = "https://www.trumerit.org/support/fee-schedule/";
const TRUMERIT_STEPS = "https://www.trumerit.org/steps-to-working-as-nurse-in-united-states/";
const PENN_INTL = "https://www.nursing.upenn.edu/admissions/how-to-apply/international-applicants/";
const PENN_MPN = "https://www.nursing.upenn.edu/master-of-professional-nursing/";
const JHU_ENTRY = "https://nursing.jhu.edu/programs/masters-entry/";
const JHU_DATES = "https://nursing.jhu.edu/admissions/apply/deadlines/";
const JHU_INTL = "https://nursing.jhu.edu/admissions/international/";
const EB_VISAS = "https://travel.state.gov/content/travel/en/us-visas/immigrate/employment-based-immigrant-visas.html";

export const usNursing: Guide = {
  slug: "study-nursing-in-the-usa-as-an-international-student",
  title: "Studying nursing in the USA as an international student, and working as a nurse after (2027)",
  seoTitle: "Study nursing in the USA as an international student",
  description:
    "How international students become registered nurses in the US: entry-level nursing master's at Penn and Johns Hopkins, the NCLEX-RN ($350 from 1 February 2027), TruMerit (formerly CGFNS) VisaScreen, and visa routes after study.",
  category: "Applying",
  updated: U,
  keywords: ["study nursing in USA international students", "NCLEX fee 2027", "NCLEX testing centres abroad", "CGFNS VisaScreen fee", "TruMerit VisaScreen", "entry level nursing master's international students", "Penn Master of Professional Nursing"],
  answer:
    "International students with a bachelor's in another subject can train as US registered nurses through an entry-level nursing master's, such as Penn's Master of Professional Nursing (final Fall 2027 deadline 1 February 2027) or Johns Hopkins' MSN Entry into Nursing (about $28,000 a semester). Graduates sit the NCLEX-RN, whose fee rises from $200 to $350 on 1 February 2027. Nurses who want to work in the US on a visa also need a VisaScreen certificate from TruMerit, formerly CGFNS, which costs $740.",
  body: `
## Programmes that take F-1 students

| Programme | Who it's for | Fall 2027 deadline | Cost |
|---|---|---|---|
| Penn Master of Professional Nursing (MPN) | Bachelor's in another field | 1 February 2027 (final) | See Penn |
| Penn BSN | School leavers | See Penn | See Penn |
| Johns Hopkins MSN Entry into Nursing | Bachelor's in another field | 15 January (priority) | About $28,000 a semester, four semesters |

- **Penn:** the BSN and the MPN accept F-1 students, but the nurse practitioner and midwifery master's tracks don't. The MPN runs for four semesters in person and prepares you for the NCLEX. IELTS must be 7.0 overall and in every section.
- **Johns Hopkins:** the MSN Entry into Nursing accepts international applicants and runs for four semesters in person. You need TOEFL 100 or IELTS 7, a course-by-course credential evaluation, proof of funds, and your prerequisites finished three months before you start. Some Hopkins programmes don't qualify for an F-1 visa, so check yours.

## The NCLEX-RN

- **Fee:** $200 now, $350 from 1 February 2027, not refundable. Testing outside the US adds a $150 international scheduling fee plus any VAT.
- **How:** you register with Pearson VUE, and the registration stays open for 365 days while your state board of nursing decides whether you're eligible. Once the board sends your Authorization to Test, you must sit the exam within its dates.
- **Where abroad:** Australia, Brazil, France, Hong Kong, India, Israel, Japan, Jordan, Kenya, Malaysia, Mexico, Pakistan, the Philippines, Puerto Rico, South Africa, Spain, Taiwan, Türkiye and the UK. Nigeria isn't on the list.
- **Format:** the Next Generation NCLEX, in use since 1 April 2023, tests clinical judgment through case studies.

## TruMerit (formerly CGFNS)

CGFNS International is now called TruMerit.

- **VisaScreen:** US law requires it for nurses and other health workers seeking a work visa or green card. It checks your education, every licence you hold and your English (TOEFL iBT, IELTS Academic, OET, PTE and others; at-home tests aren't accepted). Nurses must also pass the NCLEX-RN or TruMerit's Qualifying Exam. It costs $740, or $650 more for expedited review.
- **Credentials Evaluation Service report:** compares a nursing education from abroad with US standards and costs $485. TruMerit says all 50 state boards accept it.

## Working as a nurse after you graduate

TruMerit names two routes, each with a US employer as the petitioner: the H-1B, and a registered nurse immigrant visa (green card). The VisaScreen certificate goes with either petition. Green cards for professionals with a bachelor's degree fall under EB-3, which needs an employer petition. See [Post-study work visas by country](/guides/post-study-work-visas-by-country).

## Visas by nationality

Since 1 January 2026, Proclamation 10998 has suspended F, M and J visas for nationals of some countries, Nigeria among them. Check the list before you apply. See [US F-1 visa after admission](/guides/us-f1-student-visa-after-admission).
`,
  faq: [
    ["How much is the NCLEX-RN in 2027?", "$350 from 1 February 2027, up from $200. Testing outside the US adds a $150 international scheduling fee."],
    ["Can I take the NCLEX in Nigeria?", "No. Nigeria isn't one of the countries with NCLEX test centres. The nearest in Africa are in Kenya and South Africa."],
    ["Is CGFNS the same as TruMerit?", "Yes. CGFNS International is now called TruMerit, and its VisaScreen certificate costs $740."],
  ],
  sources: [
    ["NCLEX: fees and payment", NCLEX_FEES],
    ["NCLEX: registration", NCLEX_REG],
    ["NCLEX: testing locations", NCLEX_LOC],
    ["NCLEX: Next Generation NCLEX", NGN],
    ["TruMerit (formerly CGFNS)", TRUMERIT],
    ["TruMerit: VisaScreen", VISASCREEN],
    ["TruMerit: Credentials Evaluation Service report", CES],
    ["TruMerit: fee schedule", TRUMERIT_FEES],
    ["TruMerit: steps to working as a nurse in the US", TRUMERIT_STEPS],
    ["Penn Nursing: international applicants", PENN_INTL],
    ["Penn Nursing: Master of Professional Nursing", PENN_MPN],
    ["Johns Hopkins Nursing: MSN Entry into Nursing", JHU_ENTRY],
    ["Johns Hopkins Nursing: deadlines", JHU_DATES],
    ["Johns Hopkins Nursing: international applicants", JHU_INTL],
    ["US Department of State: employment-based immigrant visas", EB_VISAS],
    ["Federal Register: Proclamation 10998", US_FR],
  ],
  related: ["apply-to-us-universities-as-an-international-student", "us-f1-student-visa-after-admission", "post-study-work-visas-by-country", "how-to-apply-for-a-bachelors-degree-abroad"],
};

// ---------------------------------------------------------------- social work for African students

const STTHOMAS_MSW = "https://health.stthomas.edu/social-work/admissions/masters/";
const CSWE_ACCRED = "https://www.cswe.org/accreditation";
const CSWE_DIRECTORY = "https://www.cswe.org/accreditation/program-directory";
const CSWE_ISWDRES = "https://www.cswe.org/international-degree-review";
const SWE_REG = "https://www.socialworkengland.org.uk/registration/apply-for-registration/";
const CSC_MASTERS = "https://cscuk.fcdo.gov.uk/masters";
const HCW_JOB = "https://www.gov.uk/health-care-worker-visa/your-job";
const MCF_SCHOLARS = "https://mastercardfdn.org/en/what-we-do/our-programs/mastercard-foundation-scholars-program/";
const ERASMUS_CAT = "https://www.eacea.ec.europa.eu/scholarships/erasmus-mundus-catalogue_en";

export const socialWorkAfrica: Guide = {
  slug: "masters-in-social-work-abroad-for-african-students",
  title: "A master's in social work abroad for African students: accreditation, funding and working after (2027)",
  seoTitle: "Master's in social work abroad for African students",
  description:
    "What African students need to know about a social work master's abroad: CSWE accreditation and the degree review for foreign social work degrees in the US, Social Work England registration, the UK Health and Care Worker visa, and scholarships.",
  category: "Applying",
  updated: U,
  keywords: ["masters in social work abroad for African students", "MSW for international students", "CSWE international degree review", "Social Work England registration overseas", "social worker Health and Care Worker visa", "Commonwealth scholarship social work", "fully funded MSW"],
  answer:
    "Choose a social work master's that leads to registration where you want to work: in the US that means a CSWE-accredited MSW, and in the UK registration with Social Work England, which accepts social workers who qualified abroad if they evidence their qualification and English. Social workers (occupation code 2461) qualify for the UK Health and Care Worker visa. If you already hold a social work degree from Africa, CSWE's degree review judges whether it matches a US one, for $170 to $610. Commonwealth Master's Scholarships fund one-year UK master's for many African countries, though the 2027/28 round closed on 20 October 2026.",
  body: `
## Pick a degree that leads to registration

Social work is a regulated profession, so your master's should lead to a licence in the country where you plan to work.

- **United States:** the Council on Social Work Education (CSWE) accredits bachelor's and master's social work programmes. Check a school in CSWE's directory of accredited programmes before you apply.
- **United Kingdom:** you need to register with Social Work England to practise in England. Social workers who qualified outside the UK can apply if they evidence their qualification, meet the English requirements and pay a fee.

## If you already have a social work degree

CSWE's International Social Work Degree Recognition and Evaluation Service (ISWDRES) judges whether a social work degree from abroad is comparable to a US accredited one. That matters for jobs, US graduate admission, licensing and NASW membership. Fees for 2026–27 are a $35 screening form, then $170, $380 or $610 depending on the country group of your degree. A US school may also let holders of a recognised bachelor's in social work take a shorter, advanced-standing MSW.

## An example US MSW

The University of St. Thomas in Minnesota takes 2027 applications with a priority deadline of 10 January 2027 and no application fee. Tuition is $875 a credit: 56 credits for the full MSW, or 39 for advanced standing. Its hybrid options don't meet F-1 in-person rules, so international students need the in-person route.

## Scholarships

- **Commonwealth Master's Scholarships:** fund a one-year taught master's in the UK, with full tuition, return flights and £1,712 a month (£2,000 in London). Nigeria, Ghana, Kenya, Rwanda, South Africa, Tanzania, Uganda and Zambia are among the eligible countries. You apply through your national nominating agency; the 2027/28 round closed on 20 October 2026. See [Commonwealth Scholarships 2027](/guides/commonwealth-scholarships-2027).
- **Mastercard Foundation Scholars:** fund secondary, undergraduate and master's study at partner universities, mostly in Africa but also in Canada, the US and UK. See [Mastercard Foundation Scholarship](/guides/mastercard-foundation-scholarship-2027).
- **Erasmus Mundus:** search the catalogue for social work joint master's; each programme sets its own deadline and scholarships.
- **Chevening:** funds one-year UK master's in any subject.

## Working in the UK after

Social workers, occupation code 2461, are on the list of jobs that qualify for the Health and Care Worker visa, which needs a job offer from an approved employer. See [UK student visa after admission](/guides/uk-student-visa-after-admission).

## US visas

Since 1 January 2026, Proclamation 10998 has suspended F, M and J visas for nationals of some African countries, including Nigeria, Senegal, Tanzania, Zambia and Zimbabwe. Check the list before you apply to a US MSW.
`,
  faq: [
    ["Can a social worker from Nigeria register in the UK?", "Social Work England accepts applications from social workers who qualified outside the UK, if they evidence their qualification, meet the English requirements and pay the fee."],
    ["Is social work on the UK Health and Care Worker visa list?", "Yes. Social workers, occupation code 2461, are on the list of eligible jobs."],
    ["How much does CSWE's review of a foreign social work degree cost?", "A $35 screening form, then $170, $380 or $610 depending on where your degree is from, for 2026–27."],
  ],
  sources: [
    ["University of St. Thomas: MSW admissions", STTHOMAS_MSW],
    ["CSWE: accreditation", CSWE_ACCRED],
    ["CSWE: directory of accredited programmes", CSWE_DIRECTORY],
    ["CSWE: international degree review", CSWE_ISWDRES],
    ["Social Work England: apply for registration", SWE_REG],
    ["Commonwealth Scholarship Commission: Master's Scholarships", CSC_MASTERS],
    ["GOV.UK: Health and Care Worker visa, your job", HCW_JOB],
    ["Mastercard Foundation Scholars Program", MCF_SCHOLARS],
    ["EACEA: Erasmus Mundus catalogue", ERASMUS_CAT],
    ["Federal Register: Proclamation 10998", US_FR],
  ],
  related: ["commonwealth-scholarships-2027", "mastercard-foundation-scholarship-2027", "scholarships-for-nigerian-and-african-students", "uk-student-visa-after-admission"],
};
