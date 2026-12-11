// Extra questions and answers for the pages people land on from Google and ChatGPT.
// Each answer was checked on the official page it names, on the date it gives.
// Keyed by the page's path; landingFaq() returns [] for any other page.

type QA = [string, string];

const CHECKED = "Checked 11 December 2026";

const CANADA_ENGINEERING: QA = [
  "Is an engineering master's in Canada funded for international students?",
  `The research (thesis) master's usually is; course-based master's usually are self-funded. At the University of Toronto's electrical and computer engineering department, an international MASc student's minimum funding package for September 2026 to August 2027 is CA$57,200, and the department lists packages only for the MASc and PhD. Waterloo says full-time research master's students, international ones included, often get at least CA$12,000 for one year, and international master's students can get an extra award from their faculty. ${CHECKED} on the Toronto ECE and Waterloo graduate funding pages.`,
];

const US_PHD: QA = [
  "Are US PhDs funded for international students?",
  `Most research PhDs are, and professional master's usually aren't. At Carnegie Mellon, every full-time electrical and computer engineering PhD student admitted the normal way gets a fellowship covering tuition, fees and a living stipend, while its professional MS programmes are self-funded, and its computer science department gives international PhD students the same basic funding as domestic ones. ${CHECKED} on Carnegie Mellon's ECE and Computer Science Department admissions pages.`,
];

const MIDDLE_EAST: QA = [
  "Which Middle East universities offer fully funded master's?",
  `Two strong examples are KAUST in Saudi Arabia and MBZUAI in Abu Dhabi. KAUST's fellowship covers tuition, housing, health insurance and relocation for every admitted master's student, though students with outside funding may not get it; its Fall 2027 deadline is 3 January 2027. MBZUAI's master's scholarship pays free tuition, a monthly stipend of AED 15,500 for international students, a yearly flight home and health insurance; most programmes close on 15 December 2026, and its Master in Applied Artificial Intelligence is fee-paying. ${CHECKED} on the KAUST and MBZUAI admissions sites.`,
];

const ERASMUS_MUNDUS: QA = [
  "How do Erasmus Mundus scholarships work, and when do I apply?",
  `You apply straight to the group of universities that runs the joint master's you want, not to the EU. Applications usually fall between October and January for the next autumn's start, and each master's sets its own steps and deadline. The best-ranked applicants get full scholarships that cover study costs and help with travel, visa and living costs. ${CHECKED} on the European Commission's Erasmus+ site.`,
];

const MANAAKI: QA = [
  "Can I get a full scholarship to study in New Zealand?",
  `Yes, through the Manaaki New Zealand Scholarships, for citizens of eligible developing countries. Massey University lists its Manaaki places for Pacific and ASEAN countries, with applications open from 1 March to 10 April 2027. The full award pays tuition, NZ$615 a week to live on, a NZ$3,000 establishment allowance, insurance and return flights. ${CHECKED} on Massey University's Manaaki page.`,
];

const CANADA_PGWP: QA = [
  "Can I work in Canada after a master's?",
  `Usually, yes. Canada says you can apply for a 3-year post-graduation work permit after a master's, even one shorter than 2 years, as long as the programme lasted at least 8 months (900 hours in Quebec) and you meet the permit's other rules. ${CHECKED} on IRCC's post-graduation work permit page.`,
];

const US_STEM_OPT: QA = [
  "Can I work in the US after this master's?",
  `On an F-1 visa you usually get 12 months of post-completion OPT. If your degree is in a field on the US government's STEM list, you can extend it by 24 months, working for an employer enrolled in E-Verify. Ask the school whether this programme counts as STEM before you accept. ${CHECKED} on the US government's Study in the States STEM OPT page.`,
];

export const FRANCE_EEF: QA = [
  "How do I apply to a French university from abroad for 2027?",
  `If you live in one of the 75 countries that use Campus France's Études en France procedure, you apply through it. For a first-year bachelor's at a university (the DAP), it closes on 15 December 2026. Parcoursup, for other first-year bachelor's courses, runs from 18 January to 11 March 2027, and master's applications on Mon Master run from February to March 2027. ${CHECKED} on Campus France's application page.`,
];

