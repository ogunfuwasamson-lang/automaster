import type { Guide } from "../types";

// guides written from Google and ChatGPT landings that no guide covered yet (Dec 2026): New Zealand,
// Caribbean students, and Chinese university pages. every date and figure was checked on its official
// page on 11 December 2026; facts that couldn't be confirmed on an official page were left out.

const U = "2026-12-11";

const NZ_STUDENT = "https://www.immigration.govt.nz/visas/fee-paying-student-visa/";
const NZ_PSW = "https://www.immigration.govt.nz/visas/post-study-work-visa/";
const MANAAKI = "https://www.nzscholarships.govt.nz/";
const MANAAKI_AUT = "https://www.aut.ac.nz/study/fees-and-scholarships/scholarships-and-awards-at-aut/manaaki-new-zealand-government-scholarships/manaaki-new-zealand-scholarships-faqs";
const MANAAKI_MASSEY = "https://www.massey.ac.nz/study/scholarships-and-awards/manaaki-new-zealand-scholarships/";
const MANAAKI_AUCKLAND = "https://www.auckland.ac.nz/en/study/international-students/scholarships-loans-and-funding/manaaki-new-zealand-scholarships.html";

const CSC_UK = "https://cscuk.fcdo.gov.uk/scholarships/commonwealth-masters-scholarships/";
const CHEVENING = "https://www.chevening.org/scholarship/";
const OAS = "https://www.oas.org/en/scholarships/";
const FULBRIGHT = "https://foreign.fulbrightonline.org/";
const GATES = "https://www.gatescambridge.org/";

const SH_VISA = "https://english.shanghai.gov.cn/en-FAQs-StudyinShanghai/20250819/90ff9277ce954fb69d648ad19e4ab4a1.html";
const SH_REG = "https://english.shanghai.gov.cn/en-FAQs-StudyinShanghai/20250926/cc9685e61349446691993b0020a27c94.html";
const BJ_VISA = "https://english.beijing.gov.cn/studyinginbeijing/visaapplications/202306/t20230614_3134241.html";

