import type { Guide } from "../types";

// batch 1 of the topics visitors from Google and AI assistants asked about that no guide covered (Dec 2026):
// Indonesia, Nepal, Morocco, Jordan and the Arab world, Mozambique and Portuguese-speaking Africa, applying in
// France, UCL, the University of Toronto, research vs course master's in Canadian engineering, and AI master's in
// Europe. every date and figure was read on its official page on 11 and 12 December 2026; anything an official
// page didn't confirm was left out.

const U = "2026-12-12";

const CHEVENING_TIMELINE = "https://www.chevening.org/scholarships/application-timeline/";
const CHEVENING_ELIG = "https://www.chevening.org/resource-hub/guidance/eligibility/";
const CSC_UK = "https://cscuk.fcdo.gov.uk/scholarships/commonwealth-masters-scholarships/";
const ERASMUS = "https://erasmus-plus.ec.europa.eu/opportunities/individuals/students/erasmus-mundus-joint-masters";
const MANAAKI_COUNTRIES = "https://www.nzscholarships.govt.nz/check-eligible-countries/";
const EPOS_TERMS = "https://www2.daad.de/deutschland/stipendium/datenbank/en/21148-scholarship-database.pdf?detail=50076777";
const EPOS_LIST = "https://static.daad.de/media/daad_de/pdfs_nicht_barrierefrei/in-deutschland-studieren-forschen-lehren/dac_laenderliste_epos.pdf";
const TURKIYE_CAL = "https://www.turkiyeburslari.gov.tr/calendar";
const TURKIYE_FULL = "https://www.turkiyeburslari.gov.tr/tamzamanlibursprogram";
const SH_PARTNERS = "https://stipendiumhungaricum.hu/partners/";
const SH_NEWS = "https://stipendiumhungaricum.hu/news/stipendium-hungaricum-scholarship-applications-opening-soon/";
const EIFFEL = "https://www.campusfrance.org/en/france-excellence-eiffel-scholarship-program";
const US_PROCLAMATION = "https://www.whitehouse.gov/presidential-actions/2025/12/restricting-and-limiting-the-entry-of-foreign-nationals-to-protect-the-security-of-the-united-states/";

// ---------------------------------------------------------------- Indonesia

const LPDP_BOOKLET = "https://lpdp-belakang.kemenkeu.go.id/storage/programs/files/i0BTM5pMoHFyvqD1wX2ETOY4sCT8DkFbaIbNDgW1.pdf";
const GARUDA = "https://beasiswagaruda.kemdiktisaintek.go.id/buku-panduan-pendaftaran-beasiswa-garuda-2027.pdf";
const AAI_DATES = "https://www.australiaawardsindonesia.org/content/31/important-dates";
const AAI_ABOUT = "https://www.australiaawardsindonesia.org/content/325/12/about-long-term-awards?sub=true";
const AMINEF = "https://www.aminef.or.id/grants-for-indonesians/deadlines-timeline/";
const AMINEF_COVER = "https://www.aminef.or.id/grants-for-indonesians/fulbright-programs/scholarship/";
const MEXT_ID = "https://www.id.emb-japan.go.jp/itpr_id/sch_rs.html";
const CGS_ID = "https://id.china-embassy.gov.cn/eng/whjy/lxxx/202610/t20261027_12047772.htm";
const MANAAKI_ID = "https://kemdiktisaintek.go.id/announcement/article/pembukaan-manaaki-new-zealand-scholarship-programme-intake-2027";
const CHEVENING_ID = "https://www.chevening.org/scholarship/indonesia/";
const JJ = "https://www.worldbank.org/en/programs/scholarships/jj-wbgsp";
const JJ_COUNTRIES = "https://www.worldbank.org/en/brief/2026/07/15/countries-eligible-for-jjwbgsp-scholarship";

export const indonesia: Guide = {
  slug: "scholarships-for-indonesian-students",
  title: "Scholarships for Indonesian students to study abroad: LPDP, Australia Awards, Fulbright and more",
  seoTitle: "Scholarships for Indonesian students: LPDP and more",
  description:
    "The scholarships Indonesians can use for a master's or PhD abroad: LPDP's age limits and service rule, Australia Awards (opens 1 February 2027), Fulbright (15 February), the Chinese Government Scholarship (14 February 2027) and others.",
  category: "Funding",
  updated: U,
  keywords: ["scholarships for Indonesian students", "LPDP scholarship", "beasiswa S2 luar negeri", "Australia Awards Indonesia 2028", "Fulbright Indonesia AMINEF", "MEXT Indonesia", "Chinese Government Scholarship Indonesia"],
  answer:
    "Indonesians have a strong home scholarship, LPDP, which funds master's and doctoral study abroad for Indonesian citizens and asks you to return and contribute in Indonesia for twice your study period. The next rounds open soonest for Australia Awards Indonesia (1 February to 28 April 2027, for the 2028 intake), Fulbright through AMINEF (15 February) and the Chinese Government Scholarship (before 14 February 2027). Indonesia isn't a Commonwealth country, so Commonwealth Scholarships aren't open to Indonesians.",
  body: `
## LPDP

LPDP (the Indonesia Endowment Fund for Education) is the biggest route for Indonesians. Its 2026 booklets set out the rules:

- **Who:** Indonesian citizens. The general track asks for a GPA of at least 3.00 for a master's (S2) and 3.25 for a doctorate (S3).
- **Length:** up to 24 months for a master's and 48 months for a doctorate, including joint and double degrees.
- **Age:** at most 35 for a master's and 40 for a doctorate on the general track, counted on 31 December of the year you register. Civil servants and some affirmation tracks have higher limits.
- **What it pays:** tuition, travel, visa, health insurance, a monthly living allowance and, for doctoral students, a family allowance.
- **Service rule:** you return and contribute in Indonesia for twice the length of your studies.

The second 2026 round took registrations from 30 June to 31 July 2026. LPDP hadn't published its 2027 dates when we checked, so watch its own site.

For a bachelor's degree abroad, the LPDP-funded **Beasiswa Garuda 2027** is open now: registration runs from 12 November 2026 to 4 January 2027, with the aptitude test from 18 to 22 January 2027. It carries the same return rule of twice the study period.

## Australia Awards Indonesia

Australia Awards fund a master's or PhD in Australia for Indonesians "with the potential to contribute positively to sustainable development", with priority for people with disability, women from disadvantaged backgrounds and target provinces.

| Intake | Opens | Closes |
|---|---|---|
| 2028 | 1 February 2027 | 28 April 2027, 11:00 WIB |

Selection takes at least four months after the deadline. See also our [Australia Awards guide](/guides/australia-awards-scholarships) and [studying in Australia](/guides/study-in-australia).

## Fulbright (AMINEF)

AMINEF lists **15 February** as the deadline for both the Fulbright Master's and PhD programmes. Fulbright pays tuition, living costs, health insurance, return airfare and J-1 visa support, but not dependents. See the [Fulbright profile](/scholarships/fulbright-foreign-student).

## Chevening

Chevening has an Indonesia page. The 2027-28 round opened in August and closed in October 2026, so the next chance is the 2028-29 round. You need at least two years of work experience (2,800 hours), three UK course choices and an unconditional offer, and you return home for at least two years afterwards. See [Chevening 2027-2028](/guides/chevening-scholarship-2027-2028).

## Asian government scholarships

- **Chinese Government Scholarship:** the Chinese embassy in Jakarta's 2027/2028 call asks you to apply on campuschina.org before **14 February 2027**, using agency number 3602. Master's applicants must be under 35 and doctoral applicants under 40. It's a full scholarship but doesn't pay international travel. See our [Chinese Government Scholarship 2027 guide](/guides/chinese-government-scholarship-2027).
- **MEXT (Japan):** the embassy's 2027 research student round ran from 1 to 22 April 2026, so expect the next one around April 2027. Applicants were under 35 (born on or after 2 April 1992) with a GPA of 3.2 or more and TOEFL iBT 72, IELTS 5.5 or JLPT N2. The monthly stipend is about ¥144,000 for a master's and ¥145,000 for a doctorate. See [MEXT 2027](/guides/mext-scholarship-2027).
- **Global Korea Scholarship:** the Korean embassy runs an embassy track for graduate study. The last notice we could read closed on 28 February 2025 with 30 places for Indonesia. See [GKS 2027](/guides/global-korea-scholarship-2027).
- **Manaaki New Zealand:** Indonesia is on the eligible list for postgraduate study. The 2027 intake closed on 31 March 2026.

## Open to every nationality

- **Erasmus Mundus:** you apply to each joint master's directly, mostly between October and January, so this is the window now. See [Erasmus Mundus 2027](/guides/erasmus-mundus-2027).
- **DAAD EPOS:** Indonesia is on the eligible country list for these development-related master's courses in Germany. You need two years of related work, and the master's rate is €992 a month.

## Not open to Indonesians

- **Commonwealth Master's Scholarships**, because Indonesia isn't a Commonwealth country.
- **The Joint Japan/World Bank Graduate Scholarship** for 2027, whose country list doesn't include Indonesia.
`,
  faq: [
    ["What is the age limit for LPDP?", "On the general track, 35 for a master's and 40 for a doctorate, counted on 31 December of the year you register. Civil servants and some affirmation tracks have higher limits."],
    ["Do LPDP scholars have to return to Indonesia?", "Yes. LPDP asks you to return and contribute in Indonesia for twice the length of your studies."],
    ["When does Australia Awards Indonesia open for 2028?", "Applications for the 2028 intake open on 1 February 2027 and close on 28 April 2027 at 11:00 WIB."],
    ["Can Indonesians apply for Commonwealth Scholarships?", "No. Commonwealth Master's Scholarships are for citizens of eligible Commonwealth countries, and Indonesia isn't one."],
  ],
  sources: [
    ["LPDP: STEM Industri Strategis booklet, 2026 round 2", LPDP_BOOKLET],
    ["Kemdiktisaintek: Beasiswa Garuda 2027 guide", GARUDA],
    ["Australia Awards Indonesia: important dates", AAI_DATES],
    ["Australia Awards Indonesia: about long-term awards", AAI_ABOUT],
    ["AMINEF: deadlines and timeline", AMINEF],
    ["AMINEF: Fulbright scholarship benefits", AMINEF_COVER],
    ["Chevening in Indonesia", CHEVENING_ID],
    ["Chevening eligibility", CHEVENING_ELIG],
    ["Embassy of China in Indonesia: 2027/2028 Chinese Government Scholarship", CGS_ID],
    ["Embassy of Japan in Indonesia: MEXT research students 2027", MEXT_ID],
    ["Kemdiktisaintek: Manaaki New Zealand intake 2027", MANAAKI_ID],
    ["Manaaki New Zealand: eligible countries", MANAAKI_COUNTRIES],
    ["DAAD: EPOS country list", EPOS_LIST],
    ["DAAD: EPOS scholarship terms", EPOS_TERMS],
    ["European Commission: Erasmus Mundus Joint Masters", ERASMUS],
    ["Commonwealth Master's Scholarships", CSC_UK],
    ["World Bank: countries eligible for JJ/WBGSP in 2027", JJ_COUNTRIES],
  ],
  related: ["australia-awards-scholarships", "scholarships/fulbright-foreign-student", "chinese-government-scholarship-2027", "mext-scholarship-2027", "fully-funded-scholarships-2027"],
};

