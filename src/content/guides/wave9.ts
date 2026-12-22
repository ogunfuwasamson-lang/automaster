import type { Guide } from "../types";

// guides written from the questions behind ChatGPT and Google landings and from comments under scholarship videos
// (Dec 2026). every date and figure was checked on its official page on 11 December 2026; facts that couldn't be
// confirmed on an official page were left out.

const U = "2026-12-11";
const AFRICA_PRICE = "In Africa, Ivyward's checked shortlist is free and ₦10,000 (or the local equivalent) buys 60 credits, with no subscription: an application uses 10.";

const GATES = "https://www.gatescambridge.org/apply/timeline/";
const SI_KAU = "https://kau.se/en/si-scholarship-global-professionals";
const TB_CAL = "https://www.turkiyeburslari.gov.tr/calendar";
const TB_CRIT = "https://www.turkiyeburslari.gov.tr/scholarshipsprograms";
const SH = "https://stipendiumhungaricum.hu/";
const EM_CAT = "https://www.eacea.ec.europa.eu/scholarships/erasmus-mundus-catalogue_en";
const EM_STU = "https://erasmus-plus.ec.europa.eu/opportunities/individuals/students/erasmus-mundus-joint-masters";
const MCF = "https://mastercardfdn.org/en/what-we-do/our-programs/mastercard-foundation-scholars-program/";
const CSC_CN = "https://www.campuschina.org/";
const GKS_ET = "https://et.mofa.go.kr/et-en/brd/m_23675/view.do?seq=758548";
const CHEV_ET = "https://chevening.org/scholarship/ethiopia";
const CHEV_TL = "https://www.chevening.org/scholarships/application-timeline/";
const CHEV_EL = "https://chevening.org/resource-hub/guidance/eligibility/";
const MEXT_ET = "https://www.et.emb-japan.go.jp/itpr_ja/11_000001_01481.html";
const DAAD_EPOS = "https://www2.daad.de/deutschland/stipendium/datenbank/en/21148-scholarship-database/?detail=50076777";
const JJ = "https://www.worldbank.org/en/programs/scholarships/jj-wbgsp";
const CAM_FEE = "https://www.postgraduate.study.cam.ac.uk/application-process/how-do-i-apply/application-fee/application-fee-waivers";
const NAFSA = "https://www.nafsa.org/regulatory-information/proclamation-december-16-2025-travel-ban-effective-january-1-2026";
const CSC_UK = "https://cscuk.fcdo.gov.uk/masters";
const CLARENDON = "https://www.ox.ac.uk/admissions/graduate/fees-and-funding/funding/clarendon/applicants";
const ETA = "https://www.neta.gov.et";

