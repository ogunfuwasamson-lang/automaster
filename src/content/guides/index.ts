import type { Guide } from "../types";
import { feeWaivers } from "./fee-waivers";
import { fundedMasters } from "./funded-masters";
import { fundedPhd } from "./funded-phd";
import { assistantships } from "./assistantships";
import { moreAid } from "./more-aid";
import { africanScholarships } from "./african-scholarships";
import { applyGradSchool } from "./apply-grad-school";
import { sop } from "./sop";
import { emailProfessor } from "./email-professor";
import { recommendations } from "./recommendations";
import { shortlist } from "./shortlist";
import { testWaivers } from "./test-waivers";
import { uk } from "./uk";
import { canada } from "./canada";
import { germany } from "./germany";
import { usa } from "./usa";
import { proofOfFunds } from "./proof-of-funds";
import { aiAllowed } from "./ai-allowed";
import { bestAiTools } from "./best-ai-tools";
import { vsConsultant } from "./vs-consultant";
import { vsChatgpt } from "./vs-chatgpt";
import { ghana, kenya, india, pakistan } from "./origin";
import { bachelors, undergradAid, france, sweden, japan, korea, hungaryTurkey, publicHealth, engineeringCs, businessLaw, agricultureEducation } from "./wave3";
import { aiApplyForMe, portalProblems, payFeesNigeria, transcriptsNigeria, wes, howMany, timeline2027, slate } from "./wave4";
import { deadlines2027, ireland, netherlands, scholarshipEssay, academicCv, scams, mba, cheapest } from "./more";
import { fullyFunded2027, howToGetFullyFunded, chevening2027, commonwealth2027, erasmus2027, daad2027, mastercard2027, studyAbroadFree } from "./wave6";
import { mext2027, gks2027, csc2027, noAppFee } from "./wave7";
import { postStudyWork } from "./wave8";
import { ethiopia, openJanMar2027, applyFromEthiopia, admissionFirst, eligibilityEdgeCases } from "./wave9";
import { mauritius, mauritiusScholarship, australiaAwards, middleEastFunded, australia2027 } from "./wave10";
import { newZealand, caribbean, china2027 } from "./wave11";
import { usPhd, asiaBachelors, usNursing, socialWorkAfrica } from "./wave14";
import { bangladesh, sriLanka, cameroon, somalia, vietnam, latinAmerica, manchesterWarwick, usAnalyticsFinance, europeEngineering, europeMbaFinance } from "./wave13";
import { indonesia, nepal, morocco, arabWorld, mozambique, franceApply, ucl, toronto, canadaEngineering, aiEurope } from "./wave12";
import { ukVisaAfterAdmission, canadaPermitAfterAdmission, usVisaAfterAdmission } from "./after-admission";
import { fulbrightHomeRule } from "./wave15";
import { fundedMastersNigeria, cheveningNigeria, ukVisaNigeria, wesNigeria, worldBankInternship, fulbright2028 } from "./wave16";
import { lowGpa, gpaConvert, moiLetter, canadaNoIelts, ukNoIelts, usaNoIelts, noGre, januaryIntake, costByCountry, ageLimits, gapYears, oneVsTwoYear, offers, chooseCountry } from "./wave5";

// order within a category is the order on /guides
export const GUIDES: Guide[] = [
  fundedMastersNigeria, cheveningNigeria, ukVisaNigeria, wesNigeria, worldBankInternship, fulbright2028,
  usPhd, usNursing, asiaBachelors, socialWorkAfrica,
  manchesterWarwick, europeMbaFinance, usAnalyticsFinance, europeEngineering, latinAmerica, bangladesh, vietnam, sriLanka, cameroon, somalia,
  indonesia, franceApply, arabWorld, canadaEngineering, ucl, mozambique, nepal, morocco, toronto, aiEurope,
  newZealand,
  caribbean,
  middleEastFunded,
  mauritiusScholarship,
  mauritius,
  australiaAwards,
  aiApplyForMe,
  portalProblems,
  chooseCountry,
  costByCountry,
  lowGpa,
  gpaConvert,
  moiLetter,
  noGre,
  januaryIntake,
  offers,
  gapYears,
  oneVsTwoYear,
  ageLimits,
  canadaNoIelts,
  ukNoIelts,
  usaNoIelts,
  timeline2027,
  howMany,
  slate,
  payFeesNigeria,
  transcriptsNigeria,
  wes,
  fullyFunded2027,
  openJanMar2027,
  admissionFirst,
  eligibilityEdgeCases,
  howToGetFullyFunded,
  studyAbroadFree,
  commonwealth2027,
  chevening2027,
  erasmus2027,
  daad2027,
  mastercard2027,
  csc2027,
  mext2027,
  gks2027,
  feeWaivers,
  noAppFee,
  undergradAid,
  fundedMasters,
  fundedPhd,
  africanScholarships,
  ghana,
  kenya,
  ethiopia,
  applyFromEthiopia,
  india,
  pakistan,
  scholarshipEssay,
  scams,
  publicHealth,
  engineeringCs,
  businessLaw,
  agricultureEducation,
  assistantships,
  moreAid,
  applyGradSchool,
  bachelors,
  deadlines2027,
  shortlist,
  sop,
  recommendations,
  emailProfessor,
  testWaivers,
  academicCv,
  mba,
  usa,
  uk,
  canada,
  germany,
  ireland,
  netherlands,
  australia2027,
  cheapest,
  france,
  sweden,
  japan,
  korea,
  china2027,
  hungaryTurkey,
  ukVisaAfterAdmission,
  canadaPermitAfterAdmission,
  usVisaAfterAdmission,
  fulbrightHomeRule,
  proofOfFunds,
  postStudyWork,
  bestAiTools,
  aiAllowed,
  vsChatgpt,
  vsConsultant,
];