// ---------------------------------------------------------------- Nepal

const CHEVENING_NP = "https://www.chevening.org/scholarship/nepal/";
const USEF_TIMELINE = "https://usefnepal.org/fulbright/ffsp/program-timeline/";
const USEF_INFO = "https://usefnepal.org/fulbright/ffsp/program-information/";
const AA_NP = "https://www.dfat.gov.au/geo/nepal/development-assistance/australia-awards-nepal";
const AA_SAM = "https://australiaawardssouthasiamongolia.org/scholarships/";
const AA_NP_PDF = "https://www.dfat.gov.au/sites/default/files/australia-awards-nepal-information-for-intake.pdf";
const MEXT_NP = "https://www.np.emb-japan.go.jp/itpr_ja/11_000001_00923.html";
const INDIA_NP = "https://www.indembkathmandu.gov.in/about-education-and-scholarship";
const SJSS = "https://www.indembkathmandu.gov.in/sjss";
const GKS_NP = "https://overseas.mofa.go.kr/np-en/brd/m_25533/view.do?seq=68";
const CGS_NP = "https://moest.gov.np/content/13538/notice-regarding-the-call-for-applications-for/";

export const nepal: Guide = {
  slug: "scholarships-for-nepali-students",
  title: "Scholarships for Nepali students to study abroad: Fulbright, Australia Awards, World Bank, India and more",
  seoTitle: "Scholarships for Nepali students to study abroad",
  description:
    "The scholarships open to Nepali students for a master's or PhD abroad: the World Bank's JJ/WBGSP (opens 18 January 2027), Australia Awards Nepal, Fulbright through USEF, MEXT, Manaaki, Chevening and India's scholarships for Nepalese nationals.",
  category: "Funding",
  updated: U,
  keywords: ["scholarships for Nepali students", "scholarships for Nepalese students abroad", "Fulbright Nepal USEF", "Australia Awards Nepal", "MEXT Nepal", "Indian embassy scholarship Nepal", "JJ/WBGSP Nepal"],
  answer:
    "Nepali students can apply for Chevening, Fulbright through USEF Nepal, Australia Awards Nepal, MEXT, Manaaki New Zealand, Erasmus Mundus and the Joint Japan/World Bank Graduate Scholarship, whose first 2027 window runs from 18 January to 26 February 2027. India offers around 1,500 scholarships and seats a year to Nepalese nationals. Nepal isn't a Commonwealth country, so Commonwealth Master's Scholarships aren't open to Nepalis.",
  body: `
## What opens next

| Scholarship | Next window | Level |
|---|---|---|
| Joint Japan/World Bank (JJ/WBGSP) | 18 January to 26 February 2027, then 29 March to 21 May 2027 | Master's |
| Australia Awards Nepal | Opens 1 February and closes 30 April each year; reopens early 2027 | Master's |
| India's Silver Jubilee Scholarship | Opens February or March | Master's and PhD |
| Erasmus Mundus | Mostly October to January | Master's |

## Joint Japan/World Bank Graduate Scholarship

Nepal is on the 2027 eligible list. You need at least three years of development-related work after your bachelor's, gained in the last six years, a current development job and unconditional admission to one of the participating master's programmes. It pays tuition, a living allowance and airfare plus a US$600 travel allowance, and you return home after you graduate.

## Australia Awards Nepal

DFAT runs Australia Awards Scholarships in Nepal. The regional office says applications open on 1 February and close on 30 April each year and will reopen in early 2027. The terms published for the 2026 intake were a master's by coursework or research, at least three years of full-time work after your bachelor's, IELTS 6.5 with no band below 6.0, and leaving Australia for at least two years after the award. See our [Australia Awards guide](/guides/australia-awards-scholarships).

## Fulbright through USEF Nepal

USEF Nepal runs the Fulbright Foreign Student Program for a US master's. The round for study starting in fall 2027 opened on 1 February 2026 and closed on 31 May 2026, so expect the next round to follow the same pattern. Applicants must be Nepali citizens living in Nepal with 16 years of education, at least 60% or a 3.0 GPA and three years of work after their bachelor's. Medicine and nursing are excluded, and there's a two-year home residency rule.

## Scholarships from India

The Embassy of India in Kathmandu says it provides "around 1500 scholarships/seats" a year to Nepalese nationals. For postgraduate study:

- **Silver Jubilee Scholarship Scheme:** master's and PhD in non-medical subjects, applied for online in February or March. Applicants must be 18 to 30, and the fee is NRs. 400.
- **Homi Jahangir Bhabha Scholarship:** ME and M.Tech, opening in April or May.
- **Nepal Aid Fund:** M.Sc. Agriculture, opening in April or May.
- **Forest Research Institute:** M.Sc. Forestry, opening in February or March.
- **AYUSH:** postgraduate and PhD study in traditional medicine, opening in May or June.

## Japan, Korea, China and New Zealand

- **MEXT:** the Japanese embassy's 2027 research student round took documents by email until 31 May 2026, with a written exam on 18 June. Applicants were under 35 (born on or after 2 April 1992) with at least 70% (CGPA 3.1) in natural sciences or 60% (CGPA 2.5) in humanities and social sciences. See [MEXT 2027](/guides/mext-scholarship-2027).
- **Global Korea Scholarship:** the embassy track had 4 places for Nepal in 2024, with a deadline on 4 March 2024 and applicants under 40. See [GKS 2027](/guides/global-korea-scholarship-2027).
- **Chinese Government Scholarship:** in Nepal the call goes through the Ministry of Education, Science and Technology. Watch its notices. See the [Chinese Government Scholarship 2027 guide](/guides/chinese-government-scholarship-2027).
- **Manaaki New Zealand:** Nepal is on the eligible list for postgraduate certificates, diplomas, master's and PhDs. Applications are closed for now.

## UK and Europe

- **Chevening:** Nepal has a country page. The 2027-28 round closed in October 2026. See [Chevening 2027-2028](/guides/chevening-scholarship-2027-2028).
- **DAAD EPOS:** Nepal is on the eligible list for these development-related master's courses in Germany. You need two years of related work, and the master's rate is €992 a month.
- **Erasmus Mundus:** open to every nationality. See [Erasmus Mundus 2027](/guides/erasmus-mundus-2027).

## Not open to Nepalis

Commonwealth Master's Scholarships are only for citizens of eligible Commonwealth countries, and Nepal isn't one.
`,
  faq: [
    ["Can Nepali students apply for Commonwealth Scholarships?", "No. Nepal isn't a Commonwealth country, so it isn't on the list for Commonwealth Master's Scholarships."],
    ["When does the World Bank JJ/WBGSP open in 2027?", "The first 2027 window runs from 18 January to 26 February 2027 and the second from 29 March to 21 May 2027. Nepal is on the eligible list."],
    ["What is the age limit for India's Silver Jubilee Scholarship for Nepali students?", "Applicants must be between 18 and 30 when the online portal opens, according to the Embassy of India in Kathmandu."],
  ],
  sources: [
    ["World Bank: JJ/WBGSP", JJ],
    ["World Bank: countries eligible for JJ/WBGSP in 2027", JJ_COUNTRIES],
    ["DFAT: Australia Awards in Nepal", AA_NP],
    ["Australia Awards South Asia and Mongolia: scholarships", AA_SAM],
    ["DFAT: Australia Awards Nepal information for intake", AA_NP_PDF],
    ["USEF Nepal: program timeline", USEF_TIMELINE],
    ["USEF Nepal: program information", USEF_INFO],
    ["Embassy of India Kathmandu: education and scholarships", INDIA_NP],
    ["Embassy of India Kathmandu: Silver Jubilee Scholarship", SJSS],
    ["Embassy of Japan in Nepal: research students", MEXT_NP],
    ["Embassy of Korea in Nepal: GKS graduate notice", GKS_NP],
    ["Ministry of Education, Science and Technology: Chinese Government Scholarship notice", CGS_NP],
    ["Manaaki New Zealand: eligible countries", MANAAKI_COUNTRIES],
    ["Chevening in Nepal", CHEVENING_NP],
    ["DAAD: EPOS country list", EPOS_LIST],
    ["DAAD: EPOS scholarship terms", EPOS_TERMS],
    ["Commonwealth Master's Scholarships", CSC_UK],
  ],
  related: ["scholarships/joint-japan-world-bank", "australia-awards-scholarships", "scholarships/fulbright-foreign-student", "mext-scholarship-2027", "scholarships-for-indian-students"],
};

// ---------------------------------------------------------------- Morocco

