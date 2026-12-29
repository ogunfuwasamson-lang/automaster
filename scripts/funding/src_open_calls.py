"""Open calls: scholarships taking applications now, found with a web search and then read on their own official pages
(founder, 28 dec 2026: "keep finding funding and sponsorship for Ivyward's users"). They come from funders and
universities too small, or too scattered, for a collector of their own.

Each call below is a claim, and this file checks it on the official page every time it runs: the page is fetched
politely (robots.txt obeyed), every quote must be on it word for word, and the closing date is read out of the page's own
sentence, never typed in. A call whose page has changed is rejected with the reason, so it's looked at again by a person;
it is never kept on an old promise. Who may apply is the page's own list of countries wherever it prints one.

To add one: open its official page (never a site that copies them), then add a call() with the page's exact words. When
another source already holds the award but not this year's dates, name its records in same=: no second record is made,
and the dates go to data/funding/dates.json, which to_sql.py puts on those records for as long as they're ahead.
Usage: python3 -I src_open_calls.py
"""
import gzip
import io
import json
import os
import re
import sys
import warnings

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import DATA, REGIONS, TODAY, Blocked, Fetcher, HTTPError, check, clean, html_text, on_page, parse_date, record, write
from src_official_pages import DATE, countries_named, page

SOURCE = "opencalls"
META = {"name": "Open calls (each funder's own page, checked)", "url": "https://tryivyward.com/scholarships", "publisher": "each funder's or university's official page",
        "source_type": "manual", "terms": "facts quoted from each official page; every quote and closing date is confirmed on the live page at each run"}
AFRICA = REGIONS["africa"]
CALLS = []


SHORT = {m[:3]: m for m in ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]}


def call(ref, name, sponsor, url, *, host, levels, closes, says, who="world", fields=("any",), kind="university", category="scholarship",
         full=None, amount=None, covers=(), opens=None, apply_url=None, also=(), without=(), note=None, how="direct", at=None, same=(), year=None, taught=None, varies=False, only=None, age=None, personal=False):
    """who: "world" (anyone from outside the host country), "africa", a list of country codes, or ("between", a, b): the
    countries the page names between those two phrases. closes: the page's own sentence with the closing date in it, or None
    when awards are made automatically. says: the page's own words for the name, the amount and who it's for. at: the
    university, when the sponsor's name says more than that. same: "source/ref" (or "source/*") of records that already
    hold this award. year: the year this call closes in, when the page's own sentence gives only the day and month.
    taught: the language most courses there are in, when it isn't English. varies: each course closes on a date of its own,
    so the award is neither open all year nor over on one day (the note says when most close). only: what it's for when that's
    narrower than a level and a field ("programmes with a thesis"), read after "It's only for". age: the oldest you can be.
    personal: it turns on something about the person that Ivyward doesn't ask (being a woman, having fled a war) and its name
    doesn't show it, so it's in the library for whoever looks for it and never put in everyone's matches."""
    CALLS.append(dict(ref=ref, name=name, sponsor=sponsor, url=url, host=list(host), levels=list(levels), closes=closes, says=says, who=who,
                      fields=list(fields), kind=kind, category=category, full=full, amount=amount, covers=list(covers), opens=opens,
                      apply_url=apply_url, also=list(also), without=list(without), note=note, how=how, same=list(same), year=year, taught=taught, varies=varies, only=only, age=age, personal=personal,
                      at=at or (sponsor if kind == "university" else None)))


# ---------- the United Kingdom ----------
call("glasgow-african-excellence", "University of Glasgow African Excellence Award", "University of Glasgow",
     "https://www.gla.ac.uk/scholarships/universityofglasgowafricanexcellenceaward/", host=["GB"], levels=["master"],
     who=("between", "Eligible countries/regions", "Eligible programmes"), category="fee_waiver", covers=["tuition"],
     closes="The deadline to apply for the award is 23:59 (UK time) on the 31 st March 2027",
     says={"name": "University of Glasgow African Excellence Award", "amount": "The scholarship is a 75% fee waiver",
           "eligibility": "Be domiciled in Africa and hold a passport from one of the eligible countries"})
call("glasgow-asbs-nigerian-excellence", "Adam Smith Business School Nigerian Excellence Award", "University of Glasgow",
     "https://www.gla.ac.uk/scholarships/asbsnigerianexcellenceaward/", host=["GB"], levels=["master"], who=["NG"], fields=["business_law", "social_sciences"],
     category="fee_waiver", amount=(12500, 12500, "GBP", "total"), covers=["tuition"], closes="29th April 2027",
     says={"name": "ASBS Nigerian Excellence Award", "amount": "this award provides a £12,500 tuition fee waiver", "eligibility": "be a Nigerian national"})
call("nottingham-developing-solutions", "Developing Solutions Masters Scholarship", "University of Nottingham",
     "https://www.nottingham.ac.uk/pgstudy/funding/developing-solutions-masters-scholarship", host=["GB"], levels=["master"],
     who=("between+africa", "Eligible countries Africa (all nations)", "Zimbabwe|How to apply|Eligible courses|Apply"), category="fee_waiver", covers=["tuition"],
     closes="Application deadline: Wednesday 14 April 2027",
     says={"name": "Developing Solutions", "eligibility": "Africa (all nations)"}, note="50% or 100% of tuition")
call("bristol-think-big", "Think Big Scholarships", "University of Bristol",
     "https://www.bristol.ac.uk/students/support/finances/scholarships/think-big-scholarships/", host=["GB"], levels=["bachelor", "master"], covers=["tuition"],
     closes="Applications close at 1 pm (UK time) on Friday 19 March 2027",
     says={"name": "Think Big Scholarships for international students", "amount": "providing funding towards tuition fees for international students"})
call("sheffield-ferguson-trust", "Allan and Nesta Ferguson Charitable Trust Masters Scholarships", "University of Sheffield and the Allan and Nesta Ferguson Charitable Trust",
     "https://sheffield.ac.uk/international/fees-and-funding/scholarships/postgraduate/ferguson", host=["GB"], levels=["master"], fields=["social_sciences"],
     who=("between", "List of eligible countries", "How to apply|Applicants|Please note"), full=True, amount=(12500, 12500, "GBP", "total"), covers=["tuition", "stipend"],
     closes="must apply by 1pm (UK time) on Tuesday 1 June 2027", at="University of Sheffield",
     note="Only for applicants who hold an offer for one of its five courses by 7 May 2027 and are shortlisted",
     says={"name": "Allan and Nesta Ferguson Charitable Trust Masters Scholarships", "amount": "A full tuition fee waiver A £12,500 maintenance stipend",
           "eligibility": "low or lower middle income countries"})
call("sheffield-international-postgraduate", "International Postgraduate Scholarship 2027", "University of Sheffield",
     "https://sheffield.ac.uk/international/fees-and-funding/scholarships/postgraduate/international-postgraduate-scholarship-2027", host=["GB"], levels=["master"],
     who=("between", "from the following countries/regions:", "To be eligible"), category="tuition_discount", amount=(7000, 7000, "GBP", "total"), covers=["tuition"],
     closes="You must accept your offer from the University before 4pm (UK time) on Tuesday 6 July 2027", how="automatic",
     says={"name": "International Postgraduate Scholarship 2027", "amount": "Value: £7,000 tuition fee reduction",
           "eligibility": "This scholarship is awarded automatically to eligible offer holders"})
call("lse-graduate-support-scheme", "LSE Graduate Support Scheme", "London School of Economics and Political Science",
     "https://www.lse.ac.uk/study-at-lse/Graduate/fees-and-funding/secure/graduate-support-scheme", host=["GB"], levels=["master"], fields=["social_sciences", "business_law"],
     closes="the deadline to submit your GFSA is 22 April 2027", says={"name": "Graduate Support Scheme"})
call("leeds-masters-excellence", "Masters International Excellence Scholarships", "University of Leeds",
     "https://www.leeds.ac.uk/scholarship/12/masters-international-excellence-scholarships", host=["GB"], levels=["master"], category="tuition_discount", covers=["tuition"],
     closes="Application round one deadline: Sunday 28 February 2027", says={"name": "Masters International Excellence Scholarships 2027"},
     same=["ukuniversities/leeds/12"])
call("sussex-global-flourishing", "Global Flourishing Scholarship", "University of Sussex",
     "https://www.sussex.ac.uk/study/fees-funding/masters-scholarships/view/1959-Global-Flourishing-Scholarship", host=["GB"], levels=["master"],
     who=("between", "Applicants need to be nationals of", "What you get"), category="tuition_discount", amount=(5000, 5000, "GBP", "total"), covers=["tuition"],
     closes="Deadline 1 September 2027 23:59", how="automatic",
     says={"name": "Global Flourishing Scholarship (2027)", "amount": "£5,000 discount on the first year of tuition fees",
           "eligibility": "The scholarship is applied automatically if you meet the eligibility criteria"})
call("edinburgh-beit-trust", "Beit Trust and University of Edinburgh Scholarship", "The Beit Trust and the University of Edinburgh",
     "https://registryservices.ed.ac.uk/student-funding/postgraduate/international/region/africa/beit-trust", host=["GB"], levels=["master"], who=["MW", "ZM", "ZW"],
     closes="The deadline for applications will be 17.00 (CAT) on 12th February 2027", says={"name": "Beit Trust and University of Edinburgh Scholarship"},
     at="University of Edinburgh")
call("manchester-global-futures-africa", "Global Futures Scholarships for African students", "University of Manchester",
     "https://www.manchester.ac.uk/study/international/country-specific-information/nigeria/scholarships/", host=["GB"], levels=["master"],
     who=("between", "Within Africa, the awards are open to applicants domiciled in the following countries:", "Please note"), category="tuition_discount",
     amount=(19000, 19000, "GBP", "total"), covers=["tuition"], closes="starting in September 2027 by 20 April 2027",
     says={"name": "Global Futures Scholarships", "amount": "The value of The Global Futures Scholarships for African students is £19,000",
           "eligibility": "You must hold an unconditional offer to study a full-time, on-campus master’s course at The University of Manchester"},
     note="The form is sent to eligible students who already hold an offer")
call("loughborough-ferguson-trust", "Loughborough-Ferguson Trust African Scholarship", "Loughborough University",
     "https://www.lboro.ac.uk/study/postgraduate/fees-funding/masters-funding/loughborough-ferguson-trust-african-scholarship/", host=["GB"], levels=["master"], who="africa",
     full=True, covers=["tuition", "living"], closes="The deadline to apply is 3 May 2027",
     says={"name": "Loughborough-Ferguson Trust African Scholarship", "amount": "provides a 100% tuition fee discount and living expenses to exceptional students currently living in Africa",
           "eligibility": "Currently be domiciled (permanently living) in Africa"},
     note="You need an offer from Loughborough first, and usually a first-class degree")