export const newZealand: Guide = {
  slug: "study-in-new-zealand",
  title: "Studying in New Zealand: student visa, money to show, work rights and the Manaaki scholarship",
  seoTitle: "Study in New Zealand: visa, costs, work and Manaaki",
  description:
    "How to study in New Zealand as an international student: the student visa, the NZD 20,000 a year you must show, working 25 hours a week, the post-study work visa and who can get a Manaaki scholarship.",
  category: "Countries",
  updated: U,
  keywords: ["study in New Zealand", "New Zealand student visa", "New Zealand student visa funds", "post study work visa New Zealand", "Manaaki New Zealand scholarship", "masters in New Zealand for international students"],
  answer:
    "To study in New Zealand you need an offer from a New Zealand institution, proof that you've paid a year's tuition and NZD 20,000 a year for living costs, and a Fee Paying Student Visa, which costs from NZD 850. You can work up to 25 hours a week during study, and a master's or doctoral graduate can get a post-study work visa for up to 3 years. The government's Manaaki scholarship is mainly for Pacific and South-East Asian citizens.",
  body: `
## The student visa

You apply for the **Fee Paying Student Visa** online once you hold an offer. Immigration New Zealand lists:

- **Fee:** from NZD 850.
- **Processing:** 80% of applications decided within 5 weeks.
- **Length:** up to 4 years, usually for the period you've paid for.
- **Insurance:** travel and health insurance from the start of your course until your visa ends. PhD students don't need it.
- **Family:** your partner and children can't be on your application. They apply for their own visas based on their relationship to you.

## Money you must show

- **Tuition:** proof that you've paid the fees for the course, or for one year if the course is longer.
- **Living costs:** **NZD 20,000 a year** for tertiary study of a year or more, or NZD 1,667 a month for shorter study.
- A sponsor can guarantee your living costs instead.

## Working while you study

The visa lets you work **up to 25 hours a week** during study and full time in the holidays.

## After you graduate: the post-study work visa

If you studied in New Zealand for an eligible qualification, usually with at least 30 weeks of full-time study, you can apply for a Post Study Work Visa:

| Your qualification | How long the visa lasts |
| --- | --- |
| Master's or doctoral degree | Up to 3 years |
| Bachelor's or honours degree | The time you studied, up to 3 years |
| Level 8 postgraduate diploma or certificate | The time you studied, up to 3 years |
| Level 7 graduate diploma after a bachelor's | The time you studied on it, up to 1 year |

- **Fee:** from NZD 1,670.
- **When to apply:** within 3 months of your student visa ending, or 6 months for doctoral graduates.
- **Work:** with a bachelor's degree or higher you can work in any job. Your partner can apply for a work visa.

## The Manaaki New Zealand Scholarship

New Zealand's government scholarship, run by the Ministry of Foreign Affairs and Trade.

- **Who can apply:** citizens of eligible developing countries, mainly in the Pacific and South-East Asia. For study starting in 2027, AUT's page lists Pacific countries plus Cambodia, Indonesia, Laos, Malaysia, Nepal, the Philippines, Thailand, Timor-Leste and Vietnam. No African country is on that list. Eligibility changes each year.
- **What it covers:** full tuition, return economy flights, travel and medical insurance, an establishment allowance and a living allowance. Massey lists the living allowance as NZ$615 a week and the establishment allowance as NZ$3,000.
- **Dates:** the round for study starting in 2027 ran from 1 March to 10 April 2026.
- **After the scholarship:** you must go home for at least two years.

## How Ivyward helps

Ivyward includes New Zealand programmes when it's one of your regions, keeps each deadline, drafts and fact-checks your statements and fills in each application. You review and sign everything.
`,
  faq: [
    ["How much money do I need to show for a New Zealand student visa?", "NZD 20,000 a year for living costs if you study for a year or more (NZD 1,667 a month for shorter study), plus proof that you've paid a year's tuition or the whole course if shorter."],
    ["How many hours can international students work in New Zealand?", "Up to 25 hours a week during study, and full time in the holidays."],
    ["How long is the post-study work visa in New Zealand after a master's?", "Up to 3 years for a master's or doctoral graduate. Apply within 3 months of your student visa ending."],
    ["Can African students get the Manaaki New Zealand Scholarship?", "Not in the latest round. For study starting in 2027, the eligible countries listed by AUT were in the Pacific and Asia. Eligibility changes each year, so check the Manaaki site before the next round."],
    ["How much does a New Zealand student visa cost?", "From NZD 850, according to Immigration New Zealand."],
  ],
  sources: [
    ["Immigration New Zealand: Fee Paying Student Visa", NZ_STUDENT],
    ["Immigration New Zealand: Post Study Work Visa", NZ_PSW],
    ["Manaaki New Zealand Scholarships", MANAAKI],
    ["AUT: Manaaki New Zealand Scholarships FAQs", MANAAKI_AUT],
    ["Massey University: Manaaki New Zealand Scholarships", MANAAKI_MASSEY],
    ["University of Auckland: Manaaki New Zealand Scholarships", MANAAKI_AUCKLAND],
  ],
  related: ["study-in-australia", "post-study-work-visas-by-country", "student-visa-proof-of-funds", "affordable-countries-to-study-abroad"],
};