const CHEVENING_MA = "https://www.chevening.org/scholarship/morocco";
const MACECE_FLTA = "https://macece.ma/fulbright-flta-program/";
const MACECE_STUDY = "https://macece.ma/program/fulbright-study-grant/";
const CF_MA_PROC = "https://www.maroc.campusfrance.org/la-procedure-de-candidature-sur-etudes-en-france-de-campus-france";
const CF_MA_LEAFLET = "https://www.maroc.campusfrance.org/system/files/medias/documents/2026-11/CAMPUS%20-%20DEPLIANT%20-%20ETUDIER%20EN%20FRANCE%20MAJ%20NOVEMBRE%202026.pdf";
const CF_MA_CHOICE = "https://www.maroc.campusfrance.org/vous-avez-un-dossier-de-candidature-sur-etudes-en-france-depuis-102026";
const MEXT_MA = "https://www.ma.emb-japan.go.jp/itpr_fr/11_000001_00676.html";
const SH_MA = "https://stipendiumhungaricum.hu/partners/?partner=morocco";

export const morocco: Guide = {
  slug: "scholarships-for-moroccan-students",
  title: "Scholarships for Moroccan students to study abroad: France, Chevening, Fulbright, Hungary and more",
  seoTitle: "Scholarships for Moroccan students to study abroad",
  description:
    "The scholarships and routes open to Moroccan students: Campus France Maroc (deadline 15 December 2026), Eiffel (6 January 2027), Stipendium Hungaricum, Türkiye Bursları, Erasmus Mundus, Chevening, Fulbright and MEXT.",
  category: "Funding",
  updated: U,
  keywords: ["scholarships for Moroccan students", "bourse étudiant marocain étranger", "Campus France Maroc 2027", "Stipendium Hungaricum Morocco", "Fulbright Morocco MACECE", "Chevening Morocco", "MEXT Maroc"],
  answer:
    "For Moroccan students the most urgent dates are Campus France Maroc's Études en France deadline, 15 December 2026 at 23:59 Moroccan time, and the Eiffel scholarship, which French institutions submit by 6 January 2027. Morocco is a partner country of Hungary's Stipendium Hungaricum, Türkiye Bursları takes applications from 10 January to 20 February each year, and Erasmus Mundus programmes are open now. Chevening's 2027-28 round has closed.",
  body: `
## France: Campus France Maroc

Morocco is on the list of countries that apply to French higher education through **Études en France**. Campus France Maroc's dates for 2027 entry:

| Step | Date |
|---|---|
| Applications open | 1 October 2026 |
| Deadline for all connected programmes | 15 December 2026, 23:59 Moroccan time |
| Final choice for licence, architecture and connected master's | By 31 May 2027 |

The Campus France fee is **1,900 MAD** paid online, or 1,900 MAD plus 95 MAD bank charges in cash at Crédit du Maroc. You get one Campus France interview per year, between October 2026 and September 2027. See our step-by-step [guide to applying to a French university](/guides/how-to-apply-to-a-french-university).

## Eiffel Excellence (France)

Eiffel funds master's and PhD students, but you can't apply alone: your French institution submits you. Campus France takes applications until **6 January 2027**, with results from 12 April 2027. Universities set earlier internal deadlines (the Sorbonne's was 23 November 2026), so ask your programme now. Master's applicants can be up to 29 and PhD applicants up to 35. See the [Eiffel profile](/scholarships/eiffel-excellence).

## Hungary and Türkiye

- **Stipendium Hungaricum:** Morocco is a sending partner, through the Ministry of Higher Education's Direction de la Coopération et du Partenariat, for bachelor's, master's and doctoral study. The 2027/2028 call was announced as opening soon on 26 November 2026. The previous deadline was 15 January 2026, so be ready early. See [Hungary and Türkiye on scholarship](/guides/study-in-hungary-and-turkiye-on-scholarship).
- **Türkiye Bursları:** applications run from 10 January to 20 February every year, with results in early August. The scholarship pays tuition, housing, insurance, a Turkish language year and a monthly stipend of 9,500 TL for a master's or 13,000 TL for a PhD.

## UK and US

- **Chevening:** the 2027-28 round for Morocco opened in August and closed in October 2026. Shortlisting comes in mid-February 2027 and results from mid-June. See [Chevening 2027-2028](/guides/chevening-scholarship-2027-2028).
- **Fulbright (MACECE):** the Fulbright study grant for a US master's last closed on 15 June 2025, and the language teaching assistant round for 2027-28 closed on 31 July 2026. Watch MACECE for the next master's round.

## Japan

The Embassy of Japan in Morocco's 2027 MEXT research and undergraduate rounds closed on 22 May 2026, and applications were on paper to the embassy's cultural service in Rabat. The Teacher Training scholarship is open now, from 11 December 2026 to 11 January 2027. See [MEXT 2027](/guides/mext-scholarship-2027).

## Open to every nationality

- **Erasmus Mundus:** apply to each joint master's directly, mostly between October and January. See [Erasmus Mundus 2027](/guides/erasmus-mundus-2027).
- **Chinese Government Scholarship:** most 2027/28 calls close in February 2027. Check the Chinese embassy in Rabat and the ministry's maBourse portal, which posts Morocco's bilateral calls. See the [2027 guide](/guides/chinese-government-scholarship-2027).
`,
  faq: [
    ["When is the Campus France Morocco deadline for 2027?", "15 December 2026 at 23:59 Moroccan time, for every programme connected to Études en France."],
    ["How much is the Campus France fee in Morocco?", "1,900 MAD paid online, or 1,900 MAD plus 95 MAD bank charges paid in cash at Crédit du Maroc."],
    ["Is Morocco eligible for Stipendium Hungaricum?", "Yes. Morocco is a sending partner through the Ministry of Higher Education's Direction de la Coopération et du Partenariat, for bachelor's, master's and doctoral study."],
  ],
  sources: [
    ["Campus France Maroc: the Études en France procedure", CF_MA_PROC],
    ["Campus France Maroc: leaflet for 2026/2027", CF_MA_LEAFLET],
    ["Campus France Maroc: final choice dates", CF_MA_CHOICE],
    ["Campus France: Eiffel Excellence scholarship", EIFFEL],
    ["Stipendium Hungaricum: Morocco partner", SH_MA],
    ["Stipendium Hungaricum: 2027/2028 applications opening soon", SH_NEWS],
    ["Türkiye Scholarships: calendar", TURKIYE_CAL],
    ["Türkiye Scholarships: full-time scholarship programme", TURKIYE_FULL],
    ["Chevening in Morocco", CHEVENING_MA],
    ["Chevening: application timeline", CHEVENING_TIMELINE],
    ["MACECE: Fulbright study grant", MACECE_STUDY],
    ["MACECE: Fulbright FLTA program", MACECE_FLTA],
    ["Embassy of Japan in Morocco: culture and education", MEXT_MA],
    ["European Commission: Erasmus Mundus Joint Masters", ERASMUS],
  ],
  related: ["how-to-apply-to-a-french-university", "scholarships/eiffel-excellence", "study-in-hungary-and-turkiye-on-scholarship", "scholarships/stipendium-hungaricum", "study-in-france"],
};

// ---------------------------------------------------------------- Jordan and the Arab world

const CHEVENING_JO = "https://www.chevening.org/scholarship/jordan/";
const CHEVENING_SY = "https://www.chevening.org/scholarship/syria/";
const CHEVENING_LB = "https://www.chevening.org/scholarship/lebanon/";
const SAID = "https://www.chevening.org/partners/said-foundation/";
const BSEISU = "https://www.chevening.org/partners/the-bseisu-foundation/";
const FULBRIGHT_JO = "https://www.fulbright.org.jo/jordanian-programs/jordanian-student-scholarship";
const FULBRIGHT_EG = "https://fulbright-egypt.org/program/student/";
const HELMUT_SCHMIDT = "https://www2.daad.de/deutschland/stipendium/datenbank/en/21148-scholarship-database/?detail=50026397";
const KAUST_DATES = "https://admissions.kaust.edu.sa/how-to-apply/admission-timelines";
const KAUST_FUND = "https://admissions.kaust.edu.sa/fees-funding";
const MBZUAI_DATES = "https://mbzuai.ac.ae/admissions/graduate-masters-admissions";
const MBZUAI_FUND = "https://mbzuai.ac.ae/admissions/fees-funding-and-scholarships";
const HBKU_DATES = "https://www.hbku.edu.qa/en/graduate-admissions";
const HBKU_FUND = "https://www.hbku.edu.qa/en/scholarship";
const SBS = "https://www.sbs.ox.ac.uk/oxford-experience/scholarships-and-funding/said-business-school-foundation-scholarships";
const MEXT_JO = "https://www.jordan.emb-japan.go.jp/itpr_ja/11_000001_01614.html";