call("aberdeen-global-undergraduate", "Aberdeen Global Scholarship for undergraduates", "University of Aberdeen", "https://www.abdn.ac.uk/study/funding/645", host=["GB"], levels=["bachelor"],
     category="fee_waiver", closes=None, how="automatic", covers=["tuition"], amount=(6000, 6000, "GBP", "per_year"),
     says={"name": "Aberdeen Global Scholarship - Undergraduate", "amount": "a £6,000 scholarship for every year of their programme",
           "eligibility": "available to all self-funded full-time on campus undergraduate students classified as international fee status"},
     note="There's no form: the university takes it off your fees. Medicine and dentistry aren't included")
call("aberdeen-global-masters", "Aberdeen Global Scholarship for master's students", "University of Aberdeen", "https://www.abdn.ac.uk/study/funding/644", host=["GB"], levels=["master"],
     category="fee_waiver", closes=None, how="automatic", covers=["tuition"], amount=(8000, 8000, "GBP", "total"),
     says={"name": "Aberdeen Global Scholarship - Postgraduate", "amount": "a £8,000 tuition fee waiver",
           "eligibility": "available to all self-funded full-time on campus Masters students classified as international fee status"},
     note="There's no form: the university takes it off your fees. Taught and research master's both count, dentistry doesn't")
call("uea-international-merit", "International Postgraduate Merit Scholarship", "University of East Anglia",
     "https://www.uea.ac.uk/study/fees-and-funding/scholarships/international-postgraduate-merit-scholarship", host=["GB"], levels=["master"], category="tuition_discount",
     closes=None, how="automatic", covers=["tuition"], amount=(4000, 9000, "GBP", "total"),
     says={"name": "International Postgraduate Merit Scholarship", "amount": "up to £9,000 towards their tuition fees", "eligibility": "No separate application is required for this scholarship"},
     note="For taught master's starting in September 2027 or January 2028. How much depends on your country and your grades: from £4,000 to £9,000")
call("york-international-masters", "York International Masters Scholarship", "University of York",
     "https://www.york.ac.uk/study/postgraduate-taught/funding/international/york-international-masters-scholarship/", host=["GB"], levels=["master"], category="tuition_discount",
     who=("between", "Open to students from", "To be eligible"), closes="or have applied by 31 August 2027", how="automatic", covers=["tuition"], amount=(5000, 8000, "GBP", "per_year"),
     says={"name": "York International Masters Scholarship", "amount": "£5,000 to £8,000 (for each year of study)", "eligibility": "All eligible postgraduate taught students will receive this scholarship automatically"},
     note="There's no form: apply for a full-time taught master's starting in September 2027")
call("stirling-vice-chancellor", "Vice Chancellor's Postgraduate International Scholarship", "University of Stirling",
     "https://www.stir.ac.uk/scholarships/general/postgraduate/vice-chancellors-postgraduate-international-scholarship/", host=["GB"], levels=["master"], category="fee_waiver",
     closes="15 December – 28 February 2027", covers=["tuition"], amount=(7000, 7000, "GBP", "total"),
     says={"name": "Vice Chancellor's Postgraduate International Scholarship", "amount": "in the form of a £7,000 tuition fee waiver", "eligibility": "open to all full-time, self-funding students who are classed as International for tuition fee purposes"},
     note="You need an offer from Stirling before you ask for it. This is the round open now: later ones run until 15 June 2027")
call("stirling-ghana", "Postgraduate Ghana Scholarship", "University of Stirling", "https://www.stir.ac.uk/scholarships/general/postgraduate/postgraduate-ghana-scholarship/",
     host=["GB"], levels=["master"], who=["GH"], category="fee_waiver", closes=None, how="automatic", covers=["tuition"], amount=(4000, 4000, "GBP", "total"),
     says={"name": "Postgraduate Ghana Scholarship", "amount": "in the form of a £4,000 tuition fee waiver", "eligibility": "You must be living in Ghana at the point of application"},
     note="There's no form: Stirling offers it with your place, if you're living in Ghana when you apply")
call("stirling-kenya", "Postgraduate Kenya Scholarship", "University of Stirling", "https://www.stir.ac.uk/scholarships/general/postgraduate/postgraduate-kenya-scholarship/",
     host=["GB"], levels=["master"], who=["KE"], category="fee_waiver", closes=None, how="automatic", covers=["tuition"], amount=(4000, 4000, "GBP", "total"),
     says={"name": "Postgraduate Kenya Scholarship", "amount": "in the form of a £4,000 tuition fee waiver", "eligibility": "You must be living in Kenya at the point of application"},
     note="There's no form: Stirling offers it with your place, if you're living in Kenya when you apply")
call("birmingham-chancellors-mena", "Postgraduate Chancellor's Scholarship for the Middle East and North Africa", "University of Birmingham",
     "https://www.birmingham.ac.uk/study/scholarships-funding/middle-east-and-north-africa-postgraduate-chancellors-scholarships", host=["GB"], levels=["master"],
     who=["DZ", "BH", "EG", "IR", "JO", "KW", "LB", "MA", "OM", "QA", "SA", "AE"], covers=["tuition"], amount=(10000, 10000, "GBP", "total"),
     closes="Submit your scholarship application through one of our local representatives by the deadline; 31 May 2027",
     says={"name": "Postgraduate Chancellor's Scholarship for Middle East and North Africa", "amount": "The scholarship is for £10,000 towards tuition fees",
           "eligibility": "students must be living in (domiciled) in the following countries: Algeria, Bahrain, Egypt, Iran, Jordan, Kuwait, Lebanon, Morocco, Oman, Qatar, Saudi Arabia, UAE"},
     note="You need an offer first, and you apply through one of the university's local representatives. You have to be living in one of these countries")
# ---------- the Nordic countries ----------
call("helsinki-fee-waiver", "University of Helsinki scholarship programme: tuition fee waiver", "University of Helsinki",
     "https://www.helsinki.fi/en/admissions-and-education/apply-bachelors-and-masters-programmes/tuition-fees-and-scholarship-programme", host=["FI"], levels=["master"],
     also=["https://www.helsinki.fi/en/admissions-and-education/apply-bachelors-and-masters-programmes/apply-international-masters-programmes/how-apply"],
     category="fee_waiver", covers=["tuition"], opens="2027-01-05", closes="19 January 2027 at 23.59 (UTC +2): Application period ends",
     says={"name": "Scholarship programme", "amount": "Tuition fee waiver covering 50 % of the tuition fee",
           "eligibility": "Apply for a tuition fee waiver with the same application form used to apply to the Master's programme"},
     note="50% or 100% of tuition, asked for in the same form as the master's application; living costs aren't covered")
call("uppsala-scholarships-2027", "Uppsala University Master's scholarships", "Uppsala University",
     "https://www.uu.se/en/study/masters-studies/scholarships/uppsala-university-scholarships", host=["SE"], levels=["master"], category="fee_waiver",
     opens="2027-01-16", closes="is 16 January to 1 February 2027", says={"name": "Uppsala University Master’s scholarships"},
     same=["studyinsweden/uppsala-university-scholarships"])
call("halmstad-scholarships-2027", "Halmstad University scholarships", "Halmstad University",
     "https://www.hh.se/english/education/apply-to-halmstad-university/scholarships.html", host=["SE"], levels=["bachelor", "master"], category="fee_waiver",
     opens="2027-02-08", closes="for studies starting autumn 2027 is between 8 and 24 February, 2027", says={"name": "Halmstad University scholarship"},
     same=["studyinsweden/halmstad-university-scholarships"])
call("orebro-scholarships-2027", "Örebro University Scholarship", "Örebro University",
     "https://www.oru.se/english/study/master-students/scholarships/ORUscholarship/", host=["SE"], levels=["master"], category="fee_waiver",
     opens="2027-04-01", closes="The application round will be open from 01 - 13 April 2027", says={"name": "Örebro University Scholarship"},
     same=["studyinsweden/orebro-university-scholarships"])
call("ki-global-masters", "KI Global Master's Scholarships", "Karolinska Institutet",
     "https://education.ki.se/bachelors-masters-studies/scholarships/the-ki-global-masters-scholarships-for-fee-paying-students", host=["SE"], levels=["master"],
     fields=["health", "natural_sciences"], category="fee_waiver", covers=["tuition"], opens="2027-02-08", closes="8 to 24 February 2027",
     says={"name": "Global Master's Scholarship"})
call("si-global-professionals", "Swedish Institute Scholarships for Global Professionals", "Swedish Institute",
     "https://si.se/en/apply/scholarships/swedish-institute-scholarships-for-global-professionals/", host=["SE"], levels=["master"], kind="government",
     who=("between", "Armenia, Azerbaijan, Bangladesh", "Zambia"), full=True, amount=(12000, 12000, "SEK", "per_month"), covers=["tuition", "stipend", "travel"],
     opens="2027-02-08", closes="Submit your SI Scholarship application here between 8-24 February 2027",
     same=["flagship/swedish-institute-global-professionals", "studyinsweden/swedish-institute-scholarships-for-global-professionals-sisgp"],
     says={"name": "Scholarship for Global Professionals", "amount": "A monthly allowance of SEK 12,000", "eligibility": "You must be a citizen of one of the"},
     note="Apply to the Swedish master's programme by 15 January 2027 first")
call("kth-scholarship", "KTH Scholarship", "KTH Royal Institute of Technology",
     "https://www.kth.se/en/studies/master/admissions/scholarships/kth-scholarship-1.72827", host=["SE"], levels=["master"],
     fields=["engineering", "ict", "natural_sciences"], category="fee_waiver", covers=["tuition"], opens="2026-12-01", closes="15 January 2027: Application closes",
     says={"name": "KTH Scholarship", "amount": "The KTH Scholarship covers the full tuition fee of a one or two year master's programme",
           "eligibility": "you must be a fee-paying student and have applied for a master’s programme at KTH as your first priority"},
     note="Apply for the master's at universityadmissions.se first, with KTH ranked first; living costs aren't covered")
call("gothenburg-axel-adler", "Axel Adler Scholarship", "University of Gothenburg",
     "https://www.gu.se/en/study-in-gothenburg/apply/scholarships-for-fee-paying-students/axel-adler-scholarship", host=["SE"], levels=["bachelor", "master"],
     category="fee_waiver", covers=["tuition"], closes="submit your application for studies by 15 January 2027",
     says={"name": "Axel Adler Scholarship", "amount": "The scholarship covers the tuition fee for the study program you are admitted to",
           "eligibility": "apply for an international campus-based program at the University of Gothenburg, as your first choice"},
     note="Rank Gothenburg first at universityadmissions.se by 15 January; the scholarship form is sent to you around 10 February")