export const ethiopia: Guide = {
  slug: "scholarships-for-ethiopian-students",
  title: "Scholarships for Ethiopian students to study abroad",
  seoTitle: "Fully funded scholarships for Ethiopian students (2027)",
  description:
    "The fully funded scholarships open to Ethiopian citizens for 2027 and 2028, which are still open now, and the rules that differ for applicants from Ethiopia.",
  category: "Funding",
  updated: U,
  keywords: ["scholarships for Ethiopian students", "fully funded scholarships for Ethiopians", "study abroad from Ethiopia", "masters scholarships for Ethiopian students", "Ethiopia scholarships 2027"],
  answer:
    "Ethiopian citizens can apply for most of the big fully funded awards: Chevening in the UK, Gates Cambridge, Erasmus Mundus in Europe, DAAD EPOS in Germany, the Swedish Institute's scholarship for global professionals, Stipendium Hungaricum, Türkiye Bursları, MEXT in Japan, Global Korea and the Chinese Government Scholarship, plus Mastercard Foundation partner universities. Ethiopia is not a Commonwealth member, so Commonwealth scholarships don't apply. Ethiopia is not on the US visa restriction lists in force since 1 January 2026, and Cambridge waives its postgraduate application fee for Ethiopian nationals who have lived in Ethiopia since birth.",
  body: `
## Open now or opening soon for a 2027 start

Checked on each official page on 11 December 2026. Confirm the date on the official page before you plan around it.

| Scholarship | Study in | 2027 deadline | Official page |
| --- | --- | --- | --- |
| [Gates Cambridge](/scholarships/gates-cambridge) | UK (Cambridge) | 6 January 2027 for courses with a January deadline; the 8 December 2026 date has passed. Results by 8 March 2027 | [Gates Cambridge timeline](${GATES}) |
| Swedish Institute Scholarships for Global Professionals | Sweden | Apply to the university by 15 January 2027, then to SI from 9 to 25 February 2027. Ethiopia is an eligible country | [Karlstad University's SI page](${SI_KAU}) |
| Türkiye Bursları | Türkiye | The official calendar gives a general application period of 10 January to 20 February. Master's applicants must be under 30, PhD under 35 | [Application calendar](${TB_CAL}) |
| Joint Japan/World Bank Graduate Scholarship | Partner master's programmes | For nationals of developing countries. Window 1 runs from 18 January to 26 February 2027, window 2 from 29 March to 21 May 2027 | [JJ/WBGSP](${JJ}) |
| Stipendium Hungaricum | Hungary | The 2027/28 call "will open soon". The last round closed on 15 January 2026. Ethiopia is a sending partner | [Stipendium Hungaricum](${SH}) |
| [Erasmus Mundus](/scholarships/erasmus-mundus) Joint Master's | Europe | Set by each programme; most take applications from October to January. €1,400 a month for up to 24 months | [EACEA catalogue](${EM_CAT}) |
| [Mastercard Foundation Scholars](/scholarships/mastercard-foundation) | Partner universities | Set by each partner university. Undergraduate and master's only, not PhD | [Mastercard Foundation](${MCF}) |
| DAAD EPOS | Germany | Set by each course. Ethiopia is on DAAD's list; you need at least two years of related work after your bachelor's | [DAAD EPOS](${DAAD_EPOS}) |
| Chinese Government Scholarship | China | Each Chinese embassy sets its own deadline, usually early in the year. Ask the Chinese Embassy in Ethiopia | [Campus China](${CSC_CN}) |
| Global Korea Scholarship (graduate) | South Korea | The 2027 notice is not out yet. In 2026 the embassy window was 12 to 25 February, with 10 embassy-track and 13 university-track places for Ethiopia | [Korean Embassy in Ethiopia notice](${GKS_ET}) |

## Closed for 2027, open again for 2028

- **Chevening (UK):** Ethiopia is eligible. The 2027/28 round opened in August 2026 and is now closed; shortlisted applicants hear around mid-February 2027. [Chevening in Ethiopia](${CHEV_ET}), [timeline](${CHEV_TL})
- **MEXT (Japan):** the Embassy of Japan in Ethiopia took 2027 applications by post until 29 May 2026. Expect the 2028 call around April. [Embassy of Japan in Ethiopia](${MEXT_ET})

## What's different for Ethiopian applicants

- **No Commonwealth scholarships.** Commonwealth Master's and Shared Scholarships are for citizens of Commonwealth countries, and Ethiopia is not a member. Lists that include them for Ethiopians are wrong. [CSC Master's Scholarships](${CSC_UK})
- **US student visas are possible.** Ethiopia is not on the full or partial restriction lists of the proclamation in force since 1 January 2026. Check the State Department's page before you apply, because the lists can change. [NAFSA summary](${NAFSA})
- **No Cambridge application fee.** Cambridge waives its postgraduate application fee automatically for Ethiopian nationals who have lived in Ethiopia since birth. [Cambridge fee waivers](${CAM_FEE})
- **Japan applications go by post.** The Embassy of Japan in Ethiopia asked for MEXT applications to arrive by postal service, so allow delivery time.

## A plan for the next twelve months

1. **By 6 January 2027:** apply to Cambridge for a course with a January deadline to be considered for Gates Cambridge, with no application fee.
2. **January 2027:** apply to Erasmus Mundus programmes that close in January; apply to Swedish master's programmes by 15 January; watch for the Stipendium Hungaricum call.
3. **18 January to 26 February 2027:** apply in the first Joint Japan/World Bank window if a partner programme fits you.
4. **February 2027:** apply to the Swedish Institute from 9 to 25 February and to Türkiye Bursları by 20 February; watch for the Global Korea notice.
5. **April to May 2027:** apply for MEXT through the Embassy of Japan.
6. **August to October 2027:** apply for Chevening and DAAD EPOS courses for a 2028 start.

Ask referees six weeks ahead and ask for application fee waivers before you pay; see [how to get application fee waivers](/guides/how-to-get-application-fee-waivers). For the order of steps and documents, see [how to apply for a fully funded master's from Ethiopia](/guides/apply-fully-funded-masters-from-ethiopia).

## How Ivyward helps

${AFRICA_PRICE} The agents shortlist programmes and scholarships you're eligible for as a citizen of Ethiopia, draft and fact-check essays from your record, ask for fee waivers and fill in each application form. You review and sign everything.
`,
  faq: [
    ["Which scholarships can Ethiopian students still apply for now?", "As of 11 December 2026: Gates Cambridge for courses with a 6 January 2027 deadline, Erasmus Mundus programmes closing in January, the Swedish Institute scholarship (university by 15 January, SI from 9 to 25 February 2027), Türkiye Bursları (10 January to 20 February), the Joint Japan/World Bank scholarship (first window 18 January to 26 February 2027) and Mastercard Foundation partner universities. Stipendium Hungaricum's 2027/28 call opens soon."],
    ["Are Ethiopians eligible for Commonwealth scholarships?", "No. They are for citizens of Commonwealth countries, and Ethiopia is not a member."],
    ["Can Ethiopians apply for Chevening?", "Yes. The 2027/28 round is closed; the next one opens in August 2027 if Chevening keeps its usual timeline."],
    ["Can Ethiopian students get US student visas in 2027?", "Ethiopia is not on the restriction lists in force since 1 January 2026, so F-1 applications proceed as usual. Check the State Department's page before applying."],
    ["Do Ethiopians pay Cambridge's application fee?", "Not if you are an Ethiopian national who has lived in Ethiopia since birth: Cambridge waives the postgraduate fee automatically."],
  ],
  sources: [
    ["Gates Cambridge: timeline", GATES],
    ["Karlstad University: SI Scholarship for Global Professionals", SI_KAU],
    ["Türkiye Bursları: application calendar", TB_CAL],
    ["World Bank: Joint Japan/World Bank Graduate Scholarship Program", JJ],
    ["Stipendium Hungaricum", SH],
    ["Erasmus+: Erasmus Mundus Joint Masters for students", EM_STU],
    ["Mastercard Foundation Scholars Program", MCF],
    ["DAAD: EPOS scholarship database entry", DAAD_EPOS],
    ["Embassy of Korea in Ethiopia: 2026 GKS graduate notice", GKS_ET],
    ["Chevening in Ethiopia", CHEV_ET],
    ["Chevening: application timeline", CHEV_TL],
    ["Embassy of Japan in Ethiopia: MEXT 2027 call", MEXT_ET],
    ["University of Cambridge: application fee waivers", CAM_FEE],
    ["NAFSA: proclamation of 16 December 2025", NAFSA],
    ["CSC: Master's Scholarships", CSC_UK],
  ],
  related: ["scholarships/mastercard-foundation", "scholarships/gates-cambridge", "scholarships/erasmus-mundus", "apply-fully-funded-masters-from-ethiopia", "fully-funded-scholarships-2027", "how-to-get-application-fee-waivers"],
};