export const arabWorld: Guide = {
  slug: "scholarships-for-jordanian-and-arab-students",
  title: "Scholarships for students from Jordan, Egypt, Iraq, Palestine, Lebanon, Syria, Yemen and Kuwait",
  seoTitle: "Scholarships for Jordanian and Arab students (2027)",
  description:
    "Fully funded routes for students from Jordan and the Arab world: Chevening and its Saïd Foundation awards, Fulbright, KAUST (3 January 2027), MBZUAI (15 December 2026), HBKU, Türkiye Bursları, Stipendium Hungaricum and the 2026 US visa rules.",
  category: "Funding",
  updated: U,
  keywords: ["scholarships for Jordanian students", "scholarships for Arab students", "scholarships for Egyptian students", "scholarships for Palestinian students", "scholarships for Syrian students", "Saïd Foundation Chevening", "fully funded masters for Arab students"],
  answer:
    "Students from Jordan, Egypt, Iraq, Palestine, Lebanon, Syria and Yemen can apply for Chevening, and the Saïd Foundation adds 12 fully funded Chevening places for Syria, Jordan, Lebanon and Palestine. The nearest fully funded deadlines in the region are MBZUAI on 15 December 2026, KAUST on 3 January 2027 and HBKU on 1 February 2027. None of these countries is in the Commonwealth, and since 1 January 2026 the US has suspended visas for Syrian and Yemeni nationals and for holders of Palestinian Authority travel documents.",
  body: `
## Chevening and its partner awards

Chevening has country pages for Jordan, Egypt, Iraq, Yemen, the Occupied Palestinian Territories, Syria and Lebanon. The 2027-28 round opened in August and closed in October 2026; shortlisting follows in mid-February 2027 and results from mid-June. You need at least two years of work (2,800 hours) and must return home for at least two years. See [Chevening 2027-2028](/guides/chevening-scholarship-2027-2028).

Extra places come through partners:

- **Saïd Foundation:** 12 fully funded Chevening Scholarships for applicants from Syria, Jordan, Lebanon and Palestine.
- **Bseisu Foundation:** 5 scholarships for Syria, Lebanon, Palestine and Jordan, for STEM master's at 9 partner universities.
- **Rebecca Dykes Chevening Scholarship:** for women from Lebanon and Palestinians living in Lebanon.

There are no UK visa centres in Syria, so Syrian scholars travel to another country to apply for their visa.

## Funded graduate study in the Gulf

| University | Deadline | What it pays |
|---|---|---|
| MBZUAI (UAE) | 15 December 2026, 5 p.m. GST, for most programmes | Tuition, AED 15,500 a month for an MSc, insurance, a yearly flight home |
| KAUST (Saudi Arabia) | 3 January 2027 (Fall 2027, round 2) | Full tuition, US$20,000 a year for an MS, housing, medical cover |
| HBKU (Qatar) | 1 February 2027 for international applicants | Up to 75% tuition for STEM master's, QAR 7,000 a month; not guaranteed |

Every admitted KAUST student receives the KAUST Fellowship, and there's no application fee. More in [fully funded master's in the Middle East](/guides/fully-funded-masters-in-the-middle-east).

## Fulbright

- **Jordan:** the Jordanian Fulbright Foreign Student Program pays for up to two years of a US master's. Its last deadline was 30 June 2026.
- **Egypt:** applications for the 2028-2029 academic year open in February 2027. Fulbright Egypt asks for IELTS 6.5 or TOEFL iBT 80.

## US visa rules from 1 January 2026

A presidential proclamation suspended entry for Syrian and Yemeni nationals and for travellers on Palestinian Authority travel documents from 1 January 2026, including student visas. Jordan, Egypt, Iraq, Lebanon and Kuwait aren't named. Visas issued before that date weren't revoked.

## Türkiye, Hungary, Germany and Japan

- **Türkiye Bursları:** applications run from 10 January to 20 February each year. It pays tuition, housing, insurance, a Turkish course and 9,500 TL a month for a master's or 13,000 TL for a PhD.
- **Stipendium Hungaricum:** Jordan, Egypt, Iraq (and the Kurdistan Region separately), Yemen, Palestine, Lebanon, Syria and Kuwait are all sending partners. The 2027/2028 call was announced as opening soon on 26 November 2026; last year's deadline was 15 January. See [Hungary and Türkiye on scholarship](/guides/study-in-hungary-and-turkiye-on-scholarship).
- **DAAD Helmut-Schmidt Programme:** master's in public policy and good governance in Germany, open to Jordan, Egypt, Iraq, Yemen, the Palestinian Territories, Lebanon and Syria. Check DAAD's current call for the deadline.
- **MEXT:** the Embassy of Japan in Jordan's 2027 research and undergraduate deadline was 21 May 2026, for Jordanian nationals. See [MEXT 2027](/guides/mext-scholarship-2027).

## Oxford MBA

Oxford's Saïd Business School Foundation Scholarships consider every MBA applicant, and the school says preference may go to African, Middle Eastern and Latin American candidates. Awards are partial, typically up to £25,000, with no separate application.

## Open to every nationality

- [Erasmus Mundus](/guides/erasmus-mundus-2027): apply directly to each joint master's, mostly between October and January.
- [Gates Cambridge](/scholarships/gates-cambridge) and [Clarendon](/scholarships/clarendon).

## Not open

None of these countries is in the Commonwealth, so Commonwealth Master's Scholarships don't apply.
`,
  faq: [
    ["Is there a Chevening scholarship only for Palestinians, Jordanians, Syrians and Lebanese?", "Yes. The Saïd Foundation funds 12 fully funded Chevening Scholarships for applicants from Syria, Jordan, Lebanon and Palestine, and the Bseisu Foundation funds 5 STEM places for the same four."],
    ["Can Syrians and Yemenis get a US student visa in 2027?", "Not under the proclamation that took effect on 1 January 2026, which suspended entry for Syrian and Yemeni nationals, including student visas. Visas issued before that date weren't revoked."],
    ["When is the KAUST deadline for Fall 2027?", "Round 2 for Fall 2027 master's and PhD applicants closes on 3 January 2027, with decisions on 25 February 2027. KAUST calls its dates tentative."],
  ],
  sources: [
    ["Chevening in Jordan", CHEVENING_JO],
    ["Chevening in Syria", CHEVENING_SY],
    ["Chevening in Lebanon", CHEVENING_LB],
    ["Chevening: Saïd Foundation", SAID],
    ["Chevening: the Bseisu Foundation", BSEISU],
    ["Chevening: application timeline", CHEVENING_TIMELINE],
    ["Fulbright Jordan: Jordanian student scholarship", FULBRIGHT_JO],
    ["Fulbright Egypt: student program", FULBRIGHT_EG],
    ["The White House: proclamation restricting entry, December 2025", US_PROCLAMATION],
    ["MBZUAI: graduate master's admissions", MBZUAI_DATES],
    ["MBZUAI: fees, funding and scholarships", MBZUAI_FUND],
    ["KAUST: admission timelines", KAUST_DATES],
    ["KAUST: fees and funding", KAUST_FUND],
    ["HBKU: graduate admissions", HBKU_DATES],
    ["HBKU: scholarship guidelines", HBKU_FUND],
    ["Türkiye Scholarships: calendar", TURKIYE_CAL],
    ["Stipendium Hungaricum: partners", SH_PARTNERS],
    ["DAAD: Helmut-Schmidt-Programme", HELMUT_SCHMIDT],
    ["Embassy of Japan in Jordan: MEXT 2027", MEXT_JO],
    ["Oxford Saïd: Foundation Scholarships", SBS],
    ["Commonwealth Master's Scholarships", CSC_UK],
  ],
  related: ["fully-funded-masters-in-the-middle-east", "scholarships/chevening", "study-in-hungary-and-turkiye-on-scholarship", "scholarships/turkiye-burslari", "fully-funded-scholarships-2027"],
};

// ---------------------------------------------------------------- Mozambique and Portuguese-speaking Africa

const CHEVENING_MZ = "https://www.chevening.org/scholarship/mozambique/";
const CHEVENING_AO = "https://www.chevening.org/scholarship/angola/";
const MEXT_MZ = "https://www.mz.emb-japan.go.jp/itpr_ja/11_000001_00251.html";
const PEC_PG = "https://www.gov.br/cnpq/pt-br/chamadas/todas-as-chamadas/chamadas-2026/chamada-no-16-2026/copy_of_ChamadaPblica_CNPq_CAPES_MRE_16_2026_2717524.pdf";
const CAMOES = "https://www.instituto-camoes.pt/activity/o-que-fazemos/bolsas-estudo";
const MCF_FAQ = "https://mastercardfdn.org/en/frequently-asked-questions/";