export const caribbean: Guide = {
  slug: "scholarships-for-caribbean-students",
  title: "Scholarships for Caribbean students to study abroad: what each country can apply for",
  seoTitle: "Scholarships for Caribbean students: what you can apply for",
  description:
    "Which fully funded scholarships students from Jamaica, Guyana, Barbados, Trinidad and Tobago, Haiti and the rest of the Caribbean can apply for: Commonwealth, Chevening, OAS, Fulbright and those open to all.",
  category: "Funding",
  updated: U,
  keywords: ["scholarships for Caribbean students", "scholarships for Jamaican students", "scholarships for Guyanese students", "scholarships for Barbados students", "scholarships for Trinidad and Tobago students", "OAS scholarship", "Commonwealth scholarship Caribbean"],
  answer:
    "Caribbean students can apply for Chevening (UK), Fulbright (US, through the US embassy), the OAS Academic Scholarship of up to US$10,000 a year, and scholarships open to every nationality such as Gates Cambridge, Clarendon and Erasmus Mundus. Commonwealth Master's Scholarships are open to Belize, Dominica, Grenada, Guyana, Jamaica, Saint Lucia and Saint Vincent and the Grenadines, but not to Barbados, Antigua or Trinidad and Tobago.",
  body: `
## Commonwealth Master's Scholarships (UK)

Fully funded UK master's for citizens of low- and middle-income Commonwealth countries, through a nominating body in your country.

- **Caribbean countries on the 2027/28 list:** Belize, Dominica, Grenada, Guyana, Jamaica, Saint Lucia, Saint Vincent and the Grenadines, and Montserrat.
- **Not on the list:** Antigua and Barbuda, Barbados, and Trinidad and Tobago.
- **2027/28 round:** closed on 20 October 2026. Nominees hear by July 2027, and study starts in September or October 2027.

## Chevening (UK)

Fully funded UK master's for people with at least two years' work experience. Chevening has pages for Antigua and Barbuda, the Bahamas, Barbados, Belize, Cuba, Dominica, the Dominican Republic, Grenada, Guyana, Haiti, Jamaica, Saint Kitts and Nevis, Saint Lucia, Saint Vincent and the Grenadines, Trinidad and Tobago and several British territories. Check your country's page for the number of awards and any priority subjects.

- **Next round:** applications usually open in early August and close in early October, about 11 months before the course starts. The 2027/28 round closed on 6 October 2026.

## OAS Academic Scholarship Program

The Organization of American States funds study for citizens and permanent residents of its member states.

- **Amount:** up to **US$10,000 per academic year** for master's, doctoral and graduate research.
- **Undergraduates:** only the last two years, and only for citizens and residents of the English-speaking Caribbean and Suriname.
- **Where:** you must study outside your own country.
- **After:** you're generally expected to go home when you finish.

The OAS also lists partnership programmes with universities that offer tuition waivers and discounts.

## Fulbright Foreign Student Program (US)

Fulbright funds master's and PhD study in the US. You apply through the Fulbright office or US embassy in your country, which sets its own deadline.

## Open to every nationality

- **Gates Cambridge:** for any non-UK citizen applying to a full-time postgraduate degree at Cambridge. The remaining 2027 deadline is 6 January 2027 for some courses.
- **Clarendon (Oxford):** you're considered automatically when you apply to an Oxford course by its funding deadline.
- **Erasmus Mundus:** full scholarships for joint master's programmes across Europe, with most deadlines between October and February.

## How Ivyward helps

Ivyward checks which of these your citizenship makes you eligible for, keeps each deadline and draft, and fills in each application. You review and sign everything.
`,
  faq: [
    ["Is Jamaica eligible for the Commonwealth Master's Scholarship?", "Yes. Jamaica is on the 2027/28 eligible list, as are Belize, Dominica, Grenada, Guyana, Saint Lucia and Saint Vincent and the Grenadines. The 2027/28 round closed on 20 October 2026."],
    ["Can students from Barbados or Trinidad and Tobago get a Commonwealth Master's Scholarship?", "No. Barbados, Trinidad and Tobago and Antigua and Barbuda aren't on the 2027/28 eligible list. Chevening, Fulbright, OAS and the scholarships open to all nationalities are still open to them."],
    ["How much is the OAS scholarship?", "The OAS Academic Scholarship Program gives up to US$10,000 per academic year for master's, doctoral and graduate research, for study outside your own country."],
    ["Can Haitian students apply for Chevening?", "Chevening has a page for Haiti. Check it for the number of awards and the rules before the next round opens, usually in early August."],
  ],
  sources: [
    ["Commonwealth Scholarship Commission: Commonwealth Master's Scholarships", CSC_UK],
    ["Chevening: scholarships and country pages", CHEVENING],
    ["Organization of American States: scholarships", OAS],
    ["Fulbright Foreign Student Program", FULBRIGHT],
    ["Gates Cambridge", GATES],
  ],
  related: ["scholarships/commonwealth-masters", "scholarships/chevening", "scholarships/fulbright-foreign-student", "scholarships/gates-cambridge", "fully-funded-scholarships-2027", "scholarships-closing-january-to-march-2027"],
};