export const openJanMar2027: Guide = {
  slug: "scholarships-closing-january-to-march-2027",
  title: "Scholarships you can still apply for: deadlines January to March 2027",
  seoTitle: "Scholarships still open: deadlines Jan to Mar 2027",
  description:
    "Fully funded scholarships for international students whose 2027 deadlines fall in January, February or March, checked on each official page.",
  category: "Funding",
  updated: U,
  keywords: ["scholarships still open 2027", "scholarship deadlines January 2027", "scholarship deadlines February 2027", "fully funded scholarships open now", "scholarships closing soon"],
  answer:
    "As of 11 December 2026, several fully funded scholarships still take applications for a 2027 start: Gates Cambridge for courses with a 6 January 2027 deadline, Clarendon at Oxford through December and January course deadlines, Erasmus Mundus master's programmes that close in January, the Swedish Institute scholarship (apply to the university by 15 January, then to SI from 9 to 25 February), Türkiye Bursları (10 January to 20 February), the Joint Japan/World Bank scholarship (first window 18 January to 26 February) and the Chinese Government Scholarship through embassies. Stipendium Hungaricum and the Global Korea Scholarship open their 2027 calls in the coming weeks. Chevening and Commonwealth are closed for 2027.",
  body: `
## January 2027

| Scholarship | Study in | What to do by when | Official page |
| --- | --- | --- | --- |
| [Gates Cambridge](/scholarships/gates-cambridge) | UK (Cambridge) | Apply to a Cambridge course with a 6 January 2027 deadline and complete its funding sections. The 8 December date has passed. Results by 8 March 2027 | [Gates Cambridge timeline](${GATES}) |
| [Clarendon](/scholarships/clarendon) | UK (Oxford) | Apply to an Oxford course by its December or January deadline. You're considered automatically, with no separate scholarship form | [Oxford: Clarendon applicants](${CLARENDON}) |
| [Erasmus Mundus](/scholarships/erasmus-mundus) Joint Master's | Europe | Each programme sets its own deadline; most close between October and January. €1,400 a month for up to 24 months, plus fees and travel | [EACEA catalogue](${EM_CAT}) |
| Swedish Institute Scholarships for Global Professionals (step 1) | Sweden | Apply to an eligible master's programme by 15 January 2027 | [Karlstad University's SI page](${SI_KAU}) |

## February 2027

| Scholarship | Study in | What to do by when | Official page |
| --- | --- | --- | --- |
| Swedish Institute Scholarships for Global Professionals (step 2) | Sweden | Apply to SI from 9 to 25 February 2027. Pays tuition, SEK 12,000 a month and a SEK 15,000 travel grant | [Karlstad University's SI page](${SI_KAU}) |
| Türkiye Bursları | Türkiye | The official calendar gives a general application period of 10 January to 20 February. Master's applicants must be under 30, PhD under 35 | [Application calendar](${TB_CAL}) |
| Joint Japan/World Bank Graduate Scholarship | Partner master's programmes | For nationals of developing countries. Window 1 runs from 18 January to 26 February 2027; window 2 from 29 March to 21 May 2027 | [JJ/WBGSP](${JJ}) |
| Global Korea Scholarship (graduate) | South Korea | The 2027 notice is not out yet. In 2026 the embassy track ran from 12 to 25 February | [Korean Embassy in Ethiopia's 2026 notice](${GKS_ET}) |

## January to April, depending on where you apply

| Scholarship | Study in | What to do by when | Official page |
| --- | --- | --- | --- |
| Chinese Government Scholarship | China | Each Chinese embassy sets its own deadline, usually early in the year. Ask the embassy in your country | [Campus China](${CSC_CN}) |
| Stipendium Hungaricum | Hungary | The 2027/28 call "will open soon". The last round closed on 15 January 2026, so expect a similar date | [Stipendium Hungaricum](${SH}) |
| [Mastercard Foundation Scholars](/scholarships/mastercard-foundation) | Partner universities | Each partner university sets its own deadline. For African students; undergraduate and master's, not PhD | [Mastercard Foundation](${MCF}) |

## Closed for 2027

- **Chevening (UK):** the 2027/28 round opened in August 2026 and is closed; shortlisted applicants hear around mid-February 2027. [Chevening timeline](${CHEV_TL})
- **Commonwealth Master's and Shared Scholarships:** closed for 2027. [CSC Master's Scholarships](${CSC_UK})
- **MEXT (Japan):** most embassies take applications in April and May. See the [MEXT 2027 guide](/guides/mext-scholarship-2027).

## How to use the next twelve weeks

1. **This week:** pick two or three of the scholarships above and note each deadline in your own time zone.
2. **By mid-December:** ask your referees, giving them at least three weeks.
3. **Before you pay any application fee:** ask for a fee waiver; see [how to get application fee waivers](/guides/how-to-get-application-fee-waivers).
4. **Two days before each deadline:** submit, so an application form problem doesn't cost you the round.

## How Ivyward helps

Ivyward's checked shortlist is free. The agents find the scholarships and programmes you're eligible for, track each deadline, draft and fact-check essays from your record, ask for fee waivers and fill in each application form. You review and sign everything.
`,
  faq: [
    ["Which fully funded scholarships are still open in December 2026?", "Gates Cambridge (courses with a 6 January 2027 deadline), Clarendon at Oxford (courses with December and January deadlines), Erasmus Mundus programmes closing in January, the Swedish Institute scholarship, Türkiye Bursları from 10 January, the Joint Japan/World Bank scholarship from 18 January, and the Chinese Government Scholarship through embassies."],
    ["Is Chevening still open for 2027?", "No. The 2027/28 round closed in autumn 2026; the next one should open in August 2027."],
    ["When does Türkiye Bursları open?", "The official calendar gives a general application period of 10 January to 20 February."],
    ["What does the Swedish Institute scholarship pay?", "Tuition, SEK 12,000 a month for living costs and a SEK 15,000 travel grant."],
    ["How much does Erasmus Mundus pay?", "€1,400 a month for up to 24 months, plus tuition and travel costs."],
  ],
  sources: [
    ["Gates Cambridge: timeline", GATES],
    ["University of Oxford: Clarendon Scholarships for applicants", CLARENDON],
    ["EACEA: Erasmus Mundus catalogue", EM_CAT],
    ["Karlstad University: SI Scholarship for Global Professionals", SI_KAU],
    ["Türkiye Bursları: application calendar", TB_CAL],
    ["World Bank: Joint Japan/World Bank Graduate Scholarship Program", JJ],
    ["Embassy of Korea in Ethiopia: 2026 GKS graduate notice", GKS_ET],
    ["Stipendium Hungaricum", SH],
    ["Mastercard Foundation Scholars Program", MCF],
    ["Chevening: application timeline", CHEV_TL],
    ["CSC: Master's Scholarships", CSC_UK],
    ["Campus China", CSC_CN],
  ],
  related: ["fully-funded-scholarships-2027", "application-deadlines-2027-intake", "scholarships/gates-cambridge", "scholarships/erasmus-mundus", "how-to-get-application-fee-waivers"],
};

