import type { Guide } from "../types";

// Fulbright's two-year home rule (section 212(e)) and how the J-1 waiver works. every fact was read on the
// US Department of State's waiver pages and the Fulbright Foreign Student Program site on 12 December 2026;
// anything those pages didn't confirm (fees, processing times, odds) was left out.

const U = "2026-12-12";

const WAIVER = "https://travel.state.gov/content/travel/en/us-visas/study/exchange/waiver-of-the-exchange-visitor.html";
const ELIGIBILITY = "https://travel.state.gov/content/travel/en/us-visas/study/exchange/waiver-of-the-exchange-visitor/eligibility.html";
const FAQS = "https://travel.state.gov/content/travel/en/us-visas/study/exchange/waiver-of-the-exchange-visitor/exchange-waiver-faqs.html";
const FULBRIGHT = "https://foreign.fulbrightonline.org/";

export const fulbrightHomeRule: Guide = {
  slug: "fulbright-two-year-home-residency-rule",
  title: "Fulbright's two-year home residency rule: who it applies to and how the J-1 waiver works",
  seoTitle: "Fulbright two-year home residency rule and J-1 waiver",
  description:
    "Why Fulbright grantees on a J-1 visa usually have to spend two years at home after their programme, what the rule stops you doing in the US, the five ways to ask for a waiver and how the DS-3035 application works.",
  category: "Visas",
  updated: U,
  keywords: ["fulbright two year home residency requirement", "fulbright 212(e)", "J-1 two year rule waiver", "J-1 waiver Fulbright", "DS-3035 waiver", "no objection statement J-1", "two-year home-country physical presence requirement"],
  answer:
    "Under section 212(e) of US immigration law, a J-1 exchange visitor whose programme was funded in whole or in part by the US government must live in their home country for at least two years after the programme before getting certain US visas or permanent residence. Fulbright is a US Department of State programme funded by the US government, so a Fulbright grantee on a J-1 visa is subject to this rule. While it applies, you can't get an H, L or K visa, change to H or L status inside the US, or become a permanent resident, though you can still travel to the US. You can ask for a waiver through the State Department's online DS-3035 application, and US Citizenship and Immigration Services makes the final decision.",
  body: `
## What the rule says

The US Department of State calls it the **two-year home-country physical presence requirement**. It comes from section 212(e) of the Immigration and Nationality Act and applies to some J-1 exchange visitors and to their J-2 spouses and children. If it applies to you, you must return to your home country for at least two years after your exchange programme before you can get certain immigration benefits.

## Why it usually applies to Fulbright grantees

You are subject to the rule if any one of these is true:

- **Government funding:** your exchange programme was funded in whole or in part by a US government agency, by your home country's government, or by an international organisation funded by either.
- **Skills List:** your field is on the Exchange Visitor Skills List for your country.
- **Medical training:** you came for graduate medical education or training.

The Fulbright Foreign Student Program describes itself as a programme of the US Department of State, funded by the US government. That meets the first condition, so if you come to the US on a J-1 visa through Fulbright, plan on the rule applying to you.

## What you can't do while it applies

Until you have spent the two years at home or received a waiver, you can't:

- change your status inside the US to H (temporary worker) or L (intracompany transferee)
- adjust your status inside the US to permanent resident
- receive an immigrant visa at a US embassy or consulate
- receive an H, L or K (fiancé) visa

The rule does **not** stop you travelling to the United States.

Time spent in the US or in a third country only counts toward the two years if you were working for your home government, its military or its career foreign service and serving there at that government's request, with a written statement from your government to prove it.

## How to check whether it applies to you

- Keep every DS-2019 form you receive; the State Department says it is your responsibility to keep them.
- Ask your responsible programme officer how your programme was funded.
- For an official answer, ask the State Department's Waiver Review Division for an **advisory opinion**. The online J Visa Waiver survey gives guidance only and is not an official determination.

## The five ways to ask for a waiver

1. **No objection statement:** your home government states, through its embassy in Washington, DC or a designated ministry, that it has no objection to you not returning and becoming a US permanent resident. Doctors who came on a J-1 for graduate medical education or training on or after 10 January 1977 can't use this route.
2. **Interested US federal government agency:** a US federal agency decides your two years away would harm a project it cares about, and its head or designee asks for the waiver on your behalf.
3. **Persecution:** you believe you would be persecuted because of your race, religion or political opinion if you returned. You file Form I-612 with USCIS, and the waiver only goes ahead if USCIS agrees.
4. **Exceptional hardship:** leaving would cause exceptional hardship to your US citizen or permanent resident spouse or child. Being separated from family is not enough on its own. You also file Form I-612 with USCIS.
5. **Conrad State 30:** for foreign medical graduates, a state public health department asks for the waiver. You need a full-time job at a qualifying facility, must start within 90 days of the waiver and sign a contract for at least 40 hours a week for three years.

## How the application works

1. Check the State Department's eligibility page to see which waiver route fits you.
2. Complete the online **Form DS-3035, J-1 Visa Waiver Recommendation Application**. This asks the State Department's Waiver Review Division for a recommendation and gives you a case number.
3. For the no objection route, ask your home government for its statement once you have your case number. If it won't give one, you can apply under another route that fits; if none does, you have to complete the two years.
4. For the persecution or hardship routes, also file Form I-612 with USCIS.
5. Check your case on **J Visa Waiver Online**. The State Department suggests waiting about a month after all your documents arrive before checking.
6. If the Waiver Review Division recommends a waiver, it sends the recommendation to USCIS, which decides whether to grant it.

Processing fees are not refunded, even if you withdraw or are turned down, and applying again under a different route means paying again (you keep the same case number). The State Department says a recommendation can be refused when the documents don't show a clear US interest that outweighs the exchange programme's policy or foreign-relations aims.

## Before you accept a Fulbright award

If you hope to work in the US or stay longer after your degree, read the State Department's waiver pages and ask your Fulbright commission or US embassy how the rule applies to your award before you accept it.
`,
  faq: [
    ["Does the two-year home residency rule apply to Fulbright?", "Usually yes. The rule applies to J-1 exchange visitors whose programme was funded in whole or in part by the US government, and Fulbright is a US Department of State programme funded by the US government. For an official answer, ask the State Department's Waiver Review Division for an advisory opinion."],
    ["Can I travel to the US while the two-year rule applies?", "Yes. The rule doesn't stop you travelling to the United States. It stops you getting an H, L or K visa, changing to H or L status in the US, and becoming a permanent resident until you complete the two years or get a waiver."],
    ["How do I apply for a J-1 waiver?", "Complete the online Form DS-3035, J-1 Visa Waiver Recommendation Application, which gives you a case number, then send the documents your waiver route needs. The State Department's Waiver Review Division makes a recommendation, and USCIS makes the final decision."],
    ["What is a no objection statement?", "A statement from your home government, issued through its embassy in Washington, DC or a designated ministry, that it has no objection to you not returning home and becoming a US permanent resident. You request it once you have your DS-3035 case number."],
  ],
  sources: [
    ["US Department of State: waiver of the two-year home-country physical presence requirement", WAIVER],
    ["US Department of State: eligibility for a waiver", ELIGIBILITY],
    ["US Department of State: waiver FAQs", FAQS],
    ["Fulbright Foreign Student Program", FULBRIGHT],
  ],
  related: ["scholarships/fulbright-foreign-student", "us-f1-student-visa-after-admission", "post-study-work-visas-by-country"],
};