call("chalmers-scholarships-2027", "Chalmers scholarships for master's students", "Chalmers University of Technology",
     "https://www.chalmers.se/en/education/application-and-admission/scholarships-for-fee-paying-students/", host=["SE"], levels=["master"], category="fee_waiver",
     closes="The application period is open from mid December until 1 February", year=2027, says={"name": "Scholarships for Master's studies, administered by Chalmers"},
     same=["studyinsweden/4833"])
call("aarhus-danish-state", "Danish state scholarships at Aarhus University", "Aarhus University",
     "https://masters.au.dk/scholarships-and-grants", host=["DK"], levels=["master"], category="fee_waiver", covers=["tuition", "stipend"], how="automatic",
     closes="no later than 15 January (summer admission)", year=2027,
     says={"name": "Danish state scholarships", "amount": "In other cases, the tuition waiver includes a monthly grant towards living expenses",
           "eligibility": "the university automatically considers you for Danish State Scholarships"},
     note="No separate form: apply for a master's by 15 January and you're considered. Usually one or two for each programme")
call("aalto-excellence", "Aalto University Excellence Scholarship", "Aalto University",
     "https://www.aalto.fi/en/admission-services/scholarships-and-tuition-fees", host=["FI"], levels=["master"], fields=["engineering", "ict", "natural_sciences", "business_law", "arts_humanities"],
     also=["https://www.aalto.fi/en/admission-services/apply-to-masters-programmes"], category="fee_waiver", covers=["tuition"], opens="2026-12-07",
     closes="will run from 7 December 2026 to 5 January 2027",
     says={"name": "Aalto University Excellence Scholarship", "amount": "awarded as tuition fee waivers that cover the full tuition fee",
           "eligibility": "Only students who are liable to pay tuition fees are eligible to apply for Aalto University Excellence Scholarship"},
     note="Ask for it inside the master's application at studyinfo.fi. The application costs €100, and living costs aren't covered")
call("aalborg-danish-state", "Danish state scholarships at Aalborg University", "Aalborg University", "https://www.en.aau.dk/education/apply/master/non-eu-applicants",
     host=["DK"], levels=["master"], category="fee_waiver", full=True, covers=["tuition", "stipend"], how="automatic", amount=(11500, 11500, "DKK", "per_month"),
     closes="The deadline for applying is 15 January for non-EU applicants", year=2027,
     says={"name": "Scholarships", "amount": "A scholarship consists of a tuition fee waiver and a monthly stipend aimed at covering living expenses",
           "eligibility": "All non-EU applicants are automatically considered when applying to a master’s programme"},
     note="No separate form: apply for a master's by 15 January and you're considered. About 15 are given each year")
call("cbs-scholarship", "CBS scholarship for students from outside Europe", "Copenhagen Business School",
     "https://www.cbs.dk/en/study-programmes/master-programmes/application-and-admission", host=["DK"], levels=["master"], fields=["business_law", "social_sciences"],
     category="fee_waiver", full=True, covers=["tuition", "stipend"], amount=(8000, 8000, "DKK", "per_month"), closes="you must apply for admission no later than 15 January, 23:59 CET", year=2027,
     says={"name": "CBS scholarship", "amount": "Each scholarship includes a tuition fee waiver and a monthly stipend of DKK 8,000",
           "eligibility": "are a non-EU/non-EEA/non-Swiss citizen need a student residence permit to study at CBS"},
     note="About 25 a year. Say you want it in the application, add a personal statement, and pay the DKK 1,500 application fee by the closing date")
call("dtu-fee-waiver", "Tuition fee waiver for MSc students from outside Europe", "Technical University of Denmark (DTU)",
     "https://www.dtu.dk/english/education/graduate/fees-and-funding/tuition_fee_waivers", host=["DK"], levels=["master"], fields=["engineering", "ict", "natural_sciences"],
     category="fee_waiver", covers=["tuition"], closes="To be considered for a waiver you must apply by 15 January", year=2027,
     says={"name": "Tuition fee waivers for non-EU/EEA MSc students", "amount": "Waivers are allocated on the basis of excellent academic performance and cover the tuition fee for two years",
           "eligibility": "The tuition fee waivers are offered to non-EU/EEA applicants with excellent academic performance"},
     note="Add a separate personal statement that asks for the waiver, about your grades and achievements. Without it you aren't considered. Living costs aren't covered")
call("roskilde-danish-state", "Danish state scholarships at Roskilde University", "Roskilde University", "https://ruc.dk/en/step-5-tuition-fees-tuition-fee-waivers-and-scholarships",
     also=["https://ruc.dk/en/step-1-application-deadlines"], host=["DK"], levels=["master"], fields=["social_sciences", "natural_sciences", "ict"], category="fee_waiver", full=True,
     covers=["tuition", "stipend"], amount=(7800, 7800, "DKK", "per_month"), closes="If you are required to pay tuition fees: January 15 (11.59 pm CET) for September study start", year=2027,
     says={"name": "Tuition fee waivers and scholarships", "amount": "The scholarship amounts to DKK 7,800 per month, and is meant to cover living expenses in Denmark",
           "eligibility": "highly talented students who come from countries outside of the EU/EEA"},
     note="Say yes to the scholarship question in the application, and add a motivation letter and a CV when you send it",
     only="five of its master's: media and communication, environmental science, Nordic urban planning, computer science, and global and development studies")
FINLAND = "You ask for it inside your application for a place at studyinfo.fi. The joint round most of Finland's programmes use closes on 21 January"
call("tampere-scholarship", "Tampere University tuition fee scholarship", "Tampere University", "https://www.tuni.fi/en/tau/financial-matters/tuition-fees-and-scholarships",
     host=["FI"], levels=["bachelor", "master"], category="fee_waiver", closes=None, varies=True, covers=["tuition"],
     says={"name": "Tampere University tuition fee scholarship", "amount": "scholarships awarded at admission cover 50% of the tuition fees for the programme duration",
           "eligibility": "you must apply for the scholarship as part of your application for admission"},
     note=FINLAND + ". Very few are given: nine in 2026")
call("vaasa-excellence", "International Excellence Scholarship", "University of Vaasa",
     "https://www.uwasa.fi/en/education/apply/general-information-about-applying/financing-your-studies", host=["FI"], levels=["master"], category="fee_waiver", closes=None, varies=True,
     covers=["tuition"], amount=(4000, 4000, "EUR", "total"),
     says={"name": "International Excellence Scholarship", "amount": "is granted as a first year tuition fee waiver as follows: EUR 4 000",
           "eligibility": "applicants who have a GPA of at least 4/5"}, note=FINLAND + ". You then have to pay the rest of the first year within 60 days of your offer")
call("jyvaskyla-nylund", "Ali & Tuija Nylund Foundation Scholarship", "University of Jyväskylä and the Ali & Tuija Nylund Foundation", "https://jyu.fi/en/study-with-us/scholarships-tuition-fees",
     host=["FI"], levels=["master"], at="University of Jyväskylä", closes=None, varies=True, covers=["living"], amount=(800, 800, "EUR", "per_month"),
     says={"name": "Nylund scholarships for the 2027 admission round", "amount": "The scholarship amount is 800 euros/month",
           "eligibility": "The scholarship is available to female applicants admitted to an international Master's degree programme at the University of Jyväskylä"},
     note="It pays living costs for two years, not tuition. Apply for a master's in January, and the university writes to those who can ask for it in spring", only="women from low and lower middle income countries", personal=True)
# ---------- Italy, France ----------
call("bocconi-graduate-merit", "Bocconi Graduate Merit Awards", "Bocconi University",
     "https://www.unibocconi.it/en/applying-bocconi/master-science-and-ma-programs/funding/bocconi-graduate-merit-awards-ay-2027-28", host=["IT"], levels=["master"],
     also=["https://www.unibocconi.it/en/applying-bocconi/master-science-and-ma-programs/application-and-admissions/admissions"], fields=["business_law", "social_sciences", "ict"], category="fee_waiver",
     how="automatic", covers=["tuition"], closes="II round 30 October 2026 - 26 January 2027",
     says={"name": "Bocconi Graduate merit Awards a.y. 2027-28", "amount": "The Merit Award includes a full tuition and fees waiver", "eligibility": "A separate application will not be required"},
     note="It's decided from your application for a place. Two later rounds close on 11 March and 29 April, but most awards go in the earlier ones")
call("ip-paris-phd-track", "PhD Track excellence scholarships", "Institut Polytechnique de Paris", "https://www.ip-paris.fr/en/education/useful-information/scholarships",
     also=["https://www.ip-paris.fr/en/news/masters-and-phd-tracks-your-guide-2027-admissions"], host=["FR"], levels=["master", "phd"], fields=["engineering", "ict", "natural_sciences"], how="automatic",
     covers=["living"], amount=(10000, 10000, "EUR", "per_year"), closes="PhD Track: single session through January 14, 2027",
     says={"name": "awards excellence scholarships each year to PhD Track students", "amount": "including a Master's excellence scholarship (€10,000/year)",
           "eligibility": "No additional steps are required when applying to the PhD Track program"},
     note="A master's and a PhD in one, taught in English. Everyone admitted pays about €243 a year in fees during the master's years, and some also get their PhD funded", only="the five-year PhD Track, which starts after a bachelor's degree")
# ---------- Hungary, Belgium, the Netherlands, Germany ----------
call("stipendium-hungaricum-2027", "Stipendium Hungaricum 2027/2028", "Government of Hungary (Tempus Public Foundation)",
     "https://apply.stipendiumhungaricum.hu/news/new/142-application-deadline-extended-1-february-2027-important-updates-applicants", host=["HU"],
     levels=["bachelor", "master", "phd"], kind="government", who="hungary", full=True, covers=["tuition", "stipend", "housing", "insurance"],
     closes="has been extended to 1 February 2027, 2 p.m.", apply_url="https://apply.stipendiumhungaricum.hu/",
     says={"name": "future Stipendium Hungaricum applicants"}, how="nomination", same=["stipendiumhungaricum/*", "flagship/stipendium-hungaricum"],
     note="Also needs a nomination from the student's own government (its sending partner), which can close earlier")