export const china2027: Guide = {
  slug: "study-in-china",
  title: "Studying in China: Chinese Government Scholarship, applying to a university and the X1 visa",
  seoTitle: "Study in China: CSC, applying and the X1 student visa",
  description:
    "How to study in China as an international student: the Chinese Government Scholarship, applying to a Chinese university, the JW201 or JW202 form, the X1 visa and the residence permit you need within 30 days.",
  category: "Countries",
  updated: U,
  keywords: ["study in China", "how to apply to Chinese universities", "Chinese Government Scholarship", "CSC scholarship", "X1 visa China", "JW202 form", "study in China for African students", "masters in China in English"],
  answer:
    "Most international students on full funding in China hold the Chinese Government Scholarship, applied for on campuschina.org through the Chinese embassy in their country or a designated university. Once admitted, you get an admission notice and a JW201 or JW202 form, apply for an X1 visa for study longer than 180 days, and must get a residence permit within 30 days of arriving. Many master's and PhD programmes are taught in English.",
  body: `
## Two ways in

- **On a Chinese Government Scholarship:** apply on campuschina.org through the Chinese embassy in your country (Type A) or a university authorised to recruit scholarship students (Type B). Each embassy and university sets its own deadline, mostly between January and April for a September start. The age limits are under 25 for bachelor's, under 35 for master's and under 40 for PhD. [See the 2027-28 guide](/guides/chinese-government-scholarship-2027).
- **Self-funded or on a university scholarship:** apply directly to the university's international student office through its own online system. Many universities also have their own scholarships for international students.

## Applying to a Chinese university

1. **Pick programmes taught in English** in your field, unless you have HSK level 4 or higher for Chinese-taught programmes.
2. **For a research master's or PhD, email a supervisor.** A pre-admission or acceptance letter strengthens a scholarship application.
3. **Prepare your documents:** passport, notarised degree certificate and transcripts, a study plan, two recommendation letters for graduate study, a police certificate and the Foreigner Physical Examination Form.
4. **Apply before the university's or embassy's deadline.** Universities slow down around Chinese New Year, which falls on 6 February 2027.

## After you're admitted: the student visa

The university sends you an **admission notice** and a **JW201 or JW202 form** (Visa Application for Study in China).

- **X1 visa:** for study longer than 180 days. You need the admission notice and the JW201 or JW202 form, with the usual passport, photo and visa form.
- **X2 visa:** for study of 180 days or less. You need the admission notice, and in Shanghai the DQ form.

## After you arrive

- **Residence permit:** X1 holders must apply for a residence permit at the local exit-entry office **within 30 days** of entering China.
- **Health check:** students entering on an X1 visa need one. X2 holders are exempt.

## How Ivyward helps

Ivyward finds English-taught programmes that fit you, drafts your study plan and supervisor emails from your record, and tracks embassy and university deadlines. You review and sign everything.
`,
  faq: [
    ["Do I need to speak Chinese to study in China?", "Not always. Many master's and PhD programmes are taught in English. Chinese-taught graduate programmes usually ask for HSK level 4."],
    ["Which visa do I need to study in China?", "An X1 visa for study longer than 180 days, using the admission notice and the JW201 or JW202 form from your university. An X2 visa covers study of 180 days or less."],
    ["How soon do I need a residence permit in China?", "X1 visa holders must apply for a residence permit within 30 days of entering China."],
    ["How do I apply to a Chinese university?", "Apply directly through the university's international student system if you're self-funded, or on campuschina.org through your country's Chinese embassy or a designated university for the Chinese Government Scholarship."],
  ],
  sources: [
    ["Shanghai government: applying for a study visa", SH_VISA],
    ["Shanghai government: registration guide for international students", SH_REG],
    ["Beijing government: visa applications for students", BJ_VISA],
    ["Campus China (China Scholarship Council)", "https://www.campuschina.org/"],
  ],
  related: ["chinese-government-scholarship-2027", "scholarships/chinese-government-scholarship", "how-to-email-a-professor", "affordable-countries-to-study-abroad"],
};