export const mozambique: Guide = {
  slug: "scholarships-for-mozambican-and-lusophone-african-students",
  title: "Scholarships for students from Mozambique, Angola, Cape Verde, Guinea-Bissau and São Tomé",
  seoTitle: "Scholarships for Mozambican and Angolan students",
  description:
    "The scholarships open to students from Mozambique and Portuguese-speaking Africa: Commonwealth (Mozambique only), Chevening, Brazil's PEC-PG, Stipendium Hungaricum, DAAD, MEXT, Türkiye Bursları and Erasmus Mundus, plus the US visa rule for Angolans.",
  category: "Funding",
  updated: U,
  keywords: ["scholarships for Mozambican students", "bolsas de estudo para moçambicanos", "scholarships for Angolan students", "bolsas para angolanos", "PEC-PG 2027", "Commonwealth scholarship Mozambique", "Cape Verde scholarships"],
  answer:
    "Mozambique is the only Portuguese-speaking African country eligible for Commonwealth Master's Scholarships, whose 2027/28 round closed on 20 October 2026. All five countries (Mozambique, Angola, Cape Verde, Guinea-Bissau and São Tomé and Príncipe) have Chevening pages and are partners of Hungary's Stipendium Hungaricum and eligible for DAAD's Helmut-Schmidt Programme. Since 1 January 2026, new US student visas are suspended for Angolan nationals.",
  body: `
## Which scholarship fits which country

| Scholarship | Mozambique | Angola | Cape Verde | Guinea-Bissau | São Tomé |
|---|---|---|---|---|---|
| Commonwealth Master's | Yes | No | No | No | No |
| Chevening | Yes | Yes | Yes | Yes | Yes |
| Stipendium Hungaricum | Yes | Yes | Yes | Yes | Yes |
| DAAD Helmut-Schmidt | Yes | Yes | Yes | Yes | Yes |
| Erasmus Mundus, Türkiye Bursları | Yes | Yes | Yes | Yes | Yes |

## Commonwealth (Mozambique)

Mozambicans can apply for Commonwealth Master's Scholarships through a nominating agency, not directly. The scholarship pays tuition, airfare and £1,712 a month (£2,000 in London). The 2027/28 round closed on 20 October 2026. See [Commonwealth Scholarships 2027](/guides/commonwealth-scholarships-2027).

## Chevening

All five countries have Chevening pages, and the 2027-28 round has closed. The next round follows the same pattern: open in August, close in October. See [Chevening 2027-2028](/guides/chevening-scholarship-2027-2028).

## Studying in Portuguese: Brazil and Portugal

- **Brazil, PEC-PG:** Brazil's graduate programme for students from partner countries. The 2026 call (CNPq, CAPES and the Foreign Ministry) offers up to 100 master's places of 24 months and 100 doctoral places of 48 months, with student selection and start dates between March 2027 and March 2028. Each host university publishes its own timetable, so check with the Brazilian embassy whether your country takes part.
- **Brazil, PEC-G:** the undergraduate equivalent. Ask the Brazilian embassy for the 2027 call.
- **Portugal, Camões:** Camões, I.P. offers cooperation scholarships for study in Portugal and the ProCultura scholarships for nationals of Angola, Cabo Verde, Guinea-Bissau, Mozambique, São Tomé and Príncipe and Timor-Leste. We didn't find a current call, so check Camões and the Portuguese embassy.

## Hungary, Türkiye and Germany

- **Stipendium Hungaricum:** all five countries are sending partners. The 2027/2028 call was announced as opening soon on 26 November 2026; last year's deadline was 15 January. See [Hungary and Türkiye on scholarship](/guides/study-in-hungary-and-turkiye-on-scholarship).
- **Türkiye Bursları:** applications run from 10 January to 20 February every year.
- **DAAD Helmut-Schmidt Programme:** master's in public policy and good governance in Germany, open to all five countries.

## Japan

The Embassy of Japan in Mozambique's 2027 MEXT research and undergraduate rounds closed on 29 May 2026, on paper at the embassy in Maputo; research applicants had to be born on or after 2 April 1992. The Japanese embassy in Angola also runs MEXT. See [MEXT 2027](/guides/mext-scholarship-2027).

## Mastercard Foundation

You apply to the Mastercard Foundation Scholars Program through one of its partner universities, not to the foundation, and each partner sets its own deadline. See [Mastercard Foundation 2027](/guides/mastercard-foundation-scholarship-2027).

## US visas for Angolans

A proclamation that took effect on 1 January 2026 partly suspended entry for Angolan nationals, including F, M and J student visas. Mozambique, Cape Verde, Guinea-Bissau and São Tomé aren't named.
`,
  faq: [
    ["Can Angolans apply for Commonwealth Scholarships?", "No. Of the Portuguese-speaking African countries, only Mozambique is on the Commonwealth Master's Scholarships list."],
    ["Can Angolan students get a US student visa in 2027?", "New F, M and J visas have been suspended for Angolan nationals since 1 January 2026 under a presidential proclamation. Visas issued before that date weren't revoked."],
    ["What is PEC-PG?", "Brazil's programme for graduate students from partner countries. The 2026 call offers up to 100 master's and 100 doctoral scholarships, with students selected by host universities between March 2027 and March 2028."],
  ],
  sources: [
    ["Commonwealth Master's Scholarships", CSC_UK],
    ["Chevening in Mozambique", CHEVENING_MZ],
    ["Chevening in Angola", CHEVENING_AO],
    ["Chevening: application timeline", CHEVENING_TIMELINE],
    ["CNPq: Chamada Pública 16/2026 (PEC-PG)", PEC_PG],
    ["Camões, I.P.: bolsas de estudo", CAMOES],
    ["Stipendium Hungaricum: partners", SH_PARTNERS],
    ["DAAD: Helmut-Schmidt-Programme", HELMUT_SCHMIDT],
    ["Türkiye Scholarships: calendar", TURKIYE_CAL],
    ["Embassy of Japan in Mozambique: MEXT 2027", MEXT_MZ],
    ["Mastercard Foundation: frequently asked questions", MCF_FAQ],
    ["The White House: proclamation restricting entry, December 2025", US_PROCLAMATION],
    ["European Commission: Erasmus Mundus Joint Masters", ERASMUS],
  ],
  related: ["commonwealth-scholarships-2027", "scholarships/commonwealth-masters", "scholarships/stipendium-hungaricum", "mastercard-foundation-scholarship-2027", "scholarships-for-nigerian-and-african-students"],
};

// ---------------------------------------------------------------- applying to a French university

const CF_EEF = "https://www.campusfrance.org/en/application-etudes-en-france-procedure";
const FV_CAMPAGNE = "https://france-visas.gouv.fr/campagne-etudiante";
const DAP = "https://www.enseignementsup-recherche.gouv.fr/fr/dossier-blanc-demande-d-admission-prealable-dap-pour-une-premiere-inscription-dans-une-universite-46452";
const MON_MASTER = "https://www.enseignementsup-recherche.gouv.fr/fr/mon-master-le-calendrier-de-la-procedure-pour-l-annee-universitaire-2026-2027-100230";
const SP_VISA_EN = "https://www.service-public.gouv.fr/particuliers/vosdroits/F2231?lang=en";
const SP_VISA_FR = "https://www.service-public.gouv.fr/particuliers/vosdroits/F2231?lang=fr";
const SP_FEES = "https://www.service-public.gouv.fr/particuliers/actualites/A18927";
const SP_WORK = "https://www.service-public.gouv.fr/particuliers/vosdroits/F2713?lang=en";
const CF_JP = "https://www.japon.campusfrance.org/fr/modification-du-montant-des-ressources-exigees-pour-les-demandes-de-visa-etudiant-a-compter-du-1er";
const CF_RW = "https://www.rwanda.campusfrance.org/etudiants-internationaux-en-france-informez-vous-sur-les-principales-evolutions-en-2026";

export const franceApply: Guide = {
  slug: "how-to-apply-to-a-french-university",
  title: "How to apply to a French university as an international student: Études en France, Mon Master and the visa, step by step",
  seoTitle: "How to apply to a French university: step by step",
  description:
    "The steps to apply to a French university from abroad: whether you use Études en France, the first-year deadline of 15 December 2026, Mon Master, the Campus France interview, the €891.80 a month you must show, the VLS-TS visa and Eiffel.",
  category: "Applying",
  updated: U,
  keywords: ["how to apply to a French university", "Études en France procedure", "Campus France application steps", "DAP 2027", "Mon Master international students", "VLS-TS validation", "France student visa proof of funds"],
  answer:
    "If you live in one of the countries on Campus France's list, which includes Nigeria, Ghana, Cameroon, Morocco, India and Indonesia, you apply through the Études en France platform, which also starts your visa. For the first year of a bachelor's, the file is due by 15 December 2026; master's applicants from these countries also use Études en France, while others use the national Mon Master platform. After admission you apply for a VLS-TS long-stay student visa, show at least €891.80 a month, and validate the visa online within 3 months of arriving.",
  body: `
## Step 1: find your route

- **Études en France:** Campus France lists the countries whose residents must use it. The list includes Algeria, Cameroon, Côte d'Ivoire, Egypt, Ghana, India, Indonesia, Kenya, Morocco, Nepal, Nigeria, Senegal, Tunisia and Vietnam, among others. The visa service's own list differs slightly, so check your country's Campus France site.
- **Parcoursup:** for EU, EEA, Swiss, Andorran and Monegasque nationals applying to a first year.
- **Doctoral applicants** don't use Études en France; you apply to the doctoral school directly.
- **Grandes écoles and business schools** often recruit through their own portals.

## Step 2: know the deadline

| What you apply for | Deadline |
|---|---|
| First year of a bachelor's (DAP) | File sent before 15 December 2026 |
| University answers | By 30 April 2027 |
| Your reply to offers | By 31 May 2027 |
| Master's through Mon Master | 2027 calendar not yet published; in 2026 the application phase ran from 17 February to 16 March |

Campus France offices can set earlier local deadlines. In Morocco every connected programme closes on 15 December 2026 at 23:59.

## Step 3: pay the fee and do the interview

Each country's Campus France office sets its own fee; in Morocco it's 1,900 MAD. Many offices then hold an interview about your plans and your file. In Morocco you get one interview per year.

## Step 4: the fees you'll pay

For 2026-27, public universities charge non-EU students **€2,902 a year for a licence** (bachelor's) and **€3,950 a year for a master's**, against €178 and €255 for EU students. Doctoral students don't pay the higher rate. Grandes écoles and business schools set their own, higher fees. Since 2026, international students no longer get the APL housing allowance.

## Step 5: the visa and the money to show

You apply for a **VLS-TS** long-stay student visa. The government's own page asks for resources of at least **€891.80 a month**. That figure changed in 2026: it was €615 for visas applied for until 31 July 2026.

Within 3 months of arriving, you validate the VLS-TS online and pay €100.

## Step 6: working while you study

You can work up to **964 hours a year**, 60% of a full-time year. Algerian students are limited to 50%.

## Eiffel scholarship

The Eiffel Excellence scholarship funds master's and PhD students, but only your French institution can put you forward. Campus France takes applications until 6 January 2027, and results come from 12 April 2027. Universities close their internal rounds weeks earlier, so ask your programme now. See the [Eiffel profile](/scholarships/eiffel-excellence) and [studying in France](/guides/study-in-france).
`,
  faq: [
    ["What is the DAP deadline for 2027?", "For a first year of a bachelor's at a French university starting in 2027, the file must be sent before 15 December 2026. Universities answer by 30 April 2027 and you reply by 31 May 2027."],
    ["How much money do you need to show for a French student visa?", "The French government asks for at least €891.80 a month. The figure was €615 for visa applications made until 31 July 2026."],
    ["How many hours can international students work in France?", "Up to 964 hours a year, which is 60% of a full-time working year. Algerian students are limited to 50%."],
    ["Do PhD applicants use Études en France?", "No. Campus France says doctoral applicants are exempt from the Études en France procedure."],
  ],
  sources: [
    ["Campus France: the Études en France procedure", CF_EEF],
    ["France-Visas: student campaign", FV_CAMPAGNE],
    ["Ministry of Higher Education: DAP for a first enrolment", DAP],
    ["Ministry of Higher Education: Mon Master calendar 2026-2027", MON_MASTER],
    ["Campus France Maroc: the Études en France procedure", CF_MA_PROC],
    ["Campus France Maroc: leaflet for 2026/2027", CF_MA_LEAFLET],
    ["Service-public: tuition fees 2026-2027", SP_FEES],
    ["Service-public: long-stay visa for students (English)", SP_VISA_EN],
    ["Service-public: long-stay visa for students (French)", SP_VISA_FR],
    ["Service-public: can a non-European student work in France?", SP_WORK],
    ["Campus France Japon: change to the resources required from 1 August 2026", CF_JP],
    ["Campus France Rwanda: what changes for international students in 2026", CF_RW],
    ["Campus France: Eiffel Excellence scholarship", EIFFEL],
  ],
  related: ["study-in-france", "scholarships/eiffel-excellence", "scholarships-for-moroccan-students", "student-visa-proof-of-funds"],
};