export const applyFromEthiopia: Guide = {
  slug: "apply-fully-funded-masters-from-ethiopia",
  title: "How to apply for a fully funded master's abroad from Ethiopia, step by step",
  seoTitle: "Apply for a funded master's from Ethiopia: steps",
  description:
    "The order of steps, the documents and the official application page for each scholarship open to Ethiopian applicants, checked for 2027.",
  category: "Applying",
  updated: U,
  keywords: ["how to apply scholarship from Ethiopia", "study abroad from Ethiopia step by step", "Ethiopian students apply masters abroad", "ETA document authentication", "fully funded masters Ethiopia how to apply"],
  answer:
    "To apply for a fully funded master's from Ethiopia, choose two or three scholarships whose deadlines you can meet, have your degree and transcripts authenticated online by Ethiopia's Education and Training Authority, prepare a CV, a statement and two or three references, then apply on each scholarship's own site in the order it sets. Some scholarships want you to apply to the university first (DAAD EPOS, Mastercard Foundation, Gates Cambridge), and some want the scholarship application first (Chevening). No agent or payment is needed for any of them.",
  body: `
## Step 1: Pick two or three scholarships you qualify for

Check three things before anything else: that Ethiopia is an eligible country, that you meet the work experience and age rules, and that the deadline is far enough away to get your documents. The [Ethiopian scholarships guide](/guides/scholarships-for-ethiopian-students) lists what is open now. Ethiopia is not a Commonwealth country, so skip Commonwealth scholarships.

## Step 2: Get your documents ready

- **Degree certificate and transcripts, authenticated.** The Education and Training Authority (ETA) authenticates certificates and transcripts from Ethiopian institutions online, with fees paid through its portal. Some universities and embassies also want documents legalised by the Ministry of Foreign Affairs; check each one's instructions. [ETA](${ETA})
- **Passport**, valid for your whole course.
- **English test.** Most universities ask for IELTS, TOEFL or a similar test. Some accept a letter saying your degree was taught in English; see the [medium of instruction letter guide](/guides/medium-of-instruction-letter) and check each programme's page before you book a test.
- **CV** with every period dated, including any gap. See the [CV guide](/guides/cv-for-masters-application).
- **Statement of purpose or motivation letter**, written for each programme.
- **Two or three references.** Ask six weeks before the deadline. A manager who knows your work counts for schemes that ask for work experience.

## Step 3: Apply in the order each scholarship sets

| Scholarship | Where you apply | What comes first |
| --- | --- | --- |
| Gates Cambridge | Cambridge's application portal, with the funding sections of your course application | Both together, by the course's funding deadline. [Timeline](${GATES}) |
| Chevening | Chevening's own portal | The scholarship application, then three UK courses; you need an unconditional offer by Chevening's deadline. [Eligibility](${CHEV_EL}) |
| DAAD EPOS | Directly to up to three German courses, not to DAAD | Admission first. The course nominates you, then DAAD asks you to upload to its portal. [DAAD EPOS](${DAAD_EPOS}) |
| Erasmus Mundus | Directly to the programme's own website | Usually one application with and without scholarship; each programme explains its steps. [Erasmus+](${EM_STU}) |
| Swedish Institute | universityadmissions.se, then the SI portal | University application by 15 January 2027, SI from 9 to 25 February 2027. [Karlstad University's SI page](${SI_KAU}) |
| Mastercard Foundation | A partner university | Through the university; admission alone doesn't guarantee the scholarship. [Mastercard Foundation](${MCF}) |
| Türkiye Bursları | Türkiye Bursları's online system | The scholarship application, from 10 January to 20 February. [Calendar](${TB_CAL}) |
| MEXT | Embassy of Japan in Ethiopia, by post | The embassy's call, usually published in April. [Embassy of Japan](${MEXT_ET}) |

For more on the order, see [admission first or scholarship first](/guides/admission-first-or-scholarship-first).

## Step 4: Ask for fee waivers before you pay

Cambridge waives its postgraduate application fee automatically for Ethiopian nationals who have lived in Ethiopia since birth. Many other schools waive fees on request. See [how to get application fee waivers](/guides/how-to-get-application-fee-waivers).

## Step 5: After you're selected

Accept in writing by the deadline in your offer, then start the student visa. Ethiopia is not on the US visa restriction lists in force since 1 January 2026. See the visa guides for the [UK](/guides/uk-student-visa-after-admission), [Canada](/guides/canada-study-permit-after-admission) and the [US](/guides/us-f1-student-visa-after-admission).

## Watch out for

- **Agents who charge to apply.** Every scholarship above is free to apply for on its own website. See [scholarship and admission scams](/guides/scholarship-and-admission-scams).
- **Old videos and lists.** Deadlines move every year. Use the official page linked in each row.
- **Bachelor's scholarships.** This guide covers master's study. If you're finishing grade 12, Mastercard Foundation partner universities also fund undergraduate study; see the [Mastercard Foundation profile](/scholarships/mastercard-foundation).

## How Ivyward helps

${AFRICA_PRICE} The agents shortlist the scholarships you qualify for, keep each deadline, draft and fact-check your statements and fill in each application form. You review and sign everything.
`,
  faq: [
    ["Where do I apply for a scholarship from Ethiopia?", "On each scholarship's own website or the university's application form, linked in the table above. None needs an agent."],
    ["Who authenticates Ethiopian degrees for study abroad?", "The Education and Training Authority authenticates certificates and transcripts from Ethiopian institutions online."],
    ["Do I need admission before applying for a scholarship?", "For DAAD EPOS, Mastercard Foundation and Gates Cambridge you apply through the university. For Chevening you apply for the scholarship first and need an unconditional offer later."],
    ["Can I apply for more than one scholarship?", "Yes. Apply to two or three whose deadlines you can meet, and check each one's rules on holding other awards."],
    ["Do I need IELTS?", "Usually, but some universities accept proof that your degree was taught in English. Check each programme's page."],
  ],
  sources: [
    ["Education and Training Authority (ETA)", ETA],
    ["Gates Cambridge: timeline", GATES],
    ["Chevening: eligibility", CHEV_EL],
    ["DAAD: EPOS scholarship database entry", DAAD_EPOS],
    ["Erasmus+: Erasmus Mundus Joint Masters for students", EM_STU],
    ["Karlstad University: SI Scholarship for Global Professionals", SI_KAU],
    ["Mastercard Foundation Scholars Program", MCF],
    ["Türkiye Bursları: application calendar", TB_CAL],
    ["Embassy of Japan in Ethiopia: MEXT call", MEXT_ET],
    ["University of Cambridge: application fee waivers", CAM_FEE],
  ],
  related: ["scholarships-for-ethiopian-students", "admission-first-or-scholarship-first", "how-to-get-application-fee-waivers", "scholarships-closing-january-to-march-2027"],
};