call("vliruos-icp-connect", "VLIR-UOS ICP Connect Scholarships", "VLIR-UOS (Flemish universities, funded by Belgium)",
     "https://www.vliruos.be/get-funded/calls/icp-connect-2027-2028", host=["BE"], levels=["bachelor", "master"], fields=["agriculture", "engineering", "health", "natural_sciences", "social_sciences"], kind="government", full=True,
     covers=["tuition", "stipend", "travel", "insurance"], also=["https://www.vliruos.be/icp-connect-scholarship-country-list"],
     who=("between", "Country List Sub-Saharan Africa", "$"), closes="Submission Deadline 28 February 2027",
     says={"name": "ICP Connect 2027-2028", "amount": "We are offering full scholarships for 12 programmes",
           "eligibility": "must hold the nationality of one of the eligible countries listed below"},
     note="Each of the 12 programmes sets its own closing date, some as early as 1 February 2027; only one application a year", only="the 12 programmes on its list, such as food technology, road safety and development studies", age=35)
call("kuleuven-master-mind", "Master Mind Scholarship at KU Leuven", "Flemish Government and KU Leuven",
     "https://www.kuleuven.be/scholarships/year/2027-2028/master-mind-scholarship", at="KU Leuven", host=["BE"], levels=["master"], without=["RU"],
     closes="Deadline 15 January 2027, 23.59 CET",
     says={"name": "The Master Mind Scholarship", "eligibility": "All nationalities are eligible, with the exception of Russian nationals"},
     note="The same application is also considered for the KU Leuven Scholarship for Africa and the Inspiring the Outstanding Scholarship")
call("kuleuven-science-at-leuven", "Science@Leuven Scholarship", "KU Leuven Faculty of Science",
     "https://www.kuleuven.be/scholarships/year/2027-2028/science-leuven-scholarship", at="KU Leuven", host=["BE"], levels=["master"], fields=["natural_sciences", "ict"],
     amount=(12000, 12000, "EUR", "per_year"), covers=["stipend", "tuition"], closes="Application deadline 15 February 2027",
     says={"name": "The Science@Leuven Scholarship", "amount": "An allowance of €12,000 per academic year for a maximum of two consecutive years",
           "eligibility": "open to students of all nationalities except Belgian nationals"}, only="master's programmes at its Faculty of Science")
call("radboud-scholarship", "Radboud Scholarship Programme", "Radboud University", "https://www.ru.nl/en/education/scholarships/radboud-scholarship-programme",
     host=["NL"], levels=["master"], category="fee_waiver", covers=["tuition", "visa", "insurance"], closes="31 January 2027 23:59 CET",
     says={"name": "Radboud Scholarship Programme", "amount": "For 2027/2028, a maximum of 32 Radboud Scholarships are available"})
call("twente-scholarship", "University of Twente Scholarship", "University of Twente", "https://www.utwente.nl/en/education/scholarship-finder/university-of-twente-scholarship/",
     host=["NL"], levels=["master"], amount=(3000, 22000, "EUR", "per_year"), closes="Application deadline 1 April 2027",
     says={"name": "University of Twente Scholarship (UTS)", "amount": "€ 3,000 - € 22,000 for one year"})
call("twente-itc-excellence", "ITC Excellence Scholarship Programme", "University of Twente, Faculty of Geo-Information Science and Earth Observation",
     "https://www.utwente.nl/en/education/scholarship-finder/itc-excellence-scholarship-programme", at="University of Twente", host=["NL"], levels=["master"], fields=["natural_sciences", "ict", "engineering"],
     who=("between", "Countries eligible for this scholarship", "Application deadline"), amount=(25000, 25000, "EUR", "total"), covers=["stipend", "tuition"],
     closes="Application deadline 1 March 2027",
     says={"name": "ITC Excellence Scholarship Programme", "amount": "The ITC Excellence Scholarship provides €25,000 in financial support towards your studies"},
     note="The student still pays 17,500 euros over the two years", only="master's programmes in geo-information and earth observation")
call("groningen-nl-scholarship", "NL Scholarship at the University of Groningen", "Dutch Ministry of Education and the University of Groningen",
     "https://www.rug.nl/education/master/international-students/financial-matters/holland-scholarship/?lang=en", at="University of Groningen", host=["NL"], levels=["master"],
     amount=(5000, 5000, "EUR", "total"), closes="The deadline for the 2027–2028 academic year is 1 February 2027",
     says={"name": "NL Scholarship", "amount": "The scholarship amounts to €5,000 and is awarded for one academic year only"})
call("boell-foundation", "Heinrich Böll Foundation Scholarships", "Heinrich Böll Foundation", "https://www.boell.de/en/scholarships", host=["DE"], levels=["phd"],
     kind="foundation", opens="2027-01-15", closes="The online application portal opens on January 15, 2027, and closes on March 1, 2027",
     covers=["stipend"], says={}, note="Good German is needed", same=["daad/a-10000113", "daad/a-10000124"])
call("vu-fellowship", "VU Fellowship Programme (VUFP)", "Vrije Universiteit Amsterdam",
     "https://vu.nl/en/education/more-about/incoming-master-scholarships", host=["NL"], levels=["master"], category="fee_waiver", covers=["tuition"],
     closes="Deadline VUFP application: 1 February 2027",
     says={"name": "VU Fellowship Programme (VUFP)", "amount": "is a merit-based tuition fee waiver", "eligibility": "you are not eligible for the lower tuition fee"},
     note="For very high grades (a Dutch 8 or its equivalent), once the university has offered you a place")
# ---------- Canada ----------
call("york-presidents-international", "President's International Scholarship of Excellence", "York University",
     "https://futurestudents.yorku.ca/financing-your-degree/international-scholarships", host=["CA"], levels=["bachelor"],
     closes="Student Application Deadline: January 27, 2027", says={"name": "President's International Scholarship of Excellence"})
call("laval-citizens-of-the-world", "Citizens of the World Scholarships", "Université Laval",
     "https://www.ulaval.ca/en/student-zone/student-awards-and-financial-aid/scholarships/citizens-of-the-world-scholarships-excellence-and-commitment-components",
     host=["CA"], levels=["master", "phd"], amount=(20000, 30000, "CAD", "total"), closes="Deadline: January 15, 2027",
     says={"name": "Citizens of the World scholarships", "amount": "Total value of $20,000 ($5,000 per semester, up to four semesters)"},
     note="For research degrees with a thesis. Laval teaches most of its courses in French", taught="French", only="research degrees with a thesis, most of them taught in French")
call("ubc-international-entrance", "International Major Entrance Scholarship", "University of British Columbia",
     "https://you.ubc.ca/financial-planning/scholarships-awards-international-students/international-entrance-scholarships/", host=["CA"], levels=["bachelor"],
     also=["https://you.ubc.ca/applying-ubc/dates-deadlines/"], covers=["tuition"], closes="January 15, 2027 (11:59PM PCT) Applications due", how="automatic",
     says={"name": "International Major Entrance Scholarships (IMES) are awarded to exceptional international students",
           "eligibility": "If you are an international student applying to UBC, you will automatically be considered for our entrance awards"},
     note="Decided from your application for a place: apply to UBC by the closing date")
call("tmu-international-leadership", "International Student Leadership Award", "Toronto Metropolitan University",
     "https://www.torontomu.ca/international/admissions/paying-for-your-education/scholarships-awards/", host=["CA"], levels=["bachelor"],
     amount=(10000, 10000, "CAD", "total"), closes="until the deadline to apply, February 16, 2027",
     says={"name": "International Student Leadership Award (ISLA)", "amount": "up to 53 $10,000"})
call("carleton-prestige", "Prestige Scholarships", "Carleton University", "https://carleton.ca/awards/scholarships/prestige/", host=["CA"], levels=["bachelor"],
     covers=["tuition"], closes="Application deadline: March 1, 2027",
     says={"name": "Prestige Scholarships", "amount": "Awards range from $20,000 to full tuition and are renewable for up to four years of undergraduate study",
           "eligibility": "Can international Students apply? Yes"}, note="For an admission average of 90% or more, with leadership in your school or community")
call("guelph-presidents-international", "Dr. Franco J. Vaccarino President's Scholarship for international students", "University of Guelph",
     "https://www.uoguelph.ca/admission/undergraduate/international/funding", host=["CA"], levels=["bachelor"], amount=(42500, 42500, "CAD", "total"),
     closes="Applications are due March 8, 2027",
     says={"name": "Dr. Franco J. Vaccarino President’s Scholarship: $42,500 CAD", "amount": "$42,500 CAD",
           "eligibility": "2 awards for top international fee-paying students entering U of G"})
call("waterloo-imae", "International Master's Award of Excellence", "University of Waterloo",
     "https://uwaterloo.ca/future-graduate-students/funding/funding-research-based-graduate-programs", host=["CA"], levels=["master"], closes=None, how="automatic",
     amount=(2500, 2500, "CAD", "per_semester"), also=["https://uwaterloo.ca/engineering/graduate-students/funding-scholarships-and-awards/international-students-funding"],
     says={"name": "International Master’s Award of Excellence (IMAE)", "amount": "Valued at $2,500 / term for max. 5 terms",
           "eligibility": "International students in full-time research-based master’s programs may be awarded an International Master’s Award of Excellence"},
     note="For master's degrees with a thesis or research paper. Decided from your application for a place", only="master's programmes with a thesis or a research paper")
call("waterloo-idsa", "International Doctoral Student Award", "University of Waterloo",
     "https://uwaterloo.ca/current-graduate-students/awards-and-funding/international-student-funding", host=["CA"], levels=["phd"], closes=None, how="automatic",
     covers=["tuition"], also=["https://uwaterloo.ca/future-graduate-students/funding/funding-research-based-graduate-programs"],
     says={"name": "International Doctoral Student Award (IDSA)",
           "amount": "approximately the difference between full-time domestic PhD tuition and full-time international PhD tuition",
           "eligibility": "An IDSA will be provided automatically to eligible international students registered full-time in a doctoral program at the University of Waterloo"})
call("concordia-tuition-excellence", "International Tuition Award of Excellence", "Concordia University",
     "https://www.concordia.ca/gradstudies/funding/entrance-awards/international-tuition-award-of-excellence.html", host=["CA"], levels=["phd"], closes=None, how="automatic",
     category="fee_waiver", covers=["tuition"], amount=(47463, 47463, "CAD", "total"),
     says={"name": "International Tuition Award of Excellence", "amount": "Reduces tuition for U.S. and international students. Valued at approximately $47,463",
           "eligibility": "You must be an incoming U.S. or international doctoral student"}, note="Decided from your application for a place")