// ---------------------------------------------------------------- UCL

const UCL_FEES = "https://www.ucl.ac.uk/study/prospective-students/graduate/how-apply/application-fees";
const UCL_APPLY = "https://ucl.ac.uk/prospective-students/graduate/taught-degrees/applying-graduate-taught-study-ucl?year=application-fees";
const UCL_FAQ = "https://www.ucl.ac.uk/study/prospective-students/graduate/frequently-asked-questions";
const UCL_CS = "https://www.ucl.ac.uk/study/prospective-students/graduate/courses/computer-science-msc";
const UCL_ECON = "https://www.ucl.ac.uk/study/prospective-students/graduate/courses/economics-msc";
const UCL_FIN = "https://ucl.ac.uk/study/prospective-students/graduate/courses/finance-msc";
const UCL_ENTRY = "https://www.ucl.ac.uk/study/prospective-students/graduate/how-apply/entry-requirements";
const UCL_INDIA = "https://www.ucl.ac.uk/study/international/region/south-asia/india";
const UCL_PAK = "https://www.ucl.ac.uk/study/international/region/south-asia/pakistan";
const UCL_ENG = "https://www.ucl.ac.uk/study/prospective-students/graduate/how-apply/english-language-requirements";
const UCL_PS = "https://www.ucl.ac.uk/study/prospective-students/graduate/how-apply/writing-your-personal-statement";
const UCL_DEPOSIT = "https://www.ucl.ac.uk/prospective-students/graduate/fee-deposits-frequently-asked-questions";
const UCL_CAS = "https://www.ucl.ac.uk/study/prospective-students/graduate/your-offer/next-steps/step-10-international-student-visa-applicants";
const UCL_GMS = "https://www.ucl.ac.uk/scholarships/ucl-global-masters-scholarship";

export const ucl: Guide = {
  slug: "how-to-apply-to-ucl-for-a-masters",
  title: "How to apply to UCL for a master's (2027 entry): fee, deadlines, grades, English and the Global Master's Scholarship",
  seoTitle: "How to apply to UCL for a master's (2027 entry)",
  description:
    "Applying to a UCL taught master's for September 2027: the £90 fee, the two-course limit, rolling deadlines and earlier visa deadlines, grade equivalents, English levels, the 10% deposit and the £15,000 Global Master's Scholarship (6 May 2027).",
  category: "Applying",
  updated: U,
  keywords: ["how to apply to UCL masters", "UCL application fee", "UCL masters deadline 2027", "UCL entry requirements India Pakistan", "UCL English language level 2", "UCL Global Masters Scholarship", "UCL deposit"],
  answer:
    "You apply to a UCL taught master's online, for a £90 fee on most courses, and you can apply to at most two taught courses in a cycle. The 2027-28 cycle opened on 19 October 2026; each course sets its own deadline, usually with an earlier one for visa applicants, and UCL reviews on a rolling basis, so courses can close early. Overseas students who accept an offer pay a deposit of 10% of the first year's fee, and the UCL Global Master's Scholarship gives £15,000 to lower-income overseas students, with a deadline of 6 May 2027.",
  body: `
## The basics

- **Fee:** £90 for most courses, £160 for a few such as the Finance MSc and Management MSc, and none for some. It isn't refunded.
- **Limit:** "a maximum of two taught graduate courses in any academic cycle".
- **Cycle:** applications for September 2027 opened on 19 October 2026.

## Deadlines

There are no UCL-wide rounds. Each course sets its own deadline at 5pm UK time, most have an earlier one for applicants who need a visa, and courses "may close before the advertised deadline". UCL recommends applying as soon as you can.

| Course (2027 entry) | Visa applicants | Others |
|---|---|---|
| Computer Science MSc | 22 March 2027 | 27 August 2027 |
| Finance MSc | 25 June 2027 | 27 August 2027 |
| Economics MSc | 21 May 2027 | 21 May 2027 |

## Grades

UCL asks for at least a second-class bachelor's degree for a master's, and many courses ask for an upper second (2:1), including the Economics and Computer Science MSc. Its country pages give the 2:1 equivalents for 2027/28:

- **India:** 7.5/10 or 60% from IITs, NIRF top-100 and other Category 1 institutions; 8.0/10 or 65% from others.
- **Pakistan:** a four-year bachelor's with 70% or a CGPA of 3.3/4.0, for degrees awarded from 2016.

To compare your own grades, see [converting your GPA](/guides/convert-gpa-to-us-4-scale).

## English

UCL has five English levels. Level 2, which the Economics, Computer Science and Finance MSc ask for, is IELTS Academic 7.0 overall with 6.5 in each part.

| Level | IELTS overall | Each part |
|---|---|---|
| 1 | 6.5 | 6.0 |
| 2 | 7.0 | 6.5 |
| 4 | 7.5 | 7.0 |
| 5 | 8.0 | 8.0 |

For September 2027, the test must be taken on or after 1 September 2025. IELTS One Skill Retake and TOEFL MyBestScore aren't accepted.

## References and personal statement

- **References:** most courses ask for two, at least one academic, from referees with institutional or professional email addresses. Applications can be withdrawn if references are still missing at 5pm on the 10th working day after the deadline. See [letters of recommendation](/guides/letters-of-recommendation).
- **Personal statement:** up to 3,000 characters typed into the form, or two sides of A4 uploaded. You can't change it after you submit. See our [statement of purpose guide](/guides/statement-of-purpose-guide).

## After an offer

- **Deposit:** 10% of the first year's fee for overseas students, paid through Flywire by 1 April or six weeks after the offer, whichever is later. It's generally not refunded, with exceptions such as a visa refusal.
- **CAS:** UCL issues it once your offer is unconditional, you've accepted, done the student visa task and paid the deposit. See [the UK student visa after admission](/guides/uk-student-visa-after-admission).

## What it costs

| Course (2027-28) | Overseas fee | UK fee |
|---|---|---|
| Economics MSc | £40,800 | £28,900 |
| Computer Science MSc | £44,400 | £21,500 |
| Finance MSc | £48,250 | £48,250 |

## UCL Global Master's Scholarship

£15,000 for one year, up to 85 awards, for overseas-fee students from lower-income backgrounds on a full-time master's. The deadline is 5pm BST on 6 May 2027, and you need an offer by 17 May 2027. UCL will publish how to apply in January 2027. The same page notes that since 26 March 2026, citizens of Cameroon, Sudan, Myanmar and Afghanistan haven't been able to get a UK study visa.
`,
  faq: [
    ["How much is the UCL application fee?", "£90 for most taught master's courses, £160 for a few such as the Finance MSc and Management MSc, and nothing for some. It isn't refunded."],
    ["How many master's courses can I apply to at UCL?", "At most two taught graduate courses in one academic cycle."],
    ["What IELTS score does UCL need?", "It depends on the course's level. Level 2, common for economics, computer science and finance, is IELTS 7.0 overall with 6.5 in each part; level 1 is 6.5 with 6.0 in each part."],
    ["When is the UCL Global Master's Scholarship deadline for 2027?", "5pm BST on 6 May 2027. It's worth £15,000 and you need an offer by 17 May 2027."],
  ],
  sources: [
    ["UCL: application fees", UCL_FEES],
    ["UCL: applying for graduate taught study", UCL_APPLY],
    ["UCL: graduate FAQs", UCL_FAQ],
    ["UCL: Computer Science MSc", UCL_CS],
    ["UCL: Economics MSc", UCL_ECON],
    ["UCL: Finance MSc", UCL_FIN],
    ["UCL: entry requirements", UCL_ENTRY],
    ["UCL: India", UCL_INDIA],
    ["UCL: Pakistan", UCL_PAK],
    ["UCL: English language requirements", UCL_ENG],
    ["UCL: writing your personal statement", UCL_PS],
    ["UCL: fee deposits", UCL_DEPOSIT],
    ["UCL: international student visa applicants", UCL_CAS],
    ["UCL: Global Master's Scholarship", UCL_GMS],
  ],
  related: ["universities/ucl", "apply-for-masters-in-the-uk", "uk-student-visa-after-admission", "conditional-vs-unconditional-offer"],
};

// ---------------------------------------------------------------- University of Toronto

const SGS_REQ = "https://www.sgs.utoronto.ca/future-students/admission-application-requirements/";
const SGS_EQUIV = "https://www.sgs.utoronto.ca/future-students/admission-application-requirements/international-credentials-equivalencies/";
const SGS_ENG = "https://www.sgs.utoronto.ca/future-students/admission-application-requirements/english-language-proficiency-testing/";
const SGS_CAL = "https://sgs.calendar.utoronto.ca/general-regulations";
const UT_ENG_APPLY = "https://gradstudies.engineering.utoronto.ca/prospective-students/how-to-apply/";
const UT_ENG_MONEY = "https://gradstudies.engineering.utoronto.ca/prospective-students/money-matters/";
const UT_CS = "https://web.cs.toronto.edu/graduate/prospective";
const UT_MSCAC = "https://mscac.utoronto.ca/apply/";
const UT_PHD_FUND = "https://www.utm.utoronto.ca/main-news/u-t-increase-base-funding-phd-students-40000-year";
const UT_ECE = "https://www.ece.utoronto.ca/graduates/";
const IRCC_GRAD = "https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada/graduate-student/how-to-apply.html";
const IRCC_CAP_2027 = "https://www.canada.ca/en/immigration-refugees-citizenship/news/notices/2027-provincial-territorial-allocations-international-student-cap.html";