export const admissionFirst: Guide = {
  slug: "admission-first-or-scholarship-first",
  title: "Admission first or scholarship first? The order for Chevening, DAAD, Erasmus Mundus, Gates and more",
  seoTitle: "Admission or scholarship first? The order for each",
  description:
    "Which fully funded scholarships want your university admission first and which want the scholarship application first, checked on official pages, plus what to do with an unfunded offer.",
  category: "Funding",
  updated: U,
  keywords: ["admission first or scholarship first", "do I need admission before scholarship", "chevening unconditional offer", "daad epos apply to course", "unfunded offer what to do", "scholarship after admission"],
  answer:
    "It depends on the scholarship. For DAAD EPOS, Erasmus Mundus, Gates Cambridge and Mastercard Foundation you apply through the university or programme, so admission and funding are decided together or one straight after the other. For Chevening you apply for the scholarship first and must hold an unconditional offer from a UK university by Chevening's deadline. For the Swedish Institute scholarship you apply to the university by 15 January and to SI in February, before admission results are out.",
  body: `
## The order for each scholarship

| Scholarship | First step | Then |
| --- | --- | --- |
| Gates Cambridge | Apply to a Cambridge course and complete its funding sections by the course funding deadline | Gates shortlists from those applications. [Timeline](${GATES}) |
| DAAD EPOS | Apply directly to up to three German courses; DAAD doesn't forward applications sent to it | The course's committee nominates candidates, and DAAD asks them to upload to its portal. [DAAD EPOS](${DAAD_EPOS}) |
| Erasmus Mundus | Apply directly to the institution running the programme | The programme ranks applicants and offers scholarships to the best ranked; its website explains the steps with and without scholarship. [Erasmus+](${EM_STU}) |
| Mastercard Foundation | Apply through a partner university | Admission alone doesn't guarantee selection as a Scholar. [Mastercard Foundation](${MCF}) |
| Chevening | Apply for the scholarship and name three UK courses | Hold an unconditional offer from at least one of them by Chevening's deadline (8 July 2027 for this round). [Eligibility](${CHEV_EL}), [timeline](${CHEV_TL}) |
| Swedish Institute (global professionals) | Apply to an eligible master's by 15 January 2027 | Apply to SI from 9 to 25 February 2027; admission results come on 26 March 2027. [Karlstad University's SI page](${SI_KAU}) |
| US graduate assistantships | Apply for admission | Departments offer assistantships to admitted students. See [graduate assistantships explained](/guides/graduate-assistantships-explained). |

## If you're admitted without funding

- **Ask the department.** Ask whether assistantships, tuition waivers or later funding rounds are open to admitted students, and by when.
- **Ask to defer.** Some programmes let you defer a year, which gives you a full scholarship cycle with the offer in hand. Chevening, for example, needs an offer by July.
- **Don't pay a deposit you can't back.** A visa needs proof of funds for the full course, so an unfunded offer you can't pay for won't become a visa. See the [proof of funds guide](/guides/student-visa-proof-of-funds).

## A simple rule

If the scholarship is run by the university or programme (Gates, DAAD EPOS, Erasmus Mundus, Mastercard Foundation), apply for admission and funding at the same time, by the funding deadline. If it's run by a government or foundation separately (Chevening, Swedish Institute), apply to both, and keep both deadlines.

## How Ivyward helps

Ivyward tracks both deadlines for each scholarship on your list, admission and funding, and asks for fee waivers before you pay. You review and sign everything.
`,
  faq: [
    ["Do I need admission before applying for Chevening?", "No. You apply for Chevening first and must hold an unconditional offer from one of your three UK courses by Chevening's deadline."],
    ["Do I apply to DAAD or to the university for EPOS?", "To the course. DAAD does not forward applications sent to it, and the course nominates candidates."],
    ["Does Erasmus Mundus need a separate scholarship application?", "You apply to the programme directly; each programme's website explains its steps with and without scholarship."],
    ["Does a Mastercard Foundation partner admission include the scholarship?", "Not automatically. Admission doesn't guarantee selection as a Scholar."],
    ["What if I'm admitted with no funding?", "Ask the department about assistantships and waivers, ask whether you can defer, and don't pay a deposit you can't fund."],
  ],
  sources: [
    ["Gates Cambridge: timeline", GATES],
    ["DAAD: EPOS scholarship database entry", DAAD_EPOS],
    ["Erasmus+: Erasmus Mundus Joint Masters for students", EM_STU],
    ["Mastercard Foundation Scholars Program", MCF],
    ["Chevening: eligibility", CHEV_EL],
    ["Chevening: application timeline", CHEV_TL],
    ["Karlstad University: SI Scholarship for Global Professionals", SI_KAU],
  ],
  related: ["apply-fully-funded-masters-from-ethiopia", "graduate-assistantships-explained", "fully-funded-scholarships-2027", "scholarships-closing-january-to-march-2027"],
};