call("manitoba-igses", "International Graduate Student Entrance Scholarship", "University of Manitoba",
     "http://webapps.cc.umanitoba.ca/gradawards/index.asp?WCI=SearchForm&WCE=browse&keywords=&criteria=any&category=0&citizen=0&tenable=0&byResearch=on&id=3280&letter=I",
     host=["CA"], levels=["master", "phd"], closes=None, how="automatic", covers=["tuition"],
     says={"name": "INTERNATIONAL GRADUATE STUDENT ENTRANCE SCHOLARSHIP (IGSES)",
           "amount": "valued at up to the amount of the international student differential tuition fee",
           "eligibility": "If eligible, students are assessed automatically during the admission process"}, note="For high grades: Manitoba looks at your last 60 credit hours")
call("ubc-international-tuition-award", "International Tuition Award", "University of British Columbia", "https://www.grad.ubc.ca/awards/international-tuition-award",
     host=["CA"], levels=["master", "phd"], closes=None, how="automatic", covers=["tuition"], amount=(3200, 3200, "CAD", "per_year"),
     says={"name": "International Tuition Awards", "amount": "Up to $3,200 per year",
           "eligibility": "registered full-time in research-oriented master’s and doctoral programs at UBC - Vancouver campus"}, note="For research degrees")

call("regina-distinction", "International Student of Distinction Scholarship", "University of Regina",
     "https://www.uregina.ca/ur-international/scholarships.html", host=["CA"], levels=["bachelor"], how="automatic", covers=["housing", "living"], amount=(90000, 90000, "CAD", "total"),
     closes="need to apply and submit all required supporting documents by the following deadlines: Fall Term April 30", year=2027,
     says={"name": "International Student of Distinction Scholarship", "amount": "on-campus housing and a meal plan which is valued at $90,000 over 4 years",
           "eligibility": "Students must have a minimum early conditional or overall final high school average of 90%"},
     note="No separate form: apply for a degree straight from high school with 90% or more. It pays housing and meals, not tuition")
call("regina-entrance", "International Entrance Scholarship", "University of Regina",
     "https://www.uregina.ca/ur-international/scholarships.html", host=["CA"], levels=["bachelor"], closes=None, how="automatic", covers=["tuition"], amount=(12000, 12000, "CAD", "total"),
     says={"name": "International Entrance Scholarship", "amount": "Students will receive $12,000 in tuition credit, distributed over four years",
           "eligibility": "All international students applying to an undergraduate degree program will be automatically considered"}, note="For an admission average of 83% or higher")
call("trent-international-entrance", "Trent International Entrance Scholarships", "Trent University",
     "https://www.trentu.ca/international/discover-trent/tuition-scholarships/scholarships", host=["CA"], levels=["bachelor"], closes=None, how="automatic", covers=["tuition"],
     amount=(2500, 5500, "CAD", "per_year"),
     says={"name": "International Entrance Scholarships", "amount": "which range in value from $2,500 to $5,500",
           "eligibility": "All international undergraduate students applying to Trent are automatically assessed"}, note="For a high school average of 80% or higher, renewed each year you keep 80%")
call("lakehead-international-entrance", "International Undergraduate Entrance Scholarships", "Lakehead University", "https://www.lakeheadu.ca/international/future/scholarships-awards",
     host=["CA"], levels=["bachelor"], closes=None, how="automatic", covers=["tuition"], amount=(6000, 40000, "CAD", "total"),
     says={"name": "International Undergraduate Entrance Scholarships 2027-2028", "amount": "$40,000 ($10,000 x 4 years)",
           "eligibility": "Non-Canadian citizens who are entering Lakehead University from a high school, or who are transferring from an international college or university, will be considered"},
     note="There's no form. CA$40,000 over four years for an average of 90% or more, CA$30,000 from 80%, and CA$6,000 once from 75%")
call("mount-allison-entrance", "Entrance scholarships", "Mount Allison University", "https://mta.ca/costs-financial-aid/scholarships-and-awards-first-year-students", host=["CA"], levels=["bachelor"],
     how="automatic", covers=["tuition"], amount=(4000, 20000, "CAD", "total"), year=2027,
     closes="To be considered for entrance scholarships, your application for admission and scholarships must be submitted by March 1",
     says={"name": "Entrance scholarships", "amount": "Ranging from $4,000-$20,000 ($1,000-$5,000 a year)",
           "eligibility": "All entering students who have a calculated admission average of 80% and above will automatically be considered for entrance scholarships"},
     note="For an average of 80% or more. Apply for your place and for scholarships together, by the closing date")
call("viu-international-entrance", "International Student Entrance Scholarship", "Vancouver Island University", "https://services.viu.ca/financial-aid-awards/viu-entrance-awards",
     host=["CA"], levels=["bachelor"], covers=["tuition"], amount=(5000, 5000, "CAD", "total"), closes="Entrance award applications will be open until 11:59 pm on February 28, 2027",
     says={"name": "International Student Entrance Scholarship", "amount": "$5,000 each | 20 available", "eligibility": "Available to first year students in any undergraduate program at VIU"},
     note="Apply to the university first: the form asks for the student number it gives you")
call("ontario-tech-global-leadership", "Global Leadership Award", "Ontario Tech University",
     "https://safa.ontariotechu.ca/awards-bursaries-and-scholarships/undergraduate-student-finances/scholarships/scholarships-and-awards-for-international-students.php",
     also=["https://safa.ontariotechu.ca/awards-bursaries-and-scholarships/undergraduate-student-finances/scholarships/application-based-scholarships/index.php"], host=["CA"], levels=["bachelor"],
     closes=None, varies=True, covers=["tuition", "living"], amount=(120000, 120000, "CAD", "total"),
     says={"name": "Global Leadership Award (GLA)", "amount": "Valued at $120,000 CAD ($30,000 CAD a year for four years)", "eligibility": "the GLA recognizes international secondary school applicants with strong academic and leadership abilities"},
     note="It usually closes in February. The form and the date are in the applicant portal you get when you apply for a place", only="students still in secondary school, or just finishing it, outside Canada")
call("ontario-tech-international-merit", "International Merit Awards", "Ontario Tech University",
     "https://safa.ontariotechu.ca/awards-bursaries-and-scholarships/undergraduate-student-finances/scholarships/scholarships-and-awards-for-international-students.php", host=["CA"], levels=["bachelor"],
     closes=None, how="unknown", covers=["tuition"], amount=(20000, 20000, "CAD", "total"),
     says={"name": "International Merit Awards", "amount": "International Merit Awards are valued at $20,000 CAD over four years ($5,000 Canadian per year)",
           "eligibility": "If you are an international student entering an undergraduate program at the university on a study permit, you may be eligible"})
call("ontario-tech-emergency", "International Emergency Bursary", "Ontario Tech University",
     "https://safa.ontariotechu.ca/awards-bursaries-and-scholarships/undergraduate-student-finances/scholarships/scholarships-and-awards-for-international-students.php", host=["CA"], levels=["bachelor", "master", "phd"],
     category="bursary", closes="Deadline: February 11, 2027", covers=["tuition"], amount=(20000, 20000, "CAD", "per_year"),
     says={"name": "International Emergency Bursary for the 2027-2028 academic year", "amount": "There are 10 International Emergency bursaries valued at $20,000 CAD each",
           "eligibility": "This bursary has been created for international students transferring to Canada due to war or environmental catastrophe"},
     note="The university decides which emergencies count. It can be renewed for up to four years", only="students moving to Canada because of war or an environmental disaster", personal=True)
call("laurier-entrance", "President's Gold entrance scholarship", "Wilfrid Laurier University", "https://www.wlu.ca/future-students/undergraduate/applicants/international/tuition-and-finances.html",
     host=["CA"], levels=["bachelor"], closes=None, how="automatic", covers=["tuition"], amount=(6000, 6000, "CAD", "per_year"),
     says={"name": "The President's Gold entrance scholarship", "amount": "is worth $6,000 CAD per year for international students",
           "eligibility": "You are automatically assessed for an entrance scholarship when you apply to Laurier"}, note="There's no form: it's decided from your admission average")
# universities and departments that pay every student they take on for research: no extra form
THESIS = "For programmes with a thesis only, and there's no extra form. Each programme has its own closing date, many in January: check yours first"
call("calgary-guaranteed-funding", "Guaranteed funding for thesis master's and PhD students", "University of Calgary", "https://grad.ucalgary.ca/awards-and-funding/funding-TB-students",
     host=["CA"], levels=["master", "phd"], category="fellowship", closes=None, varies=True, how="automatic", covers=["living", "tuition"], amount=(25455, 33205, "CAD", "per_year"),
     says={"name": "Minimum guaranteed funding", "amount": "MA or MSc thesis-based students will receive a minimum funding package of $23,676 for domestic students and $25,455 for international students",
           "eligibility": "These annual amounts are guaranteed for the first four years of a PhD program and the first two years of an MA or MSc thesis-based program"}, note=THESIS, only="programmes with a thesis")
call("ubc-phd-minimum", "Minimum funding for every PhD student", "The University of British Columbia", "https://www.grad.ubc.ca/awards/minimum-funding-policy-phd-students",
     host=["CA"], levels=["phd"], category="fellowship", closes=None, varies=True, how="automatic", covers=["living", "tuition"], amount=(40000, 40000, "CAD", "per_year"),
     says={"name": "Minimum Funding Policy for PhD Students", "amount": "must be provided with a minimum funding package equal to $40,000 for each of the first four years of their PhD",
           "eligibility": "The increase in minimum PhD funding applies to both domestic and international students"}, note="There's no extra form. Each programme has its own closing date: check yours first")
call("dalhousie-research-excellence", "Dalhousie Research Excellence Scholarship (DRES)", "Dalhousie University",
     "https://www.dal.ca/faculty/gradstudies/finance-your-studies/scholarships-bursaries/research-excellence-scholarship.html", host=["CA"], levels=["phd"], covers=["living", "tuition"],
     amount=(35000, 35000, "CAD", "per_year"), opens="2026-12-10", closes="Round two – opens December 10, 2026 – submissions due January 31, 2027",
     says={"name": "Dalhousie Research Excellence Scholarship (DRES)", "amount": "This scholarship is valued at $35,000 per year for up to four years", "eligibility": "Available to: Canadian and international students"},
     note="It has its own form, as well as your application for a place")
call("dalhousie-masters-research", "Dalhousie Master's Research Scholarship", "Dalhousie University",
     "https://www.dal.ca/faculty/gradstudies/finance-your-studies/scholarships-bursaries/masters-research-scholarship.html", host=["CA"], levels=["master"], covers=["living", "tuition"],
     amount=(20000, 20000, "CAD", "total"), opens="2027-01-05", closes="Round two – opens January 5, 2027 – submissions due February 28, 2027",
     says={"name": "Dalhousie Master's Research Scholarship", "amount": "$20,000 for one year", "eligibility": "Canadian or international students"},
     note="For master's programmes with a thesis. It has its own form, as well as your application for a place", only="programmes with a thesis")