export const toronto: Guide = {
  slug: "how-to-apply-to-university-of-toronto-graduate-school",
  title: "How to apply to the University of Toronto for a master's or PhD (Fall 2027)",
  seoTitle: "How to apply to U of T grad school (Fall 2027)",
  description:
    "Applying to graduate study at the University of Toronto for Fall 2027: the CA$135 fee, deadlines by programme (ECE MASc 7 January 2027), the mid-B minimum with Nigerian, Indian and Pakistani equivalents, IELTS 7.0, funding and the study permit.",
  category: "Applying",
  updated: U,
  keywords: ["how to apply to University of Toronto masters", "University of Toronto graduate application fee", "University of Toronto deadline Fall 2027", "University of Toronto IELTS requirement graduate", "University of Toronto PhD funding", "UofT mid-B equivalent Nigeria"],
  answer:
    "You apply to University of Toronto graduate programmes through the School of Graduate Studies online application, paying CA$135 for each programme. Deadlines are set by each programme: Computer Science closed on 1 December 2026, the ECE MASc and PhD close on 7 January 2027 and Engineering MEng programmes on 15 April 2027 for international applicants. You need at least a mid-B average in your final year or senior courses, and IELTS 7.0 with 6.5 in each part if your degree wasn't taught in English.",
  body: `
## Fee and application

- **Fee:** CA$135 per programme, not refunded. Some programmes add a fee of their own.
- **Where:** the School of Graduate Studies online application. Each programme is a separate application.
- **References:** at least two, and your referees are emailed through the system.

## Deadlines for Fall 2027

| Programme | Deadline |
|---|---|
| Computer Science MSc and PhD | Closed 1 December 2026 |
| MScAC (applied computing) | Closed 1 December 2026 |
| ECE MASc and PhD | 7 January 2027 |
| Chemical Engineering MASc and PhD | 1 February 2027 |
| Civil Engineering MASc and PhD | 2 February 2027 |
| Biomedical Engineering MASc and PhD | 28 February 2027 |
| ECE MEng extended co-op | 8 February 2027 |
| Engineering MEng, international applicants | 15 April 2027 |

## Grades

The minimum for a master's is "an average grade equivalent to at least mid-B", usually judged on your final year or senior courses; programmes can ask for more. A doctorate needs a B+ in a master's, or an A- for direct entry from a bachelor's. U of T's equivalents of mid-B:

- **Nigeria:** an honours bachelor's with 3.00, or 55/100 (second class lower).
- **India:** a four-year bachelor's with 7/10 or first class, or 7.5/10 from an IIT.
- **Pakistan:** a four-year bachelor's with 2.80 or 67.5%.

## English

- **IELTS Academic:** 7.0 overall, at least 6.5 in each part.
- **TOEFL iBT:** 93 overall with 22 in writing and 22 in speaking.

Tests must be no more than 24 months old when you apply. IELTS One Skill Retake and TOEFL MyBest scores aren't accepted. A degree taught and examined entirely in English can exempt you; see [studying in Canada without IELTS](/guides/study-in-canada-without-ielts).

## Funding and fees

- **PhD:** from fall 2025, the base funding for the funded cohort of PhD students is CA$40,000 a year including tuition, for domestic and international students.
- **Engineering MASc:** at least CA$20,000 a year for two years after tuition and fees.
- **Engineering MEng:** self-funded. U of T Engineering lists 2026-27 international tuition and fees of CA$76,090 for an MEng, against CA$36,700 for an MASc and CA$9,570 for a PhD.

More in [research vs course master's in Canadian engineering](/guides/canada-engineering-masters-masc-vs-meng).

## Study permit

Since 1 January 2026, master's and doctoral students at public institutions don't need a provincial attestation letter, and IRCC has confirmed this continues in 2027. You still need your letter of acceptance and proof of funds. See [the Canadian study permit after admission](/guides/canada-study-permit-after-admission).
`,
  faq: [
    ["How much is the University of Toronto graduate application fee?", "CA$135 per programme, not refunded. Some programmes charge an extra fee of their own."],
    ["What is mid-B at the University of Toronto for Nigerian students?", "An honours bachelor's with a 3.00 average or 55/100, which is a second class lower division."],
    ["Is the University of Toronto Computer Science deadline for Fall 2027 still open?", "No. Graduate applications to Computer Science for Fall 2027 closed on 1 December 2026, and Fall 2028 opens in October 2027."],
    ["Do master's students need a provincial attestation letter for Canada in 2027?", "No. Master's and doctoral students at public institutions have been exempt since 1 January 2026, and IRCC says the exemption continues in 2027."],
  ],
  sources: [
    ["U of T SGS: admission and application requirements", SGS_REQ],
    ["U of T SGS: international credentials equivalencies", SGS_EQUIV],
    ["U of T SGS: English-language proficiency testing", SGS_ENG],
    ["U of T Graduate Calendar: general regulations", SGS_CAL],
    ["U of T Engineering: how to apply", UT_ENG_APPLY],
    ["U of T Engineering: money matters", UT_ENG_MONEY],
    ["U of T ECE: graduate studies", UT_ECE],
    ["U of T Computer Science: prospective graduate students", UT_CS],
    ["U of T MScAC: apply", UT_MSCAC],
    ["U of T: base funding for PhD students rises to $40,000", UT_PHD_FUND],
    ["IRCC: apply for a study permit as a graduate student", IRCC_GRAD],
    ["IRCC: 2027 allocations under the international student cap", IRCC_CAP_2027],
  ],
  related: ["universities/university-of-toronto", "apply-for-masters-in-canada", "canada-study-permit-after-admission", "canada-engineering-masters-masc-vs-meng"],
};

// ---------------------------------------------------------------- Canada engineering: MASc vs MEng

const WAT_ADMIT = "https://uwaterloo.ca/engineering/graduate-students/future-students/admission-requirements";
const WAT_MENG = "https://uwaterloo.ca/future-graduate-students/programs/by-faculty/engineering/electrical-and-computer-engineering-master-engineering-meng";
const WAT_MASC = "https://uwaterloo.ca/future-graduate-students/programs/by-faculty/engineering/electrical-and-computer-engineering-master-applied-science";
const WAT_FUND = "https://uwaterloo.ca/engineering/graduate-students/funding-scholarships-and-awards/minimum-funding-and-other-support";
const WAT_TUITION = "https://uwaterloo.ca/finance/masters-and-phd-program-tuition-fall-2026-international-0";
const WAT_GRE = "https://uwaterloo.ca/electrical-computer-engineering/thinking-applying";
const UT_MIE_MENG = "https://www.mie.utoronto.ca/programs/graduate/master-of-engineering";
const UBC_MASC = "https://www.grad.ubc.ca/prospective-students/graduate-degree-programs/master-of-applied-science-electrical-computer-engineering";
const UBC_MENG = "https://ece.ubc.ca/master-engineering/";
const PGWP = "https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada/work/after-graduation/about.html";
const PGWP_FIELD = "https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada/work/after-graduation/eligibility/field-of-study.html";

export const canadaEngineering: Guide = {
  slug: "canada-engineering-masters-masc-vs-meng",
  title: "MASc or MEng in Canada? Funded research master's vs course-based engineering master's for international students",
  seoTitle: "MASc vs MEng in Canada: funding, fees and deadlines",
  description:
    "The difference between a funded research MASc and a self-funded course MEng at Toronto, Waterloo and UBC: funding of CA$18,000 to CA$20,000 a year, MEng fees, whether you need a supervisor, Fall 2027 deadlines and the 3-year work permit.",
  category: "Countries",
  updated: U,
  keywords: ["MASc vs MEng Canada", "funded masters engineering Canada international students", "MASc funding University of Toronto", "Waterloo MASc funding", "MEng tuition Canada international", "PGWP masters 3 years"],
  answer:
    "In Canada an MASc (or thesis MSc) is a research master's: you work with a supervisor on a thesis, and universities fund you, with at least CA$20,000 a year after tuition for two years at U of T Engineering. An MEng is a course-based professional master's that you pay for yourself, with no supervisor. Neither usually needs the GRE, and a master's of at least 8 months can lead to a post-graduation work permit of up to 3 years, with no field-of-study rule.",
  body: `
## The difference

| | MASc (research) | MEng (course-based) |
|---|---|---|
| What you do | Courses plus a thesis with a supervisor | Courses, sometimes a project or co-op |
| Funding | Usually guaranteed or typical funding | Self-funded; few awards |
| Supervisor | Needed, before or after admission | Not needed |
| Length | About two years | 12 to 16 months is common |

## Funding for a research master's

- **University of Toronto Engineering:** every MASc student gets funding that covers tuition and adds at least CA$20,000 a year for two years.
- **University of Waterloo Engineering:** a minimum of CA$18,000 a year for six terms (two years). Tuition is paid out of that amount, and international students follow a separate page. A few international research master's students also get CA$2,500 a term for up to five terms.
- **UBC Electrical and Computer Engineering:** no guaranteed minimum, but half of MASc students receive CA$32,575 or more a year in their first two years, before tuition.

## What an MEng costs

- **University of Toronto Engineering, 2026-27:** international tuition and fees of CA$76,090 for an MEng, against CA$36,700 for an MASc.
- **University of Waterloo, fall 2026:** CA$17,400 a term for an international MEng student.

U of T's Mechanical and Industrial Engineering department says MEng students are generally not eligible for awards.

## Do you need a supervisor before you apply?

- **Waterloo:** no, but you need one to get an offer.
- **UBC ECE:** no; contacting faculty is encouraged.
- **U of T ECE:** applicants who apply on time don't need one. Late applicants need a professor's support.

For writing to professors, see [how to email a professor](/guides/how-to-email-a-professor).

## GRE

Waterloo ECE, UBC ECE and U of T ECE don't ask for the GRE. See [master's without the GRE](/guides/masters-in-usa-without-gre) for US schools.

## Fall 2027 deadlines

| Programme | Deadline |
|---|---|
| U of T ECE MASc | 7 January 2027 |
| UBC ECE MASc, international | 15 January 2027 |
| Waterloo Engineering MASc and MEng, fall intake | 1 February |
| U of T ECE MEng, international | 15 April 2027 |
| UBC ECE MEng | 12 December 2026, with documents until 6 January 2027 |

## After you graduate

- **Work permit:** a master's of at least 8 months can lead to a post-graduation work permit of up to 3 years, even if the programme was shorter than two years. Most applicants have needed language test results since 1 November 2024.
- **Field of study:** bachelor's, master's and doctoral graduates don't have to meet the field-of-study rule.
- **Study permit:** master's and doctoral students at public institutions don't need a provincial attestation letter in 2027.

See [post-study work visas by country](/guides/post-study-work-visas-by-country) and [applying to U of T](/guides/how-to-apply-to-university-of-toronto-graduate-school).
`,
  faq: [
    ["Is an MASc in Canada funded for international students?", "Usually. U of T Engineering funds every MASc student to cover tuition plus at least CA$20,000 a year for two years, and Waterloo Engineering sets a minimum of CA$18,000 a year, from which tuition is paid."],
    ["Is an MEng in Canada funded?", "Rarely. MEng programmes are course-based and self-funded; U of T's Mechanical and Industrial Engineering department says MEng students are generally not eligible for awards."],
    ["How long is the post-graduation work permit after a master's in Canada?", "Up to 3 years for a master's of at least 8 months, even if the programme was shorter than two years. Master's graduates don't need to meet the field-of-study rule."],
  ],
  sources: [
    ["U of T Engineering: money matters", UT_ENG_MONEY],
    ["U of T ECE: graduate studies", UT_ECE],
    ["U of T MIE: Master of Engineering", UT_MIE_MENG],
    ["Waterloo Engineering: admission requirements", WAT_ADMIT],
    ["Waterloo: ECE MEng", WAT_MENG],
    ["Waterloo: ECE MASc", WAT_MASC],
    ["Waterloo Engineering: minimum funding", WAT_FUND],
    ["Waterloo: international tuition, fall 2026", WAT_TUITION],
    ["Waterloo ECE: thinking of applying", WAT_GRE],
    ["UBC: MASc in Electrical and Computer Engineering", UBC_MASC],
    ["UBC ECE: Master of Engineering", UBC_MENG],
    ["IRCC: about the post-graduation work permit", PGWP],
    ["IRCC: field of study requirement", PGWP_FIELD],
    ["IRCC: 2027 allocations under the international student cap", IRCC_CAP_2027],
  ],
  related: ["apply-for-masters-in-canada", "scholarships-for-engineering-and-computer-science", "universities/university-of-waterloo", "universities/ubc", "how-to-apply-to-university-of-toronto-graduate-school"],
};