export const CHINA_CSC: QA = [
  "How do I apply to a Chinese university with a Chinese Government Scholarship for 2027?",
  `Apply online for the 2027/28 Chinese Government Scholarship, then send the paper file to the Chinese embassy in your country by its own deadline, which differs by country: the embassy in Bangladesh asks for applications by 10 January 2027, and the embassy in South Sudan by 5 February 2027. The South Sudan embassy says every applicant needs a pre-admission letter from a Chinese university, so contact the university's international office first. The scholarship covers tuition, accommodation, a living allowance and medical insurance, but not the flight to China. ${CHECKED} on the Chinese embassies' 2027/2028 scholarship notices.`,
];

const LANDING: Record<string, QA[]> = {
  "/universities/university-of-toronto": [
    [
      "What grades and English test does Toronto need for a master's?",
      `Toronto's School of Graduate Studies asks for a final-year average of at least mid-B for a master's, and many departments ask for more. If your degree isn't from a recognised university where teaching and exams were all in English, or from a listed country such as Nigeria, Ghana, Kenya or Uganda, you need a test such as IELTS Academic 7.0 with 6.5 in each part, or TOEFL iBT 93, taken within 24 months. ${CHECKED} on the School of Graduate Studies' admission and English pages.`,
    ],
  ],
  "/universities/university-of-waterloo": [CANADA_ENGINEERING],
  "/universities/ucl": [
    [
      "How many UCL master's can I apply to, and when do they close?",
      `You can apply to at most two taught master's at UCL for the same year, and they must be different courses. Each course sets its own dates and may close early: the Economics MSc for September 2027, for example, takes applications from 19 October 2026 to 5pm UK time on 21 May 2027, with a £90 fee, and charges overseas students £40,800 for 2027/28. ${CHECKED} on UCL's graduate FAQ and Economics MSc pages.`,
    ],
  ],
  "/universities/manchester": [
    [
      "Is there a closing date for a Manchester master's?",
      `Most taught master's at Manchester have no official closing date, and the university advises applying as early as possible. Where a course does close, the date is on that course's page. Many Manchester scholarships need a provisional offer first, so applying early also opens funding. ${CHECKED} on Manchester's postgraduate applications page.`,
    ],
  ],
  "/universities/warwick": [
    [
      "When should international students apply to Warwick?",
      `Warwick gives no single deadline for international taught applicants, but asks you to meet your offer conditions at least four weeks before the course starts, for the visa. You can apply to as many courses as you like, each with its own form and £75 fee, and to each course once per admissions cycle. ${CHECKED} on Warwick's postgraduate application FAQs.`,
    ],
  ],
  "/universities/harvard": [
    [
      "Does Harvard give financial aid to international undergraduates?",
      `Yes. Harvard College says it decides admission without regard to whether you've applied for aid, foreign citizens included, and meets each admitted student's demonstrated need. Its aid rules are the same for every applicant whatever their nationality, and all aid is based on need. ${CHECKED} on Harvard College's international applicants page.`,
    ],
  ],
  "/universities/carnegie-mellon": [US_PHD],
  "/universities/university-of-stirling": [
    [
      "What scholarships does Stirling offer international master's students?",
      `Most are tuition discounts for self-funding students. The Vice Chancellor's Postgraduate International Scholarship takes £7,000 off a master's, with 100 awards for September 2027 and January 2028. Country awards give £4,000 to students living in Nigeria, Ghana, Kenya or Pakistan, and £7,000 to students living in India. ${CHECKED} on Stirling's postgraduate scholarships page.`,
    ],
  ],
  "/programmes/canada": [CANADA_ENGINEERING, CANADA_PGWP],
  "/programmes/canada/electrical-engineering": [CANADA_ENGINEERING, CANADA_PGWP],
  "/programmes/canada/civil-engineering": [CANADA_ENGINEERING, CANADA_PGWP],
  "/programmes/canada/without-gre": [CANADA_PGWP],
  "/programmes/canada/management": [CANADA_PGWP],
  "/programmes/canada/fully-funded": [CANADA_PGWP],
  "/programmes/usa/computer-science": [US_STEM_OPT],
  "/programmes/usa/business-analytics": [US_STEM_OPT],
  "/programmes/usa/finance": [US_STEM_OPT],
  "/programmes/usa/phd": [US_PHD],
  "/programmes/middle-east/fully-funded": [MIDDLE_EAST],
  "/programmes/europe/artificial-intelligence": [ERASMUS_MUNDUS],
  "/programmes/australia-new-zealand": [MANAAKI],
  "/study-abroad/algeria": [
    [
      "When do Algerian students apply to study in France for 2027?",
      `Through Campus France Algérie's Études en France platform. For a first-year bachelor's at a university (the DAP), files are due by 15 December 2026; for other courses (outside the DAP), the new deadline is 22 December 2026, and the interview has to be done by 15 March 2027. Campus France Algérie has posted notices about moved dates, so confirm with it before you rely on these. ${CHECKED} on Campus France Algérie's 2027 campaign page.`,
    ],
  ],
  "/study-abroad/jordan": [
    [
      "What scholarships can Jordanian students still apply for?",
      `Chevening's 2027-28 round has closed in Jordan. The main routes still open are Erasmus Mundus joint master's, which you apply for through each master's, usually between October and January, and universities in the region that fund most admitted graduate students in full, such as KAUST in Saudi Arabia and MBZUAI in Abu Dhabi. ${CHECKED} on Chevening's Jordan page and the Erasmus+ site.`,
    ],
  ],
  "/ar/study-abroad/jordan": [
    [
      "ما المنح التي ما زال بإمكان الطلاب الأردنيين التقدم إليها؟",
      "أُغلقت جولة منح تشيفنينغ 2027-2028 في الأردن. أبرز الخيارات المفتوحة الآن هي برامج الماجستير المشتركة إيراسموس موندوس، التي يُتقدَّم إليها عبر كل برنامج مباشرة، وغالبًا بين أكتوبر ويناير، إضافة إلى جامعات في المنطقة تموّل معظم طلاب الدراسات العليا المقبولين بالكامل، مثل جامعة الملك عبدالله للعلوم والتقنية (كاوست) في السعودية وجامعة محمد بن زايد للذكاء الاصطناعي في أبوظبي. تم التحقق في 11 ديسمبر 2026 من صفحة تشيفنينغ الخاصة بالأردن وموقع Erasmus+.",
    ],
  ],
  "/pt/estudar-no-exterior/mocambique": [
    [
      "Que bolsas de estudo os moçambicanos ainda podem pedir para 2027?",
      "Moçambique está na lista de países elegíveis para as Commonwealth Master's Scholarships, mas a ronda de 2027/28 fechou a 20 de outubro de 2026. A bolsa paga as propinas, a viagem e £1.712 por mês (£2.000 em Londres). Para 2027, a principal via ainda aberta são os mestrados Erasmus Mundus, que recebem candidaturas diretamente em cada mestrado, em geral entre outubro e janeiro. Verificado a 11 de dezembro de 2026 no site da Commonwealth Scholarship Commission e no site Erasmus+.",
    ],
  ],
  "/es/becas/lester-b-pearson": [
    [
      "¿Sigue abierta la beca Lester B. Pearson para 2027?",
      "No. Para empezar en septiembre de 2027, el colegio tenía que nominar al estudiante antes del 9 de octubre de 2026, y la solicitud de la beca cerró el 6 de noviembre de 2026. Es para estudiantes que terminan la secundaria: unos 37 al año reciben matrícula, libros, tasas y residencia durante cuatro años en la Universidad de Toronto. Verificado el 11 de diciembre de 2026 en la página oficial de la Universidad de Toronto.",
    ],
  ],
};

export function landingFaq(path: string): QA[] {
  return LANDING[path] ?? [];
}

export const LANDING_FAQ_PATHS = Object.keys(LANDING);