call("windsor-entrance", "Graduate Entrance Scholarships", "University of Windsor", "https://www.uwindsor.ca/graduate-studies/456/scholarships-and-awards", host=["CA"], levels=["master", "phd"],
     closes=None, varies=True, how="automatic", covers=["tuition"], amount=(7500, 30000, "CAD", "total"),
     says={"name": "Graduate Entrance Scholarships", "amount": "Master’s Research Entrance Award $ 7,500 $2,500 X 3 Terms",
           "eligibility": "both Canadian and International full-time applicants to research-based programs with an admission average of at least 80%"},
     note="For research programmes only: the MBA, the MEng and other coursework master's aren't included. There's no extra form", only="research programmes, not coursework ones such as the MBA")
call("tmu-bridging-divides", "Bridging Divides Graduate Student Stipend", "Toronto Metropolitan University", "https://www.torontomu.ca/global-migration-institute/opportunities/scholarships/",
     host=["CA"], levels=["master"], fields=["social_sciences"], covers=["living", "tuition"], amount=(35000, 35000, "CAD", "per_year"), closes="Master's applications: April 1, 2027",
     says={"name": "Bridging Divides Graduate Student Stipend", "amount": "Up to $35,000 per year for both domestic and international students",
           "eligibility": "Available to prospective first-year students and existing students entering their second year of a Master's program"},
     note="Your research has to be about migration, and you apply to a master's there first", only="research about migration")
call("queens-ece-masc", "Funding for every MASc student in electrical and computer engineering", "Queen's University at Kingston", "https://smithengineering.queensu.ca/ece/graduate/masc.html",
     host=["CA"], levels=["master"], fields=["engineering", "ict"], category="fellowship", how="automatic", covers=["living", "tuition"], amount=(34704, 34704, "CAD", "per_year"),
     closes="Application due: January 31 (international)", year=2027,
     says={"name": "Master of Applied Science (MASc) in Electrical and Computer Engineering", "amount": "for international MASc students is $34,704 per year, up to two years"},
     note="There's no extra form. Write to a professor whose work fits yours before you apply", only="the MASc in electrical and computer engineering")
call("queens-chemistry", "Funding for every master's and PhD student in chemistry", "Queen's University at Kingston", "https://www.chem.queensu.ca/graduate/financial-support",
     host=["CA"], levels=["master", "phd"], fields=["natural_sciences"], category="fellowship", closes=None, varies=True, how="automatic", covers=["living", "tuition"], amount=(29530, 30652, "CAD", "per_year"),
     says={"name": "Financial Support", "amount": "guaranteed annual minimum stipend is $29,530 for Master's and $30,652 for PhD",
           "eligibility": "The minimum stipend is guaranteed for all full-time graduate students, both domestic and international"}, note="There's no extra form. Check the programme's own closing date first", only="degrees in chemistry")
call("western-epidemiology", "Funding for every MSc student in epidemiology and biostatistics", "Western University", "https://www.schulich.uwo.ca/epibio/graduate/student_finances.html",
     host=["CA"], levels=["master"], fields=["health"], category="fellowship", closes=None, varies=True, how="automatic", covers=["living", "tuition"], amount=(22800, 22800, "CAD", "per_year"),
     says={"name": "Epidemiology and Biostatistics", "amount": "The minimum guaranteed base funding for full-time, international MSc students is"}, note="There's no extra form. Check the programme's own closing date first", only="the MSc in epidemiology and biostatistics")
call("waterloo-environment", "Funding for international research master's students in Environment", "University of Waterloo", "https://uwaterloo.ca/environment/funding-international-research-masters-students",
     host=["CA"], levels=["master"], fields=["natural_sciences", "social_sciences"], category="fellowship", closes=None, varies=True, how="automatic", covers=["living", "tuition"],
     amount=(22500, 22500, "CAD", "total"),
     says={"name": "Funding for international research master's students", "amount": "are guaranteed a funding offer of $22,500 over the course of their program",
           "eligibility": "Open to international students (those studying in Canada on a study permit)"},
     note="For geography, planning and sustainability master's with a thesis. Write to a possible supervisor before you apply", only="research master's in geography, planning and sustainability")
call("saskatchewan-chemistry", "Funding for every master's and PhD student in chemistry", "University of Saskatchewan", "https://grad.usask.ca/programs/chemistry.php", host=["CA"], levels=["master", "phd"],
     fields=["natural_sciences"], category="fellowship", closes=None, varies=True, how="automatic", covers=["living", "tuition"], amount=(26500, 28500, "CAD", "per_year"),
     says={"name": "Chemistry", "amount": "In 2026/2027 M.Sc. students will receive a minimum of $26,500 and Ph.D. students will receive a minimum of $28,500",
           "eligibility": "All eligible students will be guaranteed a stipend"}, note="There's no extra form. Check the programme's own closing date first", only="degrees in chemistry")
call("sfu-biological-sciences", "Funding for every MSc and PhD student in biological sciences", "Simon Fraser University", "https://www.sfu.ca/biology/graduate/current/financial/funding-policy.html",
     host=["CA"], levels=["master", "phd"], fields=["natural_sciences"], category="fellowship", closes=None, varies=True, how="automatic", covers=["living", "tuition"], amount=(31300, 34800, "CAD", "per_year"),
     says={"name": "BISC Graduate Student Funding Policy", "amount": "Students in the MSc and MPM programs will receive guaranteed minimum funding in the amount of $31,300 per year",
           "eligibility": "Students in the PhD program will receive guaranteed minimum funding"}, note="There's no extra form. Write to a professor whose work fits yours, and check the programme's closing date first", only="degrees in biological sciences")
call("sfu-molecular-biology", "Funding for every MSc and PhD student in molecular biology and biochemistry", "Simon Fraser University", "https://www.sfu.ca/mbb/graduate/current/financial-aid.html",
     host=["CA"], levels=["master", "phd"], fields=["natural_sciences"], category="fellowship", closes=None, varies=True, how="automatic", covers=["living", "tuition"], amount=(28500, 30500, "CAD", "per_year"),
     says={"name": "Graduate Student Stipend", "amount": "Effective Fall 2026 the minimum stipend is $28,500 for MSc students and $30,500",
           "eligibility": "Students accepted into the MBB graduate program are guaranteed financial support"}, note="There's no extra form. A professor has to agree to supervise you: write to one before you apply", only="degrees in molecular biology and biochemistry")
call("sfu-environmental-science", "Funding for every research master's and PhD student in environmental science", "Simon Fraser University",
     "http://www.sfu.ca/evsc/currentstudents/current-graduates/evsc-funding-policy-for-graduate-students.html", host=["CA"], levels=["master", "phd"], fields=["natural_sciences"], category="fellowship",
     closes=None, varies=True, how="automatic", covers=["living", "tuition"], amount=(27000, 30000, "CAD", "per_year"),
     says={"name": "EVSC Funding Policy for Graduate Students", "amount": "program will receive guaranteed minimum funding in the amount of $27,000",
           "eligibility": "Students in the PhD program will receive guaranteed minimum funding in the amount of $30,000"}, note="There's no extra form. Write to a professor whose work fits yours, and check the programme's closing date first", only="research degrees in environmental science")
call("mcmaster-psychology", "Funding for every MSc and PhD student in psychology, neuroscience and behaviour", "McMaster University",
     "https://wikis.mcmaster.ca/mediawiki/pnbgraduatehandbook/index.php/Financial_Support", host=["CA"], levels=["master", "phd"], fields=["natural_sciences", "social_sciences", "health"], category="fellowship",
     closes=None, varies=True, how="automatic", covers=["living", "tuition"], amount=(20127, 25254, "CAD", "per_year"),
     says={"name": "Financial Support", "amount": "The minimum stipend for 2026-2027 is $20,127 for MSc and $25,254 for PhD students",
           "eligibility": "all applicants are automatically considered for financial support within the Department"}, note="There's no extra form. Check the programme's own closing date first", only="degrees in psychology, neuroscience and behaviour")
call("mcmaster-biology", "Funding for every MSc and PhD student in biology", "McMaster University", "https://biology.mcmaster.ca/graduate/grad-guide/", host=["CA"], levels=["master", "phd"], fields=["natural_sciences"],
     category="fellowship", how="automatic", covers=["living", "tuition"], amount=(28797, 31387, "CAD", "per_year"),
     closes="International Students: September Term Entry ONLY: Application deadline for September 2027 applications is January 31st, 2027",
     says={"name": "Department Of Biology", "amount": "in 2026-2027 is at least $28,797 and for a Ph.D. student $31,387",
           "eligibility": "Additional funding is provided for international students due to higher tuition fees"},
     note="There's no extra form, but the department takes only one to three international students a year: write to a possible supervisor first", only="degrees in biology")
call("victoria-physics", "Funding for every master's and PhD student in physics and astronomy", "University of Victoria", "https://www.uvic.ca/science/physics/current/doctorate/financial/index.php",
     host=["CA"], levels=["master", "phd"], fields=["natural_sciences"], category="fellowship", closes=None, varies=True, how="automatic", covers=["living", "tuition"],
     says={"name": "Financial support", "amount": "International students within the guaranteed minimum funding limits receive an additional $1,740 award per year",
           "eligibility": "All students who are admitted to a graduate program in the Department of Physics and Astronomy have access to a funding package"},
     note="There's no extra form. Check the programme's own closing date first", only="degrees in physics and astronomy")
# ---------- the United States ----------
call("wesleyan-african-scholars", "Wesleyan African Scholars Program", "Wesleyan University", "https://www.wesleyan.edu/admission/informationfor/international.html",
     host=["US"], levels=["bachelor"], who="africa", full=True, covers=["tuition", "stipend"], closes="Regular Decision – January 15, 2027", how="automatic",
     says={"name": "Wesleyan African Scholars Program", "amount": "full scholarships for four years of undergraduate study",
           "eligibility": "Financial aid applicants who are citizens or permanent residents of any of Africa’s 54 countries will be considered"},
     note="No separate form: apply for a place and ask for financial aid by the closing date")
call("wesleyan-freeman-asian", "Wesleyan Freeman Asian Scholarship Program", "Wesleyan University", "https://www.wesleyan.edu/admission/informationfor/international.html",
     host=["US"], levels=["bachelor"], who=["CN", "HK", "ID", "JP", "MY", "PH", "SG", "KR", "TW", "TH", "VN"], full=True, covers=["tuition", "stipend"],
     closes="Regular Decision – January 15, 2027", how="automatic",
     says={"name": "Wesleyan Freeman Asian Scholarship Program", "amount": "full scholarships for four years of undergraduate study",
           "eligibility": "citizens or permanent residents of China, Hong Kong, Indonesia, Japan, Malaysia, the Philippines, Singapore, South Korea, Taiwan, Thailand, and Vietnam"},
     note="No separate form: apply for a place and ask for financial aid by the closing date")