// ---------------------------------------------------------------- AI master's in Europe

const UVA_APPLY = "https://www.uva.nl/en/programmes/masters/artificial-intelligence/application-and-admission/international-prior-education/international-prior-education-foldout-menu.html";
const UVA_MERIT = "https://www.uva.nl/en/masters/masters-programmes/artificial-intelligence/amsterdam-merit-scholarship";
const KTH_ML = "https://www.kth.se/en/studies/master/machine-learning/";
const KTH_FEES = "https://www.kth.se/en/studies/master/machine-learning/fees-machine-learning-1.909974";
const KTH_SCHOL = "https://www.kth.se/en/studies/master/kth-scholarship-1.72827";
const AALTO_ML = "https://www.aalto.fi/en/study-options/machine-learning-data-science-and-artificial-intelligence-master-of-science-technology";
const AALTO_SCHOL = "https://www.aalto.fi/en/international-students/scholarships-study-right-started-on-or-after-1-august-2025";
const TUM_FEES = "https://www.tum.de/en/studies/fees/tuition";
const TUM_RCI = "https://www.tum.de/en/studies/degree-programs/detail/robotics-cognition-intelligence-master-of-science-msc";
const ED_AI = "https://study.ed.ac.uk/programmes/postgraduate-taught/107-artificial-intelligence";
const POLIMI = "https://www.polimi.it/en/prospective-students/how-to-apply/admission-to-laurea-magistrale/foreign-qualification/deadlines";
const UNIBO_AI = "https://corsi.unibo.it/2cycle/artificial-intelligence/index.html";
const KUL_AI = "https://www.kuleuven.be/opleidingen/programmes/master-artificial-intelligence/index.html";
const EMAI = "https://www.upf.edu/web/emai/scholarships-fees";
const NL_SCHOL = "https://studyinnl.org/finances/nl-scholarship";

export const aiEurope: Guide = {
  slug: "masters-in-artificial-intelligence-in-europe",
  title: "Master's in artificial intelligence in Europe for international students: programmes, fees, deadlines and scholarships",
  seoTitle: "Master's in AI in Europe: fees, deadlines, scholarships",
  description:
    "AI and machine learning master's in Europe that take international students: Amsterdam, KTH, Aalto, TUM, Edinburgh, Politecnico di Milano, Bologna and KU Leuven, with 2027 deadlines, non-EU fees and the scholarships that cover tuition.",
  category: "Countries",
  updated: U,
  keywords: ["masters in artificial intelligence Europe", "AI masters Europe international students", "machine learning masters Europe scholarship", "University of Amsterdam AI masters", "KTH machine learning masters fee", "Aalto machine learning masters", "Edinburgh MSc Artificial Intelligence"],
  answer:
    "Strong AI and machine learning master's in Europe for 2027 include the University of Amsterdam's MSc Artificial Intelligence (non-EU deadline 31 January), KTH's MSc Machine Learning (15 January 2027, SEK 385,000 for the programme), Aalto's machine learning master's (applications 7 December 2026 to 5 January 2027, €17,000 a year) and Edinburgh's MSc Artificial Intelligence (31 March 2027). KTH and Aalto offer scholarships that cover full tuition, and Amsterdam has a merit scholarship of €26,125.",
  body: `
## Programmes and deadlines for 2027

| Programme | Deadline (non-EU) | Fee for non-EU students |
|---|---|---|
| Aalto, MSc Machine Learning, Data Science and AI | 7 December 2026 to 5 January 2027 | €17,000 a year |
| KTH, MSc Machine Learning | 15 January 2027 | SEK 385,000 for the two years |
| University of Amsterdam, MSc Artificial Intelligence | 31 January (applications from 1 October) | See the programme page |
| Politecnico di Milano, Computer Science and Engineering | Second call 12 January to 25 February 2027 | See the programme page |
| Edinburgh, MSc Artificial Intelligence | 31 March 2027 | See the programme page |
| TUM, MSc Robotics, Cognition, Intelligence | 1 February to 31 May | €4,600 or €6,800 a semester from winter 2027/28 |

## Notes on each

- **Aalto (Finland):** a two-year, 120-credit master's. The **Aalto Excellence Scholarship** waives the full tuition fee for a small number of students, and you apply for it in the admission form. Aalto has no living-cost scholarships.
- **KTH (Sweden):** two years, taught in English, starting August 2027. Documents and the SEK 900 application fee are due by 1 February 2027. The **KTH Scholarship** covers tuition for both years, not living costs; KTH must be your first choice, and the scholarship window closes on 15 January 2027.
- **University of Amsterdam (Netherlands):** the **Amsterdam Merit Scholarship** for this programme is one award of €26,125, paid monthly, for non-EU students; it can't be used to pay tuition. Its deadline is 15 January. The NL Scholarship (€5,000) doesn't include the University of Amsterdam.
- **TUM (Germany):** from winter semester 2027/28, new non-EU master's students pay €4,600 or €6,800 a semester, depending on the programme, with waiver scholarships available.
- **Edinburgh (UK):** a one-year MSc starting 13 September 2027, with a £1,500 deposit and most decisions by 31 May.
- **Politecnico di Milano (Italy):** the first call closed on 1 December 2026. Results of the second call come by the end of May 2027.
- **Bologna (Italy):** the two-year Master in Artificial Intelligence is taught entirely in English with open access. Its fee depends on Italian income certification, so check the call.
- **KU Leuven (Belgium):** a one-year advanced Master of Artificial Intelligence (60 credits) with options in engineering and computer science, speech and language technology, and big data analytics.

## Erasmus Mundus in AI

The EMAI joint master's, coordinated by Universitat Pompeu Fabra, won't offer Erasmus Mundus scholarships to its 2027-2029 cohort. It offers four tuition waivers instead (two for non-EU students), and the fee is €9,000 a year. Other Erasmus Mundus programmes still carry full scholarships; see [Erasmus Mundus 2027](/guides/erasmus-mundus-2027).

## Funding beyond the university

- [DAAD](/guides/daad-scholarships-2027) for study in Germany
- [Fully funded master's scholarships](/guides/fully-funded-masters-scholarships-international-students)
- [Engineering and computer science scholarships](/guides/scholarships-for-engineering-and-computer-science)
`,
  faq: [
    ["Which AI master's in Europe have full tuition scholarships for international students?", "KTH's scholarship covers tuition for both years of the MSc Machine Learning, and Aalto's Excellence Scholarship waives the full tuition fee. Both are very competitive and don't pay living costs."],
    ["What is the University of Amsterdam AI master's deadline for non-EU students?", "31 January for September entry, with applications opening on 1 October. The Amsterdam Merit Scholarship deadline is 15 January."],
    ["How much does TUM charge non-EU master's students from 2027?", "From winter semester 2027/28, new non-EU master's students pay €4,600 or €6,800 a semester, depending on the programme."],
  ],
  sources: [
    ["Aalto: Machine Learning, Data Science and AI", AALTO_ML],
    ["Aalto: scholarships", AALTO_SCHOL],
    ["KTH: Machine Learning", KTH_ML],
    ["KTH: fees for Machine Learning", KTH_FEES],
    ["KTH Scholarship", KTH_SCHOL],
    ["University of Amsterdam: AI application and admission", UVA_APPLY],
    ["University of Amsterdam: Amsterdam Merit Scholarship, AI", UVA_MERIT],
    ["Study in NL: NL Scholarship", NL_SCHOL],
    ["TUM: tuition fees for non-EU students", TUM_FEES],
    ["TUM: Robotics, Cognition, Intelligence", TUM_RCI],
    ["University of Edinburgh: Artificial Intelligence MSc", ED_AI],
    ["Politecnico di Milano: deadlines for foreign qualifications", POLIMI],
    ["University of Bologna: Artificial Intelligence", UNIBO_AI],
    ["KU Leuven: Master of Artificial Intelligence", KUL_AI],
    ["EMAI: scholarships and fees", EMAI],
  ],
  related: ["scholarships-for-engineering-and-computer-science", "study-in-the-netherlands", "study-in-sweden", "study-in-germany-tuition-free", "universities/edinburgh"],
};