export const eligibilityEdgeCases: Guide = {
  slug: "scholarship-eligibility-low-gpa-gap-field-change",
  title: "Can you still get a fully funded scholarship with a low GPA, a gap, a 3-year degree or a different field?",
  seoTitle: "Scholarships with a low GPA, gap or new field",
  description:
    "What Chevening, DAAD EPOS, Erasmus Mundus, the Swedish Institute and Türkiye Bursları actually require on grades, gaps, degree length and field, checked on official pages.",
  category: "Funding",
  updated: U,
  keywords: ["scholarship with low gpa", "fully funded scholarship 2.5 gpa", "scholarship after study gap", "scholarship with 3 year degree", "scholarship for career change masters", "am I eligible for scholarship"],
  answer:
    "Often, yes. Chevening sets no minimum degree class: you need a degree that qualifies you for a UK master's and two years of work experience, which suits applicants with a gap spent working. The Swedish Institute scholarship sets no grade minimum and asks for work and leadership experience instead. DAAD EPOS is the strictest: a degree normally of four years with results in the top third, no more than six years old. Türkiye Bursları asks for 75% for master's applicants and an age under 30.",
  body: `
## What each scholarship asks for

| Scholarship | Grades | Degree and gap | Work experience | Official page |
| --- | --- | --- | --- | --- |
| Chevening | No minimum class; the degree must qualify you for a UK master's | Studies finished at least two years before the deadline; no age limit stated | 2,800 hours (about two years) after your degree | [Eligibility](${CHEV_EL}) |
| Swedish Institute (global professionals) | None stated | Apply to an eligible master's | Demonstrated work and leadership experience | [Karlstad University's SI page](${SI_KAU}) |
| Erasmus Mundus | Set by each programme | A bachelor's (first degree), or in your last year of one | Set by each programme | [Erasmus+](${EM_STU}) |
| DAAD EPOS | Results in the upper third | A bachelor's normally of four years, normally no more than six years old | At least two years of related work after the bachelor's | [DAAD EPOS](${DAAD_EPOS}) |
| Türkiye Bursları | 75% for graduate applicants (90% for medicine, dentistry and pharmacy) | Under 30 for a master's, under 35 for a PhD | Not required | [Criteria](${TB_CRIT}) |

## If your GPA is low

Look first at Chevening, the Swedish Institute and Erasmus Mundus, whose rules set no grade minimum of their own; the university you apply to still sets its entry grade. Türkiye Bursları (75%) and DAAD EPOS (top third) set grade bars. For admission with a 2:2 or a GPA under 3.0, see [master's abroad with a low GPA](/guides/masters-abroad-with-low-gpa).

## If you have a gap

A gap spent working helps with Chevening (two years of work after your degree) and DAAD EPOS (two years of related work). Age limits matter more than gaps: Türkiye Bursları stops at 30 for a master's, and DAAD EPOS expects a degree no more than about six years old. Chevening states no age limit. To explain the gap itself, see [how to explain gap years in your application](/guides/explain-gap-years-in-application), and for other age rules, [scholarship age limits](/guides/scholarship-age-limits).

## If your degree took three years

Erasmus Mundus asks for a first degree, and Chevening for a degree that qualifies you for a UK master's, so a three-year bachelor's can work for both if the university accepts it. DAAD EPOS normally expects four years. In the US, acceptance of three-year degrees varies by university, so check each graduate school's international requirements.

## If you're changing field

Chevening and the Swedish Institute fund the course you're admitted to, and neither requires your degree to match it. DAAD EPOS courses are development-related and ask for related work experience, so a change of field needs work that links the two. Erasmus Mundus programmes set their own background requirements; read the programme's entry page before you apply.

## How Ivyward helps

Ivyward reads each programme's and scholarship's rules against your record, so your shortlist shows only what you qualify for. You review and sign everything.
`,
  faq: [
    ["Can I get Chevening with a 2:2 or a low GPA?", "Chevening sets no minimum class. You need a degree that qualifies you for a UK master's, and the university decides that."],
    ["What GPA does Türkiye Bursları need?", "75% for master's and PhD applicants, 90% for medicine, dentistry and pharmacy."],
    ["Is there an age limit for Chevening?", "None is stated on its eligibility page."],
    ["Can I get DAAD EPOS with a three-year degree?", "DAAD says the bachelor's should normally take four years, with results in the upper third."],
    ["Can I get a scholarship in a different field from my degree?", "Yes, for Chevening and the Swedish Institute, which fund your admitted course. DAAD EPOS wants related work experience."],
  ],
  sources: [
    ["Chevening: eligibility", CHEV_EL],
    ["Karlstad University: SI Scholarship for Global Professionals", SI_KAU],
    ["Erasmus+: Erasmus Mundus Joint Masters for students", EM_STU],
    ["DAAD: EPOS scholarship database entry", DAAD_EPOS],
    ["Türkiye Bursları: scholarship programmes and criteria", TB_CRIT],
  ],
  related: ["masters-abroad-with-low-gpa", "explain-gap-years-in-application", "admission-first-or-scholarship-first", "fully-funded-scholarships-2027"],
};