# colleges that meet all the need a student can show, whatever their citizenship: the aid is asked for with the application
NEED = "It isn't a full scholarship for everyone: the college works out what your family can pay and covers the rest. Ask for aid when you apply, not after"
call("colgate-need", "Need-based aid for international students", "Colgate University", "https://www.colgate.edu/admission-aid/apply/international-applicants",
     host=["US"], levels=["bachelor"], category="grant", covers=["tuition", "housing", "living"], closes="Regular Decision Application Deadline: Jan. 15", year=2027,
     says={"name": "International Applicants", "amount": "Colgate meets 100% of demonstrated financial need for every admitted student, including those who would require a full financial package",
           "eligibility": "To be considered for financial aid, international applicants must submit the CSS Profile by the application deadline"}, note=NEED)
call("denison-need", "Need-based aid for international students", "Denison University", "https://denison.edu/campus/admission/international-applicant-financial-aid",
     host=["US"], levels=["bachelor"], category="grant", covers=["tuition", "housing", "living"], closes="Regular Decision: January 15", year=2027,
     says={"name": "International Applicant Financial Aid", "amount": "We meet 100% of all demonstrated need",
           "eligibility": "international students are eligible for the same"}, note=NEED + ". The aid form is free")
call("lafayette-need", "Need-based aid for international students", "Lafayette College", "https://admissions.lafayette.edu/apply/international-students/",
     host=["US"], levels=["bachelor"], category="grant", covers=["tuition", "housing", "living"], closes="Regular Decision and Early Decision II applications are due by January 15", year=2027,
     says={"name": "International Applicants", "amount": "need of all admitted students, both domestic and international"}, note=NEED)
call("usf-green-and-gold", "Green and Gold Waiver Awards for first-year international students", "University of South Florida",
     "https://www.usf.edu/admissions/international/admission-information/cost-of-attendance/scholarships.aspx", host=["US"], levels=["bachelor"], how="automatic",
     amount=(5000, 11000, "USD", "per_year"), covers=["tuition"], closes="complete the freshman application for Summer or Fall 2027 by January 15, 2027",
     says={"name": "Green and Gold Presidential Waiver Award", "amount": "Green and Gold Presidential Waiver Award: ~$44,000 (up to $11,000 per year)",
           "eligibility": "USF will automatically consider you for competitive, merit-based scholarships"}, note="No separate form, but your whole application has to be in by the closing date")
call("ndsu-international", "International Student Scholarship", "North Dakota State University", "https://www.ndsu.edu/international/apply/scholarships", host=["US"], levels=["bachelor"], how="automatic",
     covers=["tuition"], amount=(8000, 12000, "USD", "total"), closes="You must be admitted to NDSU by July 1 (for August start)", year=2027,
     says={"name": "International Student Scholarship", "amount": "3.5 - 4.0 U.S. cGPA equivalent $12,000 ($1,500/semester)", "eligibility": "No special application is necessary to receive these guaranteed awards"},
     note="There's no form. It's guaranteed for grades worth 3.0 or more out of 4.0, but you must have your offer by 1 July, so apply well before")
DOCTORAL = "Each programme has its own closing date, most of them between 1 December and mid-January: check yours first"
call("yale-phd-funding", "PhD funding for every student", "Yale University", "https://gsas.yale.edu/graduate-financial-support-fellowships/funding-phd-students",
     host=["US"], levels=["phd"], category="fellowship", full=True, covers=["tuition", "stipend", "insurance"], closes=None, varies=True, how="automatic",
     says={"name": "PhD Student Funding", "amount": "Every PhD student receives a fellowship for the full cost of tuition, a stipend for living expenses, and paid health coverage"}, note=DOCTORAL)
call("duke-phd-funding", "PhD financial support", "Duke University", "https://gradschool.duke.edu/financial-support/phd-financial-support/",
     host=["US"], levels=["phd"], category="fellowship", full=True, covers=["tuition", "stipend", "insurance"], closes=None, varies=True, how="automatic",
     says={"name": "Ph.D. financial support",
           "amount": "This support includes four main components: a stipend, tuition coverage, fees coverage, and coverage of health insurance premiums"}, note=DOCTORAL)
call("notre-dame-phd-funding", "Doctoral tuition scholarships", "University of Notre Dame", "https://graduateschool.nd.edu/funding/",
     host=["US"], levels=["phd"], category="fee_waiver", covers=["tuition"], closes=None, varies=True, how="automatic",
     says={"name": "Tuition Scholarship", "amount": "Almost 100% of doctoral students in the Graduate School receive full-tuition scholarships"}, note=DOCTORAL)
call("emory-phd-funding", "Laney Graduate School PhD support", "Emory University", "https://gs.emory.edu/admissions/finance_overview.html",
     host=["US"], levels=["phd"], category="fellowship", full=True, covers=["tuition", "stipend", "insurance"], closes=None, varies=True, how="automatic",
     says={"name": "Laney Graduate School", "amount": "Standard tuition scholarships fully cover the cost of tuition",
           "stipend": "eligible PhD students receive an annual stipend of $43,260"}, note=DOCTORAL)
call("oregon-icsp", "International Cultural Service Program", "University of Oregon", "https://isss.uoregon.edu/icsp", host=["US"], levels=["bachelor", "master", "phd"],
     category="fee_waiver", covers=["tuition"], closes="Application Deadline: February 1, 2027",
     says={"name": "International Cultural Service Program (ICSP)", "amount": "a scholarship covering approximately half their tuition",
           "eligibility": "New and continuing international students may apply"}, note="In return, you talk about your home culture in local schools and groups")

# ---------- Africa, Türkiye, Saudi Arabia ----------
call("aims-ai-for-science", "AI for Science master's: Google DeepMind Scholars", "African Institute for Mathematical Sciences (AIMS) South Africa",
     "https://ai.aims.ac.za/", host=["ZA"], levels=["master"], who="africa", fields=["ict", "natural_sciences"], kind="university", at="AIMS South Africa",
     full=True, covers=["tuition", "stipend", "housing"], opens="2027-01-04", closes="11:59 PM SAST on 8 March 2027",
     says={"name": "Google DeepMind Scholars", "amount": "The funding covers full scholarships, equipment and computation costs for students",
           "eligibility": "Applications are open to students from across Africa who are passionate about mathematics, artificial intelligence and machine learning"},
     note="The last cohort of this programme")
call("cmu-africa-mastercard", "Mastercard Foundation Scholars Program at Carnegie Mellon University Africa", "Mastercard Foundation",
     "https://www.africa.engineering.cmu.edu/impact/mastercard-foundation-scholars.html", host=["RW"], levels=["master"], who="africa", fields=["ict", "engineering"],
     kind="foundation", at="Carnegie Mellon University Africa", also=["https://www.africa.engineering.cmu.edu/admissions/how-to-apply/index.html"],
     full=True, covers=["tuition", "living", "travel", "insurance"], closes="January 15: Final application deadline", year=2027,
     says={"name": "Mastercard Foundation Scholars Program",
           "amount": "The scholarship covers application preparation support, orientation, tuition and fees, health insurance, travel and basic living expenses",
           "eligibility": "students must first be admitted to one of CMU-Africa's degree programs"},
     note="Apply to one of its three master's programmes in Kigali with a valid English test")
call("turkiye-scholarships-2027", "Türkiye Scholarships 2027", "Government of Türkiye (YTB)",
     "https://turkiyeburslari.gov.tr/announcements/ytb-islamic-development-bank-isdb-joint-scholarship-program-2027-applicaiton-period-128", host=["TR"],
     levels=["bachelor", "master", "phd"], kind="government", also=["https://turkiyeburslari.gov.tr/calendar"], full=True, covers=["tuition", "stipend", "housing", "insurance", "travel"],
     opens="2027-01-10", closes="Application Dates: 10 January – 20 February 2027",
     says={"name": "Türkiye Scholarships", "amount": "The scholarship covers a monthly stipend, accommodation support, tuition fees, health insurance",
           "eligibility": "General Application Period Application Period January 10 – February 20"}, same=["flagship/turkiye-burslari"])
call("kaust-fellowship", "KAUST Fellowship", "King Abdullah University of Science and Technology (KAUST)",
     "https://admissions.kaust.edu.sa/study/master's-degree", host=["SA"], levels=["master"], fields=["natural_sciences", "engineering", "ict"],
     also=["https://www.kaust.edu.sa/en/study/masters-program"], full=True, covers=["tuition", "stipend", "housing", "insurance", "travel"],
     closes="APPLICATIONS FOR FALL 2027 ADMISSION: 3 JANUARY 2027",
     says={"name": "KAUST Fellowship", "amount": "receive the fully-funded KAUST Fellowship, which covers tuition fees, housing, health insurance, relocation support",
           "eligibility": "all admitted master’s students"}, how="automatic",
     note="No separate form: every admitted master's student gets it, unless another sponsor pays")
call("aub-mastercard-2027", "Mastercard Foundation Scholars Program at the American University of Beirut", "Mastercard Foundation",
     "https://aub.edu.lb/mcf/Pages/Graduate.aspx", host=["LB"], levels=["master"], who="africa", kind="foundation", at="American University of Beirut", full=True,
     closes="The deadline for applications is March 15, 2027",
     says={"name": "Mastercard Foundation Scholars Program", "amount": "Applications for full scholarships for on-campus", "eligibility": "Citizens of countries on the African continent"},
     note="For people of 35 or younger without a master's degree yet; an English test is due by 31 May 2027")
call("ejust-ticad9", "E-JUST TICAD9 African Scholarship for STI", "Egypt-Japan University of Science and Technology (E-JUST)",
     "https://ejust.edu.eg/international-scholarships", host=["EG"], levels=["master", "phd"], who=[c for c in AFRICA if c != "EG"], without=["EG"], kind="university",
     fields=["engineering", "ict", "natural_sciences", "business_law", "arts_humanities"], full=True, covers=["tuition", "housing", "stipend", "insurance", "travel"], closes=None, varies=True,
     says={"name": "E-JUST TICAD9 African Scholarship for STI", "amount": "E-JUST TICAD9 scholarship is a fully funded scholarship that covers",
           "eligibility": "Applicant must be a holder of nationality of a country in Africa except for Egypt"},
     note="20 master's and 22 PhD places for Fall 2027. The page gives no closing date, so apply early")
call("ejust-toyota-tsusho", "Toyota Tsusho Corporation Scholarship at E-JUST", "Toyota Tsusho Corporation",
     "https://ejust.edu.eg/international-scholarships", host=["EG"], levels=["master"], who=[c for c in AFRICA if c != "EG"], without=["EG"], kind="company",
     at="Egypt-Japan University of Science and Technology (E-JUST)", fields=["business_law", "arts_humanities"], full=True, covers=["tuition", "housing", "stipend", "insurance", "travel"], closes=None, varies=True,
     says={"name": "Toyota Tsusho Corporation Scholarship", "amount": "The Toyota Tsusho Corporation Scholarship is a fully funded scholarship that covers",
           "eligibility": "Applicant must be a holder of nationality of a country in Africa except for Egypt"},
     note="4 places at the faculty of international business and humanities for Fall 2027. The page gives no closing date, so apply early")
# ---------- Australia (most of its awards come from the government's own list, src_studyaustralia.py) ----------
call("uts-academic-merit", "UTS Academic Merit International Scholarship", "University of Technology Sydney",
     "https://www.uts.edu.au/for-students/admissions-entry/scholarships/uts-academic-merit-international-scholarship", host=["AU"], levels=["bachelor", "master"], closes=None, how="automatic",
     category="tuition_discount", covers=["tuition"],
     says={"name": "UTS Academic Merit International Scholarship", "amount": "15% of UTS Tuition Fees",
           "eligibility": "UTS Future Learner Recruitment and Admissions will automatically consider all commencing international students applying for an undergraduate or postgraduate coursework program at UTS in Sydney"},
     note="15% off your tuition fees, for courses starting up to spring 2028")

# ---------- worldwide funders ----------
call("jjwbgsp", "Joint Japan/World Bank Graduate Scholarship", "World Bank and the Government of Japan",
     "https://www.worldbank.org/en/programs/scholarships/jj-wbgsp", host=["AU", "FR", "GB", "JP", "NL", "US"], levels=["master"], kind="multilateral",
     fields=["agriculture", "engineering", "health", "natural_sciences", "social_sciences"], full=True,
     also=["https://thedocs.worldbank.org/en/doc/fb18adc82a2cc6746503a520fe18a3f9-0050052026/original/2027-Application-Guidelines-for-DevelopingCountryNationals-W1.pdf",
           "https://www.worldbank.org/en/programs/scholarships/brief/jjwbgsp-participating-programs-2022-2024-application-window-1",
           "https://www.worldbank.org/en/programs/scholarships/brief/jjwbgsp-participating-programs-2022-2024-application-window-2"],
     who=("between", "ANNEX 1: 2027 LIST OF ELIGIBLE COUNTRIES", "ANNEX 2|$"), covers=["tuition", "stipend", "travel", "insurance"], opens="2027-01-18",
     # window 1 (18 January to 26 February) is for eight of the universities, window 2 for the other sixteen
     closes="Window #2 will open from March 29 to May 21, 2027",
     says={"name": "Joint Japan/World Bank Graduate Scholarship Program", "amount": "provides tuition, a monthly living stipend, round-trip airfare, health insurance, and travel allowance",
           "eligibility": "Have at least 3 years of paid development-related employment since earning a bachelor’s degree"},
     note="Needs an admission first, from one of the 44 participating master's programmes", same=["flagship/joint-japan-world-bank"])


# well-known awards whose round for autumn 2027 is over: the page's own words say so. to_sql.py marks them closed until
# the day given, so nobody is told to hurry for one that shut in october
CLOSED = [
    (["flagship/knight-hennessy"], "https://knight-hennessy.stanford.edu/admission", "The KHS application to join the 2027 cohort is now closed", "2027-06-01"),
    (["flagship/lester-b-pearson"], "https://future.utoronto.ca/pearson/", "The deadline to nominate a student is October 9, 2026", "2027-07-01"),
    (["flagship/rhodes"], "https://www.rhodeshouse.ox.ac.uk/scholarships/apply/", "when applications reopen in 2027, for entry to University of Oxford in 2028", "2027-06-01"),
    (["flagship/chevening"], "https://www.chevening.org/scholarship/nigeria/", "Applications are closed Keep an eye on our channels to be the first to know when applications open again", "2027-08-01"),
    (["flagship/commonwealth-masters", "csc/commonwealth-masters-scholarships"], "https://cscuk.fcdo.gov.uk/scholarships/commonwealth-masters-scholarships/",
     "Applications for Commonwealth Master’s Scholarships for the 2027/28 academic year are now closed", "2027-08-01"),
    (["csc/commonwealth-shared-scholarships-applications", "ukuniversities/leeds/43"], "https://cscuk.fcdo.gov.uk/scholarships/commonwealth-shared-scholarships/",
     "Applications for Commonwealth Shared Scholarships for the 2027/28 academic year are now closed", "2027-10-01"),
    (["csc/commonwealth-phd-scholarships-for-least-developed-countries-and-vulnerable-states"], "https://cscuk.fcdo.gov.uk/scholarships/commonwealth-phd-scholarships-for-least-developed-countries-and-fragile-states/",
     "Applications for Commonwealth PhD Scholarships for the 2027/28 academic year are now closed", "2027-08-01"),
]


def words_of(f, url):
    if ".pdf" in url.lower():
        import pdfplumber
        warnings.filterwarnings("ignore")
        with pdfplumber.open(io.BytesIO(f.get(url, binary=True))) as doc:
            return clean(" ".join((p.extract_text() or "") for p in doc.pages[:40])) or ""
    title, text = page(f, url)
    if len(text) < 400:  # a page whose words sit outside its <main>
        text = html_text(f.get(url)) or text
    return f"{title or ''} {text}"


def between(text, a, b):
    i = text.find(a)
    if i < 0:
        return None
    rest = text[i + len(a):]
    m = re.search(b, rest)
    return a + rest[: m.end() if b != "$" and m else len(rest)][:6000]


def hungary():
    """Stipendium Hungaricum is open to each country that has an agreement: the ones its own collector found."""
    codes = set()
    for line in gzip.open(os.path.join(DATA, "stipendiumhungaricum.jsonl.gz"), "rt", encoding="utf-8"):
        codes.update(json.loads(line).get("nationalities") or [])
    return sorted(codes)


def convert(c, text):
    who, named = c["who"], None
    if who == "africa":
        named = AFRICA
    elif who == "hungary":
        named = hungary()
    elif isinstance(who, list):
        named = who
    elif isinstance(who, tuple):
        part = between(text, who[1], who[2])
        named = countries_named(part, home=(c["host"] or [None])[0]) if part else None
        if named and who[0].endswith("+africa"):
            named = sorted(set(named) | set(AFRICA))
        if not named or len(named) < 3:
            return None, [f"who can apply: no list between {who[1]!r} and {who[2]!r}"]
    closing = None
    if c["closes"]:
        words = re.sub(r"(\d) (st|nd|rd|th)\b", r"\1\2", c["closes"])
        words = re.sub(r"\b(Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\. (?=\d)", lambda m: SHORT[m.group(1)[:3]] + " ", words)  # "Jan. 15"
        if c["year"]:
            month = r"(?:January|February|March|April|May|June|July|August|September|October|November|December)"
            words = re.sub(rf"\b(\d{{1,2}} {month})\b(?! \d)", rf"\1 {c['year']}", words) if re.search(rf"\d {month}\b", words) else re.sub(rf"({month} \d{{1,2}})\b", rf"\1, {c['year']}", words)
        found = [parse_date(re.sub(r"(\d)\s*(st|nd|rd|th)\b", r"\1", m.group(0)).replace(",", "")) for m in re.finditer(DATE, words, re.I)]
        found = [d for d in found if d]
        if not found:
            return None, ["no closing date in the quoted sentence"]
        closing = max(found)
        if closing < TODAY.isoformat():
            return None, [f"closed on {closing}"]
    lo, hi, cur, per = c["amount"] or (None, None, None, None)
    evidence = {k: v for k, v in {**c["says"], "deadline": c["closes"]}.items() if v}
    r = record(
        SOURCE, c["ref"], name=c["name"], url=c["url"], apply_url=c["apply_url"], source_url=c["url"], sponsor=c["sponsor"], provider_type=c["kind"], institution=c["at"],
        provider_country=(c["host"] or [None])[0], host_countries=c["host"], levels=c["levels"], fields=c["fields"], nationalities=named or [],
        nationalities_excluded=c["without"], domestic_only=False, intl_eligible=True, category=c["category"], full_funding=c["full"],
        amount_min=lo, amount_max=hi, currency=cur, amount_period=per, amount_note=c["says"].get("amount"), covers=c["covers"],
        opens_on=c["opens"], deadline=closing, deadlines=[{"date": closing, "label": c["closes"]}] if closing else [], rolling=not closing and not c["varies"],
        requirements={k: v for k, v in {"only_for": c["only"], "age_max": c["age"], "personal": c["personal"]}.items() if v},
        application_mode=c["how"], description=c["note"], eligibility=c["says"].get("eligibility"), language="en",
        details={"open_call": True, **({"good_to_know": c["note"]} if c["note"] else {}), **({"taught_in": c["taught"]} if c["taught"] else {})}, evidence=evidence, review_state="reviewed")
    return r, check(r, text)


def main():
    f = Fetcher(delay=1.2)
    records, rejected, dates = [], [], {}
    for c in CALLS:
        try:
            text = " ".join(words_of(f, u) for u in [c["url"], *c["also"]])
        except (Blocked, HTTPError) as e:
            rejected.append({"source_ref": c["ref"], "name": c["name"], "problems": [f"page: {e}"]})
            continue
        r, bad = convert(c, text)
        if bad:
            rejected.append({"source_ref": c["ref"], "name": c["name"], "problems": bad})
        elif c["same"]:  # another source holds the award: only the dates are news
            for where in c["same"]:
                dates[where] = {"opens_on": r["opens_on"], "deadline": r["deadline"], "words": c["closes"], "page": c["url"], "checked": TODAY.isoformat()}
        else:
            records.append(r)
    for refs, url, words, until in CLOSED:
        try:
            said = on_page(words, words_of(f, url))
        except (Blocked, HTTPError) as e:
            said = False
            print("closed calls:", e)
        if said and until > TODAY.isoformat():
            for where in refs:
                dates[where] = {"closed": True, "until": until, "words": words, "page": url, "checked": TODAY.isoformat()}
        else:
            print("closed calls: not marked,", refs[0])
    with open(os.path.join(DATA, "dates.json"), "w", encoding="utf-8") as out:
        json.dump(dates, out, ensure_ascii=False, indent=1, sort_keys=True)
        out.write("\n")
    return write(SOURCE, META, records, rejected), rejected


if __name__ == "__main__":
    main()
