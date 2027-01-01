"""Open calls: scholarships taking applications now, found with a web search and then read on their own official pages
(founder, 28 dec 2026: "keep finding funding and sponsorship for Ivyward's users"). They come from funders and
universities too small, or too scattered, for a collector of their own.

Each call below is a claim, and this file checks it on the official page every time it runs: the page is fetched
politely (robots.txt obeyed), every quote must be on it word for word, and the closing date is read out of the page's own
sentence, never typed in. A call whose page has changed is rejected with the reason, so it's looked at again by a person;
it is never kept on an old promise. Who may apply is the page's own list of countries wherever it prints one.

To add one: open its official page (never a site that copies them), then add a call() with the page's exact words. When
another source already holds the award but not this year's dates, name its records in same=: no second record is made,
and the dates go to data/funding/dates.json, which to_sql.py puts on those records for as long as they're ahead, with
whatever else this page says that the other source left empty (what it pays, who it's for, what comes first).
Usage: python3 -I src_open_calls.py
"""
import gzip
import io
import json
import os
import re
import sys
import warnings
from datetime import date, timedelta
from urllib.parse import urljoin

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import DATA, REGIONS, TODAY, Blocked, Fetcher, HTTPError, check, clean, html_text, on_page, parse_date, read, record, source_files, write
from src_official_pages import DATE, countries_named, page
from to_sql import last_day

SOURCE = "opencalls"
META = {"name": "Open calls (each funder's own page, checked)", "url": "https://tryivyward.com/scholarships", "publisher": "each funder's or university's official page",
        "source_type": "manual", "terms": "facts quoted from each official page; every quote and closing date is confirmed on the live page at each run"}
AFRICA = REGIONS["africa"]
# "low or middle-income country", as the OECD's list of aid recipients has it (its income groups are the World Bank's, July 2026)
# the european union and the three countries that count with it for fees: "non-EU/EEA" on an award's page leaves these out
EEA = "AT BE BG HR CY CZ DK EE FI FR DE GR HU IS IE IT LV LI LT LU MT NL NO PL PT RO SK SI ES SE".split()
LMIC = ("AF BF BI CD CF ER ET GM GW KP LR MG ML MW MZ NE RW SD SL SO SS SY TD UG YE AO BD BJ BO BT CG CI CM DJ EG GH GN HN HT IN KE KG KH KI KM LA LB LS MA MM MR NA NG NI NP PG PK "
        "PS SB SN ST SZ TG TJ TL TN TZ UZ VE VU ZM ZW AL AM AR AZ BA BR BW BY BZ CN CO CU CV DM DO DZ EC FJ FM GA GD GE GQ GT ID IQ IR JM JO KZ LC LK LY MD ME MH MK MN MU MV MX MY PE "
        "PH PY RS SR SV TH TM TO TR TV UA VC VN WS XK ZA").split()
CALLS = []
# the notices of korea's public policy school: each is this address and a number
KDIS = "https://www.kdischool.ac.kr/board.es?mid=a40401000000&bid=0014&act=view"


SHORT = {m[:3]: m for m in ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]}


def call(ref, name, sponsor, url, *, host, levels, closes, says, who="world", fields=("any",), kind="university", category="scholarship",
         full=None, amount=None, covers=(), opens=None, apply_url=None, also=(), without=(), note=None, how="direct", at=None, same=(), year=None, taught=None, varies=False, only=None, age=None, personal=False, course=None, place=None, off=None, pays=None, aid=None):
    """who: "world" (anyone from outside the host country), "africa", a list of country codes, or ("between", a, b): the
    countries the page names between those two phrases. closes: the page's own sentence with the closing date in it, or None
    when awards are made automatically. says: the page's own words for the name, the amount and who it's for. at: the
    university, when the sponsor's name says more than that. same: "source/ref" (or "source/*") of records that already
    hold this award. year: the year this call closes in, when the page's own sentence gives only the day and month, or that day and its
    year when the sentence holds another date too: ("January 15", 2027).
    taught: the language most courses there are in, when it isn't English. varies: each course closes on a date of its own,
    so the award is neither open all year nor over on one day (the note says when most close). only: what it's for when that's
    narrower than a level and a field ("programmes with a thesis"), read after "It's only for". age: the oldest you can be.
    personal: it turns on something about the person that Ivyward doesn't ask (being a woman, having fled a war) and its name
    doesn't show it, so it's in the library for whoever looks for it and never put in everyone's matches. course: the
    subjects of the one course (or few) it pays for, in the words a student would use: it's only offered to someone whose own
    subject is among them, not to everyone in the same broad field. place: the page's own sentence with the last day to apply
    for the place itself, when that comes before the scholarship's own closing date: it's the day a student has to work to,
    and after it the award is only for those who already applied. off: how much of the tuition it takes off, in per cent, when
    the page says it another way than "50%" or "full tuition" ("covers the tuition fee", "about half"): the quote for the
    amount has to say it. pays: for a lower fee that comes with the passport and a place, with nothing to win: what's left to
    pay, read after "You'd pay" ("no tuition"). Only where that's little: every figure in it has to be in a quote. aid: this
    college asks for the CSS Profile, and what a student does while that form is closed (CSS below)."""
    CALLS.append(dict(ref=ref, name=name, sponsor=sponsor, url=url, host=list(host), levels=list(levels), closes=closes, says=says, who=who,
                      fields=list(fields), kind=kind, category=category, full=full, amount=amount, covers=list(covers), opens=opens,
                      apply_url=apply_url, also=list(also), without=list(without), note=note, how=how, same=list(same), year=year, taught=taught, varies=varies, only=only, age=age, personal=personal, course=course, place=place, off=off, pays=pays, aid=aid,
                      at=at or (sponsor if kind == "university" else None)))


# the aid form most us colleges take was switched off after a break-in at the college board (november 2026). as long as its own
# page says so, a student sent to one of those colleges is told, with what that college takes instead. the last date is when
# we stop saying it whatever the page says
CSS = ("https://cssprofile.collegeboard.org/", "We have temporarily disabled the CSS Profile system", "2027-01-20", "Its aid form, the CSS Profile, is closed until about 15 January")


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
call("bristol-think-big", "Think Big Scholarships", "University of Bristol",
     "https://www.bristol.ac.uk/students/support/finances/scholarships/think-big-scholarships/", host=["GB"], levels=["bachelor", "master"], covers=["tuition"],
     closes="Applications close at 1 pm (UK time) on Friday 19 March 2027",
     says={"name": "Think Big Scholarships for international students", "amount": "providing funding towards tuition fees for international students"})
call("sheffield-ferguson-trust", "Allan and Nesta Ferguson Charitable Trust Masters Scholarships", "University of Sheffield and the Allan and Nesta Ferguson Charitable Trust",
     "https://sheffield.ac.uk/international/fees-and-funding/scholarships/postgraduate/ferguson", host=["GB"], levels=["master"], fields=["social_sciences"],
     who=("between", "List of eligible countries", "How to apply|Applicants|Please note"), full=True, amount=(12500, 12500, "GBP", "total"), covers=["tuition", "stipend"],
     closes="must apply by 1pm (UK time) on Tuesday 1 June 2027", at="University of Sheffield",
     only="people who have never studied outside their own country, pay for themselves and hold no other award",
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
     "https://www.lse.ac.uk/study-at-lse/Graduate/fees-and-funding/secure/graduate-support-scheme", host=["GB"], levels=["master"], fields=["social_sciences", "business_law"], amount=(5000, 20000, "GBP", "one_off"), covers=["tuition", "living"],
     closes="the deadline to submit your GFSA is 22 April 2027", says={"name": "Graduate Support Scheme", "amount": "GSS awards range from £5,000 to £20,000, depending on financial need", "eligibility": "help Home and Overseas students applying to taught master’s programmes"},
     note="It tops up money you already have, and doesn't pay for everything. The form opens to you once you've applied for the course")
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
     "https://registryservices.ed.ac.uk/student-funding/postgraduate/international/region/africa/beit-trust", host=["GB"], levels=["master"], who=["MW", "ZM", "ZW"], full=True, covers=["tuition", "stipend", "travel", "insurance"], also=["https://beittrust.org.uk/beit-trust-scholarships"], apply_url="https://beittrust.org.uk/beit-trust-scholarships",
     closes="The deadline for applications will be 17.00 (CAT) on 12th February 2027", says={"name": "Beit Trust and University of Edinburgh Scholarship", "amount": "Full tuition and academic fees, paid directly to the university. Living allowance", "eligibility": "Are nationals of Zambia, Zimbabwe, or Malawi"},
     at="University of Edinburgh",
     note="One form covers the trust's other partner universities in the United Kingdom and South Africa too. Apply for the course as well, now")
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
call("stirling-undergraduate-africa", "Undergraduate Africa Scholarship", "University of Stirling", "https://www.stir.ac.uk/scholarships/general/undergraduate/undergraduate-africa-scholarship/",
     host=["GB"], levels=["bachelor"], who="africa", category="tuition_discount", covers=["tuition"], amount=(5000, 5000, "GBP", "per_year"), closes=None, how="automatic",
     says={"name": "Undergraduate Africa Scholarship", "amount": "offers eligible students £5,000 per year (£20,000 over four years) towards the payment of annual fees", "eligibility": "You must be living in Africa at the point of application"},
     note="You must be living in Africa when you apply. They take it off the fee by themselves, every year, once you have an offer")
call("birmingham-chancellors-mena", "Postgraduate Chancellor's Scholarship for the Middle East and North Africa", "University of Birmingham",
     "https://www.birmingham.ac.uk/study/scholarships-funding/middle-east-and-north-africa-postgraduate-chancellors-scholarships", host=["GB"], levels=["master"],
     who=["DZ", "BH", "EG", "IR", "JO", "KW", "LB", "MA", "OM", "QA", "SA", "AE"], covers=["tuition"], amount=(10000, 10000, "GBP", "total"),
     closes="Submit your scholarship application through one of our local representatives by the deadline; 31 May 2027",
     says={"name": "Postgraduate Chancellor's Scholarship for Middle East and North Africa", "amount": "The scholarship is for £10,000 towards tuition fees",
           "eligibility": "students must be living in (domiciled) in the following countries: Algeria, Bahrain, Egypt, Iran, Jordan, Kuwait, Lebanon, Morocco, Oman, Qatar, Saudi Arabia, UAE"},
     note="You need an offer first, and you apply through one of the university's local representatives. You have to be living in one of these countries")
# money off the fee from september 2027: some for the countries the page lists, some for everyone from abroad
call("sheffield-hallam-vice-chancellor", "Vice-Chancellor's Award at Sheffield Hallam", "Sheffield Hallam University", "https://shu.ac.uk/study-here/international/country/africa/nigeria/vice-chancellors-award-nigerian-students",
     host=["GB"], levels=["bachelor", "master"], who=["NG", "GH", "IN", "BD", "PK", "LK", "NP", "BN", "KH", "ID", "LA", "MY", "MM", "TH", "SG", "PH", "VN"], category="tuition_discount", covers=["tuition"], amount=(3000, 4000, "GBP", "one_off"), closes=None, how="automatic",
     says={"name": "Vice-Chancellor's Award", "amount": "you could get up to £4,000* for your first year of study", "eligibility": "We are offering an automatic tuition bursary for students from selected regions, on courses starting in January 2027 and September 2027"},
     note="For the first year: £3,000 for Nigeria, Ghana and South Asia, and £4,000 for South East Asia. There's no form, but you must live in one of these countries and pay your own fees")
LANCASTER = "https://www.lancaster.ac.uk/study/fees-and-funding/scholarships-and-bursaries/"
call("lancaster-pg-regional-2027", "Lancaster Postgraduate International Regional Scholarship", "Lancaster University", LANCASTER + "postgraduate-international-regional-scholarship/",
     host=["GB"], levels=["master"], who=["CA", "EG", "GH", "ID", "KE", "MY", "NG", "PK", "TW", "TH", "TR", "VN"], category="tuition_discount", amount=(10000, 10000, "GBP", "one_off"), covers=["tuition"], how="automatic", closes=None,
     says={"name": "Postgraduate International Regional Scholarship", "amount": "£10,000 fee reduction scholarship", "eligibility": "are a national of, or your permanent home address is within, one of the following countries/regions"},
     note="Given without a form for 2027 entry. You need a 2:1 or first, and you must accept your offer")
call("lancaster-pg-india-2027", "Lancaster Postgraduate India Scholarship", "Lancaster University", LANCASTER + "postgraduate-india-scholarship/",
     host=["GB"], levels=["master"], who=["IN"], category="tuition_discount", amount=(10000, 10000, "GBP", "one_off"), covers=["tuition"], how="automatic", closes=None,
     says={"name": "Postgraduate India Scholarship", "amount": "£10,000 fee reduction scholarship", "eligibility": "are a national of, or your permanent home address is in India"},
     note="Given without a form for 2027 entry. You need a 2:1 or first, and you must accept your offer")
call("lancaster-ug-regional-2027", "Lancaster Undergraduate International Regional Scholarship", "Lancaster University", LANCASTER + "undergraduate-international-regional-scholarship/",
     host=["GB"], levels=["bachelor"], who=["CA", "EG", "GH", "ID", "KE", "MY", "NG", "PK", "TW", "TH", "TR", "VN"], category="tuition_discount", amount=(3000, 3000, "GBP", "per_year"), covers=["tuition"], how="automatic", closes=None,
     says={"name": "Undergraduate International Regional Scholarship", "amount": "£3,000 fee reduction scholarship", "eligibility": "are a national of, or your permanent home address is within, one of the following countries/regions"},
     note="£3,000 off every year, given without a form for 2027 entry")
EXETER = "https://www.exeter.ac.uk/v8media/universityofexeter/funding/documents/"
call("exeter-country-masters-2027", "University of Exeter Postgraduate Taught Scholarships 2027/28", "University of Exeter",
     EXETER + "Important-Information-TsCs-Country-specific-PGT-2027_28.pdf", host=["GB"], levels=["master"], who=["BD", "EG", "GH", "IN", "KE", "NP", "NG", "PK", "LK", "VN"],
     category="tuition_discount", amount=(10000, 10000, "GBP", "one_off"), covers=["tuition"], how="automatic",
     closes="These awards will be allocated automatically to eligible applicants applying for an eligible programme by 31 July 2027 for September 2027 entry",
     says={"name": "University of Exeter Postgraduate Taught Scholarships 2027/28", "amount": "Nigeria £10,000 Pakistan £10,000", "eligibility": "already hold an offer (conditional or unconditional) to study an eligible Postgraduate taught programme at the University of Exeter"},
     note="£10,000 off the first year only, given without a form once you hold an offer for an eligible taught master's. For self-funded students; apply by 31 July 2027 and pay the deposit on your offer letter")
call("exeter-excellence-masters-2027", "Exeter Excellence Scholarships 2027/28", "University of Exeter",
     EXETER + "Important-Information-TsCs-Exeter-Excellence-PGT-2027_28.pdf", host=["GB"], levels=["master"], category="tuition_discount", amount=(15000, 15000, "GBP", "one_off"), covers=["tuition"],
     closes="Closes: Thursday 17 June 2027",
     says={"name": "Exeter Excellence Scholarships 2027/28", "amount": "150 Exeter Excellence Postgraduate Taught Scholarships worth £15,000 for entry in 2027/28", "eligibility": "have International fee status"},
     note="You need an offer, a 2:1 or equivalent and a short statement, and you must pay your own fees. Rounds close 28 January, 29 April and 17 June 2027, and it doesn't add to other Exeter discounts")
call("exeter-excellence-undergraduate-2027", "Exeter Excellence Scholarships 2027/28 (undergraduate)", "University of Exeter",
     EXETER + "Important-information-TsCs-Exeter-Excellence-UG-2027_28.pdf", host=["GB"], levels=["bachelor"], category="tuition_discount", amount=(15000, 15000, "GBP", "per_year"), covers=["tuition"],
     closes="Closes: Thursday 29 April 2027",
     says={"name": "Exeter Excellence Scholarships 2027/28", "amount": "£15,000 first year International Undergraduate tuition fees discount. Recurring at the same value for each subsequent year", "eligibility": "have International fee status"},
     note="£15,000 off every year, 150 awards. You need an offer and grades like AAB at A level, and you must pay your own fees. You can't get it once you've made Exeter your UCAS insurance choice. Rounds close 4 March and 29 April 2027. Not for medicine")
SOTON = "https://www.southampton.ac.uk/study/fees-funding/scholarships/"
for _code, _land, _slug in (("NG", "Nigeria", "nigeria"), ("IN", "India", "india")):
    call(f"southampton-75th-{_slug}-masters", f"75th Anniversary {_land} Postgraduate Excellence Scholarships", "University of Southampton",
         SOTON + _slug + "-excellence", host=["GB"], levels=["master"], who=[_code], category="tuition_discount", amount=(7000, 7000, "GBP", "one_off"), covers=["tuition"], how="automatic",
         closes="Pay your tuition fee deposit by Saturday 31 July 2027",
         says={"name": f"75th Anniversary {_land} Postgraduate Excellence Scholarships", "amount": "£7,000 reduction in your tuition fee", "eligibility": f"be a permanent resident of {_land}"},
         only="one-year taught master's outside the Business School",
         note=f"There's no form, but pay your deposit by 31 July 2027. You must pay your own fees and have lived in {_land} for the three years before the course")
WARWICK = "https://warwick.ac.uk/study/scholarships-and-bursaries/global-excellence-2027/"
call("warwick-global-excellence-ug-2027", "Warwick Global Excellence Scholarship 2027 (undergraduate)", "University of Warwick", WARWICK,
     host=["GB"], levels=["bachelor"], category="tuition_discount", covers=["tuition"], amount=(None, 15000, "GBP", "one_off"), opens="2027-01-14", closes="Submit a scholarship application by 28 February 2027",
     place="Have applied for an eligible full-time undergraduate course at the University of Warwick starting in Autumn 2027 by the UCAS equal consideration deadline of 13 January 2027",
     says={"name": "Warwick Global Excellence Scholarship 2027", "amount": "tuition fee scholarships of up to £15,000", "eligibility": "Be classed as an 'overseas' or ‘international-fee paying’ student for tuition fee purposes"},
     note="Up to £15,000 off the first year only, if you pay your own fees. Apply on UCAS by 13 January 2027, hold an offer by 14 May and make Warwick your firm choice; not for medicine")
call("warwick-global-excellence-pg-2027", "Warwick Global Excellence Scholarship 2027 (taught master's)", "University of Warwick", WARWICK,
     host=["GB"], levels=["master"], category="tuition_discount", covers=["tuition"], amount=(None, 15000, "GBP", "one_off"), opens="2027-01-14", closes="Submit a scholarship application by 30 April 2027",
     place="Have applied for an eligible full-time postgraduate taught course at the University of Warwick starting in Autumn 2027 by 31 March 2027",
     says={"name": "Warwick Global Excellence Scholarship 2027", "amount": "tuition fee scholarships of up to £15,000", "eligibility": "Be classed as an 'overseas' or ‘international-fee paying’ student for tuition fee purposes"},
     only="taught master's outside Warwick Business School and WMG",
     note="Up to £15,000 off, if you pay your own fees and have a 2:1. Apply for the course by 31 March and hold an offer by 14 May 2027; not for Warwick Business School or WMG courses")
BATH = "https://www.bath.ac.uk/"
call("bath-international-excellence-undergraduate-2027", "Bath International Excellence Scholarship", "University of Bath",
     BATH + "guides/bath-international-excellence-scholarship/", host=["GB"], levels=["bachelor"], category="tuition_discount", amount=(8000, 8000, "GBP", "per_year"), covers=["tuition"],
     closes="Round 2 is due to close on 31 March 2027",
     says={"name": "Bath International Excellence Scholarship", "amount": "worth £8,000 per academic year (up to £24,000 over three years)", "eligibility": "be a new first year applicant assessed as an overseas fee paying student"},
     note="Up to 300 awards; apply once you hold an offer, and make Bath your UCAS firm choice to keep it. Round 1 closes 14 February and round 2 on 31 March 2027, and you only get one try")
call("bath-global-excellence-masters-2027", "Bath Global Excellence Scholarship", "University of Bath",
     BATH + "campaigns/bath-global-excellence-scholarship/", also=[BATH + "guides/applying-for-the-bath-global-excellence-scholarship/"], host=["GB"], levels=["master"],
     fields=["engineering", "ict", "natural_sciences", "health", "social_sciences", "arts_humanities", "education"], category="tuition_discount", amount=(10000, 10000, "GBP", "one_off"), covers=["tuition"],
     closes="Apply by 11 June 2027",
     says={"name": "Bath Global Excellence Scholarship", "amount": "up to 250 Bath Global Excellence Scholarships worth £10,000", "eligibility": "This scholarship is open to international applicants only"},
     note="You need an offer first. Rounds close 4 February, 8 April and 11 June 2027. Not for School of Management courses")
call("bath-merit-masters-2027", "Bath Merit Scholarship", "University of Bath", "https://bath.ac.uk/campaigns/bath-merit-scholarships",
     host=["GB"], levels=["master"], who=["BD", "BR", "KH", "CA", "CL", "CN", "CO", "FR", "HK", "DE", "GR", "IN", "ID", "IT", "KE", "MY", "MX", "NP", "NG", "PK", "PH", "SA", "ES", "LK", "TR", "AE", "US", "VN"],
     fields=["engineering", "ict", "natural_sciences", "health", "social_sciences", "arts_humanities", "education"], category="tuition_discount", amount=(5000, 5000, "GBP", "one_off"), covers=["tuition"], closes=None, how="automatic",
     says={"name": "Bath Merit Scholarship", "amount": "The Bath Merit Scholarship is worth £5,000", "eligibility": "be permanently domiciled in one of the countries listed below"},
     note="Given without a form for 2027. You must live in one of the listed countries and have studied your whole degree there. Engineering, science, humanities and social science courses only")
STRATH = "https://www.strath.ac.uk/studywithus/scholarships/"
call("strathclyde-science-undergraduate-2027", "Faculty of Science Undergraduate Scholarships for International Students", "University of Strathclyde",
     STRATH + "facultyofscienceundergraduatescholarshipsforinternationalstudents/", host=["GB"], levels=["bachelor"], fields=["natural_sciences", "ict", "health"],
     category="tuition_discount", amount=(7000, 8000, "GBP", "per_year"), covers=["tuition"], closes="Deadline: 20 August 2027",
     says={"name": "Faculty of Science Undergraduate Scholarships for International Students", "amount": "Scholarships of between £7,000 - £8,000 per year of study", "eligibility": "Be a new, international fee-paying student holding an offer of admission"},
     only="degrees in its Faculty of Science", note="Up to 25 awards for self-funded students who already hold an offer. They're given as applications come in, so apply early")
call("strathclyde-science-masters-2027", "Faculty of Science International Excellence Scholarship for Postgraduate Taught Masters Students", "University of Strathclyde",
     STRATH + "facultyofscienceinternationalexcellencescholarshipforpostgraduatetaughtmastersstudents/", host=["GB"], levels=["master"], fields=["natural_sciences", "ict", "health"],
     category="tuition_discount", amount=(8000, 10000, "GBP", "one_off"), covers=["tuition"], closes="Deadline: 29 July 2027",
     says={"name": "Faculty of Science International Excellence Scholarship for Postgraduate Taught Masters Students", "amount": "The scholarship value will range from £8,000 to £10,000", "eligibility": "Be a new, international (non-EU) fee-paying student holding an offer of admission"},
     only="master's degrees in its Faculty of Science", note="For self-funded offer holders, given as applications come in. You must pay your deposit by the date tied to your award, as early as 31 March 2027; not for MSc Drug Discovery with AI")
call("strathclyde-hass-masters-2027", "Humanities & Social Sciences: International Masters Scholarships", "University of Strathclyde",
     STRATH + "humanitiessocialsciencesinternationalmastersscholarshipsseptember/", host=["GB"], levels=["master"], fields=["social_sciences", "arts_humanities", "education", "business_law", "health"],
     category="tuition_discount", amount=(6000, 8000, "GBP", "one_off"), covers=["tuition"], closes="Deadline: 31 August 2027", how="automatic",
     says={"name": "Humanities & Social Sciences: International Masters Scholarships", "amount": "The scholarships will be awarded to the value of £6,000 or £8,000", "eligibility": "Available for self-funded, international (non-EU) fee-paying offer holders only"},
     only="master's degrees in its Faculty of Humanities and Social Sciences", note="There's no form, but you must pay your own fees and pay your deposit by 31 August 2027. Law and psychology get £8,000, the other courses £6,000")
# doctorates that pay everything, whatever your passport
call("birmingham-high-fliers", "Postgraduate High Fliers Scholarship", "University of Birmingham", "https://www.birmingham.ac.uk/study/scholarships-funding/postgraduate-high-fliers-scholarship",
     host=["GB"], levels=["master"], how="automatic", who=("between", "must be living in (domiciled) one of the following regions or countries:", ". How to Apply"), amount=(5000, 7500, "GBP", "one_off"), covers=["tuition"],
     closes="31 March 2027, 23:59 UK time for the £7,500 award",
     says={"name": "Postgraduate High Fliers Scholarship", "amount": "offering between £5,000 - £7,500 tuition fee discount to international students", "eligibility": "No separate application is required for the Postgraduate High Fliers Scholarship"},
     note="You need an offer and to have paid the deposit by then. Paying it by 31 May gets £5,000 instead")
call("nottingham-developing-solutions", "Developing Solutions Masters Scholarship", "University of Nottingham", "https://www.nottingham.ac.uk/pgstudy/funding/developing-solutions-masters-scholarship",
     host=["GB"], levels=["master"], fields=["engineering", "health", "natural_sciences", "ict", "social_sciences"], category="fee_waiver", who=("between+africa", "Eligible countries Africa (all nations),", r"\* Where study"), covers=["tuition"],
     closes="Application deadline: Wednesday 14 April 2027",
     says={"name": "Developing Solutions Masters Scholarship", "amount": "University of Nottingham is offering scholarships covering 50% or 100% of full-time masters tuition fees",
           "eligibility": "be domiciled in Africa, India or one of the selected Commonwealth countries"},
     note="Get an offer for the master's first, so apply for the course now. Then apply for the scholarship in NottinghamHub")
call("imperial-presidents-phd", "President's PhD Scholarships", "Imperial College London", "https://www.imperial.ac.uk/study/fees-and-funding/scholarships-search/presidents-phd-scholarships-20272028.php",
     host=["GB"], levels=["phd"], category="studentship", full=True, covers=["tuition", "stipend"], amount=(27036, 27036, "GBP", "per_year"), fields=["engineering", "ict", "natural_sciences", "health", "business_law"],
     closes="Application deadline 01/03/2027", year=None,
     says={"name": "President's PhD Scholarships", "amount": "Full tuition fees An annual stipend of £27,036 (2027-28 rate)", "eligibility": "There are no nationality restrictions."},
     note="About 50 a year. Find a supervisor there first: they have to support you before you apply, and you need a first or a distinction")
call("reading-international-phd", "International PhD Studentships", "University of Reading", "https://www.reading.ac.uk/doctoral-researcher-college/funding/phd-studentships/international-phd-studentships",
     host=["GB"], levels=["phd"], category="studentship", full=True, covers=["tuition", "stipend"], closes="The deadline for applications is Friday 15th January 2027.",
     says={"name": "International PhD Studentships", "amount": "tuition fees at the International rate for the duration of the programme", "eligibility": "be eligible for International fees"},
     note="Two forms by the same day: the PhD application and the studentship's own. The living allowance is for people based at Reading")
call("lse-phd-studentship", "LSE PhD Studentships", "London School of Economics and Political Science", "https://www.lse.ac.uk/study-at-lse/Graduate/fees-and-funding/phd-studentships", at="London School of Economics (LSE)",
     also=["https://www.lse.ac.uk/study-at-lse/Graduate/fees-and-funding/research-funding"], host=["GB"], levels=["phd"], category="studentship", full=True, covers=["tuition", "stipend"], how="automatic",
     fields=["social_sciences", "business_law", "arts_humanities"], closes="Standard application for admission deadline: 13 January 2027",
     says={"name": "LSE PhD Studentships", "amount": "tenable for four years and cover full fees and an annual stipend",
           "eligibility": "available for high calibre students of all nationalities studying across all research areas at the School"},
     note="Decided from your PhD application. A few departments closed on 3 December: check yours first")
call("kings-arts-humanities-phd", "Arts & Humanities PhD studentships", "King's College London", "https://www.kcl.ac.uk/news/kings-arts-humanities-phd-studentships-open-for-october-2027-entry",
     host=["GB"], levels=["phd"], fields=["arts_humanities"], category="studentship", full=True, covers=["tuition", "stipend", "training"],
     also=["https://www.kcl.ac.uk/artshums/doctoral-school/arts-humanities-studentships"], apply_url="https://www.kcl.ac.uk/artshums/doctoral-school/arts-humanities-studentships",
     closes="Applications close at 5pm (GMT) on Friday 29 January 2027",
     says={"name": "13 fully funded studentships", "amount": "The 13 fully funded studentships cover tuition fees, including international fees, and provide an annual stipend at the UKRI rate (£23,805, including London Weighting Allowance)",
           "eligibility": "Both UK and international applicants are eligible, and up to 30% of studentships can be awarded to international applicants"},
     note="Find a supervisor first: they have to approve your application before it's looked at. Four more studentships pay the fees alone")
call("liss-dtp", "LISS DTP social science studentships", "London Interdisciplinary Social Science Doctoral Training Partnership", "https://liss-dtp.ac.uk/studentships/",
     host=["GB"], levels=["phd"], fields=["social_sciences"], category="studentship", covers=["tuition", "stipend", "research costs"], also=["https://liss-dtp.ac.uk/"], at="King's College London", amount=(23805, 23805, "GBP", "per_year"),
     closes="The application deadline is 20th January 2027", says={"name": "LISS DTP", "amount": "Full-time students receive a stipend of £23,805 (2026/27 rate) per annum, and their fees are paid",
           "eligibility": "Fees for International students may not be paid in full"},
     note="It's for a PhD at King's, Imperial or Queen Mary. Ask the university how much of the overseas fee it would pay before you apply")
call("eiffel-2027", "France Excellence Eiffel Scholarship", "French Ministry for Europe and Foreign Affairs (run by Campus France)", "https://www.campusfrance.org/en/france-excellence-eiffel-scholarship-program", host=["FR"], levels=["master", "phd"], kind="government",
     covers=["stipend", "travel", "insurance"], how="via_university", closes="Deadline for the reception of applications by Campus France: January 6, 2027 included", same=["flagship/eiffel-excellence"],
     says={"name": "France Excellence Eiffel scholarship program", "eligibility": "Only applications submitted by French higher education institutions are accepted"})
call("white-rose-dtp", "ESRC White Rose DTP studentships", "White Rose Social Sciences Doctoral Training Partnership", "https://phd.leeds.ac.uk/funding/470-esrc-white-rose-dtp-studentships-2027-28",
     host=["GB"], levels=["phd"], fields=["social_sciences", "business_law"], category="studentship", covers=["tuition", "stipend", "research costs"], at="University of Leeds", amount=(21805, 21805, "GBP", "per_year"),
     closes="The deadline for applications will be: 17:00 (UK Time) 20 January 2027",
     says={"name": "ESRC White Rose DTP Studentships 2027/28", "amount": "A maintenance grant (£21,805 in Session 2026/27 for full-time study", "eligibility": "This award is open to all applicants, whether Home or International (including EU)"},
     note="It pays the fee at the UK rate: ask the university about the rest of the overseas fee. York, Sheffield, Hull and Manchester Metropolitan take part too, and set their own days")
# funded doctorates at Leeds and Manchester whose own pages say they pay the overseas fee as well
LEEDS, MANC = "https://phd.leeds.ac.uk/funding/", "https://www.humanities.manchester.ac.uk/study/postgraduate-research/funding/list-of-awards/"


def paid_phd(ref, name, sponsor, url, fields, closes, says, *, note="It doesn't pay for the visa, the health surcharge or flights", **more):
    return call(ref, name, sponsor, url, host=["GB"], levels=["phd"], category="studentship", full=True, covers=["tuition", "stipend"], amount=(21805, 21805, "GBP", "per_year"), fields=fields, closes=closes, says=says, note=note, **more)


paid_phd("leeds-business-phd", "Leeds University Business School PhD Excellence Scholarships", "University of Leeds", LEEDS + "487-leeds-university-business-school-phd-excellence-scholarships-2027-28", ["business_law", "social_sciences"],
     "Deadline Monday 15 March 2027", {"name": "Leeds University Business School PhD Excellence Scholarships 2027/28", "amount": "The award provides full academic fees and a maintenance grant (£21,805 in Session 2026/27)", "eligibility": "This scholarship opportunity is open to UK/ international applicants"},
     course="accounting, finance, economics, business, management, marketing, analytics, operations, human resources")
paid_phd("leeds-politics-phd", "PhD Politics of Global Challenges Scholarships", "University of Leeds", LEEDS + "488-phd-politics-of-global-challenges-scholarships-2027-28", ["social_sciences"],
     "Deadline Wednesday 14 April 2027", {"name": "PhD Politics of Global Challenges Scholarships", "amount": "The award provides full academic fees and a maintenance grant (£21,805 in Session 2026/27)", "eligibility": "This scholarship opportunity is open to UK and international applicants"},
     course="politics, international relations, international studies, development, public policy, peace, security")
paid_phd("leeds-education-phd", "School of Education Postgraduate Research Scholarship (International)", "University of Leeds", LEEDS + "497-school-of-education-postgraduate-research-scholarship-in-education-childhood-or-youth-2027-28-international", ["social_sciences"],
     "Deadline Wednesday 14 April 2027", {"name": "School of Education Postgraduate Research Scholarship", "amount": "The award provides full academic fees and a maintenance grant (£21,805 in 2026/27)", "eligibility": "This scholarship opportunity is open to International applicants"},
     course="education, childhood, youth, teaching, language education")
paid_phd("leeds-media-phd", "School of Media and Communication PhD Scholarships", "University of Leeds", LEEDS + "384-school-of-media-and-communication-phd-scholarships-2027", ["arts_humanities", "social_sciences"],
     "Deadline Wednesday 17 March 2027", {"name": "School of Media and Communication PhD Scholarships 2027", "amount": "The award provides full academic fees and a maintenance grant (£21,805", "eligibility": "Two awards will be for International candidates"},
     course="media, communication, journalism, film, digital media, public relations")
paid_phd("leeds-performance-phd", "School of Performance and Cultural Industries PhD Scholarships", "University of Leeds", LEEDS + "391-school-of-performance-and-cultural-industries-pci-scholarships-2027", ["arts_humanities"],
     "Deadline Wednesday 24 March 2027", {"name": "School of Performance and Cultural Industries (PCI) Scholarships 2027", "amount": "These include full PGR tuition fees", "eligibility": "Up to 3 scholarships are open to home and/or international students"},
     course="performance, theatre, dance, cultural industries, arts management, creative industries",
     note="Apply for the place itself by 24 February: you need your student number for the scholarship form. It doesn't pay for the visa, the health surcharge or flights")
paid_phd("leeds-philosophy-phd", "School of Philosophy, Religion and History of Science Doctoral Scholarships", "University of Leeds", LEEDS + "382-prhs-doctoral-scholarships-2027", ["arts_humanities"],
     "Deadline Wednesday 10 March 2027", {"name": "PRHS Doctoral Scholarships 2027", "amount": "The awards provide full academic fees and a maintenance grant (£21,805 in Session 2026/27)", "eligibility": "Up to one award will be available to International candidates"},
     course="philosophy, religion, theology, history of science, ethics")
paid_phd("leeds-ahrc", "Arts and Humanities Doctoral Landscape Awards at Leeds", "Arts and Humanities Research Council", LEEDS + "424-arts-and-humanities-research-council-doctoral-landscape-awards-2027-28", ["arts_humanities"],
     "Deadline Wednesday 3 February 2027", {"name": "Arts and Humanities Research Council Doctoral Landscape Awards 2027/28", "amount": "A maintenance grant for 3.5 years (£21,805 in Session 2026/27)", "eligibility": "These awards are open to all applicants"}, at="University of Leeds",
     note="Only two of them can go to students from outside the UK, one from the research council and one from the faculty. It doesn't pay for the visa, the health surcharge or flights")
paid_phd("leeds-electrical-phd", "School of Electronic and Electrical Engineering PhD Scholarships", "University of Leeds", LEEDS + "507-school-of-electronic-electrical-engineering-school-scholarships-2027-28", ["engineering", "ict"],
     "Deadline Friday 26 February 2027", {"name": "School of Electronic & Electrical Engineering School Scholarships 2027/28", "amount": "award of fees, together with a tax-free maintenance grant", "eligibility": "This opportunity is open to International and UK fee rated applicants"},
     course="electrical engineering, electronic engineering, communications, robotics, computer engineering, power")
paid_phd("leeds-mechanical-phd", "EPSRC International Doctoral Landscape Award in Mechanical Engineering", "Engineering and Physical Sciences Research Council", LEEDS + "504-epsrc-doctoral-landscape-award-international-2027-28-mechanical-engineering", ["engineering"],
     "Deadline Friday 26 February 2027", {"name": "EPSRC Doctoral Landscape Award International 2027/28: Mechanical Engineering", "amount": "award of fees, together with a tax-free maintenance grant", "eligibility": "This opportunity is open to International and UK applicants"},
     at="University of Leeds", course="mechanical engineering, manufacturing, materials, thermofluids, automotive engineering")
paid_phd("leeds-computing-phd", "EPSRC International Doctoral Landscape Award in Computer Science", "Engineering and Physical Sciences Research Council", LEEDS + "494-epsrc-international-doctoral-landscape-award-2027-28-computer-science", ["ict"],
     "Deadline Friday 29 January 2027", {"name": "EPSRC International Doctoral Landscape Award 2027/28: Computer Science", "amount": "The scholarships provide full academic fees, together with a tax-free maintenance grant", "eligibility": "Applicants must be eligible to pay fees at the International Fee rate"},
     at="University of Leeds", course="computer science, artificial intelligence, data science, software, computing")
paid_phd("leeds-maths-phd", "EPSRC Doctoral Landscape Award in Mathematics", "Engineering and Physical Sciences Research Council", LEEDS + "489-epsrc-doctoral-landscape-award-2027-28-funded-phd-studentship-in-mathematics", ["natural_sciences"],
     "Deadline Friday 29 January 2027", {"name": "EPSRC Doctoral Landscape Award 2027/28 - Funded PhD Studentship in Mathematics", "amount": "The scholarships provide full academic fees, together with a tax-free maintenance grant", "eligibility": "only one award is available to an International rated applicant"},
     at="University of Leeds", course="mathematics, applied mathematics, pure mathematics, statistics")
paid_phd("leeds-physics-phd", "EPSRC Doctoral Landscape Award in Physics and Astronomy", "Engineering and Physical Sciences Research Council", LEEDS + "492-epsrc-doctoral-landscape-award-2027-28-funded-phd-studentship-in-physics-and-astronomy", ["natural_sciences"],
     "Deadline Friday 29 January 2027", {"name": "EPSRC Doctoral Landscape Award 2027/28 - Funded PhD Studentship in Physics and Astronomy", "amount": "The scholarships provide full academic fees, together with a tax-free maintenance grant", "eligibility": "One studentship is available to an International fee-paying applicant"},
     at="University of Leeds", course="physics, astronomy, materials physics, biophysics")
paid_phd("leeds-fluids-cdt", "EPSRC Centre for Doctoral Training in Future Fluid Dynamics", "Engineering and Physical Sciences Research Council", LEEDS + "66-epsrc-centre-for-doctoral-training-in-future-fluid-dynamics", ["engineering", "natural_sciences"],
     "Application deadline: 7 January 2027", {"name": "EPSRC Centre For Doctoral Training in Future Fluid Dynamics", "amount": "UK and International fees covered in full", "eligibility": "Open to: UK and Overseas rated students"},
     at="University of Leeds", course="engineering, mathematics, physics, environmental science, chemical engineering, mechanical engineering")
paid_phd("leeds-mobility-phd", "ERC ReCoGNiSe PhD studentships on how people move through cities", "European Research Council", LEEDS + "502-european-research-council-erc-recognise-studentships", ["social_sciences", "ict"],
     "Deadline Friday 26 February 2027", {"name": "European Research Council (ERC) ReCoGNiSe Studentships", "amount": "The studentships provide full academic tuition fees, together with a tax-free maintenance grant", "eligibility": "Both studentships are open to UK and international applicants"},
     at="University of Leeds", only="two set projects on how people move through cities", course="geography, data science, spatial analysis, psychology, urban planning, transport")
paid_phd("manchester-ambs-phd", "Alliance Manchester Business School PhD Studentship", "University of Manchester", MANC + "ambs-phd-studentship/", ["business_law", "social_sciences"],
     "Round 2 : 15 March 2027", {"name": "Manchester Business School PhD Studentship 2027 Entry", "amount": "Fees (Home or International) for 4 years", "eligibility": "This funding is available to all nationalities"},
     course="accounting, finance, economics, business, management, marketing, innovation, operations, people management", note="It asks for a master's in a related subject. It doesn't pay for the visa or the health surcharge")
paid_phd("manchester-seed-phd", "School of Environment, Education and Development PhD Studentships", "University of Manchester", MANC + "seed-pgr-studentships/", ["social_sciences", "engineering"],
     "Your complete online application for your preferred PhD programme must be submitted by 18 January 2027", {"name": "School of Environment, Education and Development PhD Studentships 2027 Entry", "amount": "Fees (home or overseas) for 3.5 years", "eligibility": "This funding is available to all nationalities"},
     course="architecture, counselling, education, geography, international development, planning, property, environmental management", note="An English test has to be met by 31 March 2027. It doesn't pay for the visa or the health surcharge")
paid_phd("manchester-hcri-phd", "Humanitarianism and Conflict Response Institute PhD Studentships", "University of Manchester", MANC + "hcr-studentships/", ["social_sciences", "health"],
     "Your complete online application for your preferred PhD programme must be submitted by 11 January 2027", {"name": "Humanitarianism and Conflict Response Institute PhD Studentships 2027 Entry", "amount": "Fees (Home or overseas) for 3 years", "eligibility": "This award is open to all nationalities"},
     course="humanitarian, conflict, global health, disaster management, peace, international development", note="It doesn't pay for the visa or the health surcharge")
paid_phd("manchester-economics-phd", "Economics PhD Studentship", "University of Manchester", MANC + "economics-phd-studentship/", ["social_sciences", "business_law"],
     "Applications for September 2027 entry will be accepted until 30 June 2027", {"name": "Economics PhD Studentship 2027 Entry", "amount": "Fees (Home or overseas) for 4 or 5 years", "eligibility": "This award is open to all nationalities"},
     course="economics, econometrics, finance, development economics", note="It can close as soon as its places are given, so apply early. The five-year route starts with a master's year. It doesn't pay for the visa or the health surcharge")
paid_phd("manchester-enterprise-phd", "PhD by Enterprise", "University of Manchester", MANC + "phd-by-enterprise/", ["business_law", "social_sciences", "arts_humanities"],
     "The application deadline is 1 February 2027", {"name": "PhD by Enterprise 2027", "amount": "annual maintenance stipend (£21,805 p/a 2026/27)", "eligibility": "have visa and immigration costs reimbursed for successful international postgraduate researchers"},
     only="set projects that turn research into a business", note="Pick one of the advertised projects first. The visa and immigration costs are paid back")

call("edinburgh-doctoral-college", "Edinburgh Doctoral College Scholarships", "University of Edinburgh", "https://www.eca.ed.ac.uk/scholarship/edinburgh-doctoral-college-scholarship", host=["GB"], levels=["phd"],
     category="studentship", full=True, covers=["tuition", "stipend"], fields=["arts_humanities", "social_sciences"], closes="Deadline 2 February 2027", place="PhD application deadline – 19th January 2027",
     only="a PhD at Edinburgh College of Art: art, design, architecture, history of art or music", course="art, fine art, design, architecture, landscape architecture, history of art, music",
     says={"name": "Edinburgh Doctoral College Scholarship", "amount": "Tuition fees plus stipend at the UKRI level for 3.5 years", "eligibility": "Open to UK and Overseas students"},
     note="There are two steps, and you need both: the PhD application, then the scholarship's own form")
call("york-wolfson", "Wolfson Postgraduate Scholarships in the Humanities", "The Wolfson Foundation", "https://www.york.ac.uk/study/postgraduate-research/funding/international/", host=["GB"], levels=["phd"], kind="foundation",
     at="University of York", category="studentship", full=True, covers=["tuition", "stipend"], fields=["arts_humanities"], closes="Application deadline Wednesday 20 January 2027, 5pm GMT",
     says={"name": "Wolfson", "amount": "Funding £38,000 per year"}, only="history, literature and languages", course="history, literature, english literature, languages, linguistics, philology")
call("westminster-serum", "Serum Institute Pathways to Excellence in Health and Life Sciences Programme", "University of Westminster",
     "https://www.westminster.ac.uk/study/fees-and-funding/scholarships/the-serum-institute-pathways-to-excellence-in-health-and-life-sciences-programme-for-international-students",
     host=["GB"], levels=["bachelor"], who=["DZ", "BD", "EG", "IN", "KE", "MA", "NP", "NG", "PK", "ZA", "LK"], fields=["health", "natural_sciences", "social_sciences"], full=True,
     covers=["tuition", "living", "travel"], amount=(15000, 15000, "GBP", "per_year"), closes="Number available 10 Deadline 16 April 2027",
     course="biochemistry, biological sciences, biology, biomedical science, nutrition, medical sciences, medicine, pharmacology, physiology, neuroscience, psychology, public health, health sciences, nursing",
     says={"name": "The Serum Institute Pathways to Excellence in Health and Life Sciences Programme", "amount": "The scholarship covers a full tuition fee waiver for the standard duration of the course, £15,000 per year to support accommodation and daily living expenses",
           "eligibility": "you must be a passport holder from one of the countries listed and currently be residing in that country"},
     note="Ten places. You can only ask for it once Westminster has offered you a place on one of its health or life science degrees, so apply for the course first. It looks at your results and at what your family can afford")
call("rgu-vice-chancellor", "Vice-Chancellor's Undergraduate Scholarship", "Robert Gordon University", "https://www.rgu.ac.uk/study/finance-funding/funding-and-scholarships/vice-chancellor-s-undergraduate-scholarship",
     host=["GB"], levels=["bachelor"], category="tuition_discount", covers=["tuition"], closes="Applications are open for September 2027 and will close on 1 June 2027",
     says={"name": "Vice-Chancellor's Undergraduate Scholarship", "amount": "this scholarship includes the full first year’s tuition fee", "eligibility": "All countries are eligible for this scholarship, funding or discount"},
     note="It pays the first year only: you pay the fee for the other years. You need an offer first, with every condition met by the closing date")
call("lincoln-global-leaders", "Global Leaders Scholarship", "University of Lincoln",
     "https://www.lincoln.ac.uk/media/universityoflincoln/document/scholarship/University,of,Lincoln,International,Scholarship,Terms,and,Conditions,2027-2028,V1.pdf",
     host=["GB"], levels=["bachelor", "master"], category="tuition_discount", covers=["tuition"], closes="For a Programme of Study commencing in September 2027: Monday 7 June 2027",
     says={"name": "Global Leaders Scholarship", "amount": "The Global Leaders Scholarship is worth 50% of tuition fees for one year of study at the University of Lincoln",
           "eligibility": "students must have a conditional offer or unconditional offer of a place on an Undergraduate Programme, or Postgraduate Taught Programme"},
     note="For one year only. Apply for the course first, then send the scholarship form")
call("manchester-ghana-dual-phd", "Manchester and Ghana dual PhD award in Development Studies", "The University of Manchester and the University of Ghana",
     "https://www.humanities.manchester.ac.uk/study/postgraduate-research/funding/list-of-awards/manchester-ghana-dual-award/", host=["GH", "GB"], levels=["phd"], who=["GH"], at="The University of Manchester",
     fields=["social_sciences"], full=True, covers=["tuition", "travel", "stipend"], closes="Submit your initial proposal to isser-graduate@ug.edu.gh by 28 February 2027",
     says={"name": "Fully funded dual-award for Ghanaian students studying a PhD related to Development Studies", "amount": "Tuition fee award for The University of Ghana and The University of Manchester",
           "eligibility": "The scholarships are currently only available to Ghanaian students"},
     note="Four years: three in Ghana and one in Manchester, where a living allowance is paid. Write to a possible supervisor at each university by 8 January 2027. You need IELTS 7.0")
call("durham-ruth-first", "Ruth First Scholarship", "Ruth First Educational Trust, Durham University and St Chad's College",
     "https://dur.ac.uk/study/scholarships/postgraduate/ruth-first-scholarship/", also=["https://ruthfirsttrust.webspace.durham.ac.uk/how-to-apply/"], at="Durham University",
     host=["GB"], levels=["master"], who=["AO", "BW", "SZ", "LS", "MW", "MZ", "NA", "ZA", "ZM", "ZW"], kind="foundation", full=True, covers=["tuition", "stipend", "travel", "housing", "insurance", "visa"],
     closes="Submit an online scholarship application form by 1 March 2027",
     says={"name": "Ruth First Scholarship", "amount": "Full payment of tuition fees Stipend for living expenses - 12 monthly payments One return air ticket", "eligibility": "Applicants must be a citizen of or whose main residence is in one of the following countries"},
     note="One winner, meant for people from historically disadvantaged communities. Apply for the course first, then send the scholarship form, both by 1 March. You need voluntary or community work to show, no master's yet, and no earlier university study outside southern Africa. Not for the MBA or two-year courses")
call("soas-hyundai-africa-2027", "Hyundai Motor Group Scholarship", "Hyundai Motor Group at SOAS University of London",
     "https://www.soas.ac.uk/study/student-life/finance/scholarships/hyundai-motor-group-scholarship", at="SOAS University of London",
     host=["GB"], levels=["master", "phd"], who="africa", kind="company", amount=(30000, 30000, "GBP", "total"), covers=["tuition", "stipend"],
     closes="Apply for the scholarship by 11:59 AM (UK local time) on 5 March 2027",
     says={"name": "Hyundai Motor Group Scholarship", "amount": "The value of the 2027/28 masters award is £30,000 from which tuition fees will be paid in full", "eligibility": "Be African nationals who are ordinarily resident in Africa"},
     note="Six awards, favouring first-class degrees, for full-time study; you need an unconditional offer by late March. A master's gets £30,000 with the fee taken out first, which won't cover a year's living costs. The one PhD award pays the fees and a yearly allowance")
call("soas-mai-yamani-2027", "Dr Mai Yamani Scholarship", "SOAS University of London",
     "https://www.soas.ac.uk/study/student-life/finance/scholarships/dr-mai-yamani-scholarship", host=["GB"], levels=["master"], full=True, covers=["tuition", "stipend"],
     closes="You must do so by 11:59 AM (UK local time) on 12 February 2027",
     says={"name": "Dr Mai Yamani Scholarship", "amount": "Each award will provide tuition fees in full and a minimum stipend of £20,300", "eligibility": "open to new international students of all nationalities"},
     note="Students living in Palestine, Iraq or Yemen come first. For full-time one-year master's: show financial need and apply early enough to hold an unconditional offer by late February")

# ---------- the Nordic countries ----------
call("helsinki-fee-waiver", "University of Helsinki scholarship programme: tuition fee waiver", "University of Helsinki",
     "https://www.helsinki.fi/en/admissions-and-education/apply-bachelors-and-masters-programmes/tuition-fees-and-scholarship-programme", host=["FI"], levels=["master"],
     also=["https://www.helsinki.fi/en/admissions-and-education/apply-bachelors-and-masters-programmes/apply-international-masters-programmes/how-apply"],
     category="fee_waiver", covers=["tuition"], opens="2027-01-05", closes="19 January 2027 at 23.59 (UTC +2): Application period ends",
     says={"name": "Scholarship programme", "amount": "Tuition fee waiver covering 50 % of the tuition fee",
           "eligibility": "Apply for a tuition fee waiver with the same application form used to apply to the Master's programme"},
     note="50% or 100% of tuition, asked for in the same form as the master's application; living costs aren't covered")
# sweden: nearly every university pays part or all of the fee for students from outside the EU, and nearly all of them ask for
# the same thing first: apply for the degree in the national system by 15 january, and rank that university first
SWEDEN = "https://www.universityadmissions.se/en/key-dates-and-deadlines/autumn-semester-dates/"
RANK = "15 January 2027 Application deadline + last day to rank your courses"
FIRST = "Apply for the degree at universityadmissions.se by 15 January with this university ranked first, and pay the application fee and send your papers by 1 February"
NOT_LIVING = "It pays tuition, not living costs"


def sweden(ref, name, uni, url, *, amount, eligibility, closes, note, says=None, also=(), opens=None, levels=("master",), same=None, **rest):
    call(ref, name, uni, url, host=["SE"], levels=levels, category="fee_waiver", covers=["tuition"], also=[*also, SWEDEN], place=RANK, opens=opens, closes=closes,
         varies=not closes, says={"name": says or name, "amount": amount, "eligibility": eligibility}, note=f"{FIRST}. {note}", same=[f"studyinsweden/{same}"] if same else [], **rest)


sweden("uppsala-scholarships-2027", "Uppsala University Global Scholarship", "Uppsala University", "https://www.uu.se/en/study/masters-studies/scholarships/uppsala-university-scholarships",
       amount="This scholarship covers the full tuition fee for an international Master's programme at Uppsala University", eligibility="You must be a citizen of a country outside the EU/EEA and Switzerland",
       opens="2027-01-16", closes="is 16 January to 1 February 2027", same="uppsala-university-scholarships", note="The form is emailed to you on 16 January. " + NOT_LIVING)
sweden("uppsala-anders-wall", "Anders Wall Scholarship for students from Africa", "Uppsala University", "https://www.uu.se/en/study/masters-studies/scholarships/uppsala-university-scholarships",
       says="Anders Wall Scholarship", levels=["bachelor", "master"], who="africa", amount="This scholarship covers the full tuition fee for an international Bachelor’s or Master’s programme at Uppsala University",
       eligibility="You must be a citizen of a country in Africa", opens="2027-01-16", closes="is 16 January to 1 February 2027", note="The form is emailed to you on 16 January. " + NOT_LIVING)
sweden("halmstad-scholarships-2027", "Halmstad University Scholarship", "Halmstad University", "https://www.hh.se/english/education/apply-to-halmstad-university/scholarships.html",
       levels=["bachelor", "master"], amount="The Halmstad University Scholarship covers 25% or 50% of the tuition fee", eligibility="scholarships to students from outside the EU/EEA and Switzerland with the requirement to pay tuition fee",
       opens="2027-02-08", closes="for studies starting autumn 2027 is between 8 and 24 February, 2027", same="halmstad-university-scholarships", note="The form is then sent to you. " + NOT_LIVING)
sweden("orebro-scholarships-2027", "Örebro University Scholarship", "Örebro University", "https://www.oru.se/english/study/master-students/scholarships/ORUscholarship/",
       amount="The scholarship covers full tuition fees", eligibility="Be a citizen from a country outside of EU/EEA/Switzerland and be required to pay tuition fees for studies",
       opens="2027-04-01", closes="The application round will be open from 01 - 13 April 2027", same="orebro-university-scholarships", note="The form is sent to people who have been admitted, on 1 April. " + NOT_LIVING)
sweden("sodertorn-waiver", "Södertörn University tuition fee waiver", "Södertörn University", "https://www.sh.se/english/sodertorn-university/student/prospective-students/living-costs-and-scholarships",
       amount="The scholarship covers 90% of the tuition fees for one or two-year Master’s programmes at Södertörn University", eligibility="The tuition fee waiver is for students from countries outside the EU/EEA/Switzerland",
       opens="2026-11-09", closes="The application period for the academic year 2027/2028 is 9 November 2026 - 1 February 2027", same="sodertorn-university-scholarships",
       note="The waiver has its own form, open now, and needs a motivation letter and a reference from a professor by 1 February")
sweden("skovde-masters", "University of Skövde Master's Scholarship", "University of Skövde", "https://www.his.se/en/education/admission/bachelor-master-programme-students/scholarships/masters-scholarships",
       says="University of Skövde Master's Scholarships", amount="The scholarships are partial tuition fee waivers (50% of the tuition fee)", eligibility="Citizens of a country outside the EU/EEA and Switzerland",
       opens="2026-10-16", closes="Application period: 16 October 2026 until 15 February 2027 at 23:59 CET", same="university-of-skovde-scholarships", note="The scholarship form is open now, and asks for a short text and a 2-minute video")
sweden("boras-waiver", "University of Borås scholarship", "University of Borås", "https://www.hb.se/en/International-student/Fees-and-scholarships/Scholarships/",
       says="The scholarships offered by the University of Borås", amount="are intended to cover the tuition fee by approximately 75 percent", eligibility="highly qualified students who are required to pay tuition fees for studies commencing in the autumn semester",
       closes=None, same="university-of-boras-scholarships", note="Its scholarship form opened on 1 December and its page gives no closing date, so send it as soon as you've applied for the degree. It's for certain master's in informatics, textiles, library science and engineering",
       fields=["ict", "engineering", "arts_humanities", "business_law", "social_sciences"])
sweden("university-west-scholarship", "University West scholarship", "University West", "https://www.hv.se/en/education/degree-programmes/tuition-fees-and-scholarships/",
       says="University West scholarship", amount="The scholarship covers 15% of the tuition fee", eligibility="Citizens of a country outside the EU/EEA and Switzerland who pay tuition fees",
       opens="2026-11-01", closes="from 1 November 2026 to 15 January 2027", same="university-west-scholarships", note=NOT_LIVING)
sweden("malardalen-scholarship", "Mälardalen University scholarship programme", "Mälardalen University",
       "https://mdu.se/en/malardalen-university/education/international/application-and-admission/malardalen-university-scholarship-programme", amount="The scholarship will cover a part of the tuition fee of the programme",
       eligibility="scholarships to students applying for a Master's programme with us as their first choice", closes="Deadline for supporting documents for the application and Scholarship application is 1 February 2027",
       same="malardalen-university-scholarships", note=NOT_LIVING)
sweden("umea-scholarship", "Umeå University Scholarship for International Students", "Umeå University", "https://www.umu.se/en/education/application-and-admission/scholarships/", levels=["bachelor", "master"],
       amount="Selected candidates receive a full or partial waiver of the tuition fee", eligibility="are a citizen of a country outside of the EU/EEA and Switzerland", opens="2027-02-02",
       closes="5 March (23:59 CET): Deadline to register interest for a scholarship", year=2027, same="umea-university-scholarships", note="The invitation is emailed between 2 and 5 February: answer it by 5 March")
sweden("karlstad-global", "Karlstad University Global Scholarship", "Karlstad University", "https://www.kau.se/en/karlstad-university-global-scholarship",
       amount="The scholarship covers 50% of the tuition fee for eligible master’s programmes", eligibility="Be a citizen of a country outside the EU/EEA and Switzerland", opens="2027-03-01",
       closes="will be accepted from 1 - 15 March 2027", same="karlstad-university-scholarships", note="It's for a list of its master's in computing, engineering, business, biology, physics, English and social change")
sweden("karlstad-eh", "Karlstad University EH International Programme Scholarship", "Karlstad University", "https://www.kau.se/en/karlstad-university-eh-international-programme-scholarship",
       levels=["bachelor", "master"], fields=["engineering", "ict", "natural_sciences"], amount="The scholarship covers 50% of the tuition fee for programmes starting in the autumn semester",
       eligibility="Be a citizen of a country outside the EU/EEA and Switzerland", opens="2027-03-01", closes="will be accepted from 1 - 15 March 2027", note="It's for science, technology, engineering and mathematics")
sweden("linkoping-international", "LiU International Scholarship", "Linköping University", "https://liu.se/en/article/scholarships",
       amount="The tuition fees for a student awarded a LiU International Scholarship are normally reduced by 50%", eligibility="Applicants must have a GPA of 3.5 or higher on a 4.0 scale, a first or high second class degree, or an equivalent average to be eligible",
       opens="2027-04-01", closes="5 April – Application period will close at 23:59 CET", year=2027, same="linkoping-university-scholarships", note="The form is open for five days only, right after the results on 1 April")
sweden("stockholm-scheme", "Stockholm University Scholarship Scheme", "Stockholm University", "https://www.su.se/english/education/how-to-apply/costs-fees-and-scholarships/scholarships",
       amount="covers the whole tuition fee for a Master's programme at Stockholm University", eligibility="a citizen from a country outside of EU/EEA/Switzerland and be required to pay tuition fees for studies",
       closes=None, same="stockholm-university-scholarships", note="The scholarship form is emailed to you after the results on 1 April. " + NOT_LIVING)
sweden("slu-waiver", "SLU tuition fee scholarship", "Swedish University of Agricultural Sciences (SLU)", "https://www.slu.se/en/study/application-and-admission/tuition-fees-and-scholarships/scholarships/",
       says="Scholarships offered by SLU", fields=["agriculture", "natural_sciences"], amount="a full tuition waiver scholarship", eligibility="Scholarships are available for fee-paying students admitted to Bachelor’s and Master's programmes",
       closes="The deadline for scholarship applications is 28 February 2027", same="slu-swedish-university-of-agricultural-sciences-scholarships", note="The instructions are emailed at the beginning of February. " + NOT_LIVING)
sweden("kristianstad-scholarship", "Kristianstad University Scholarship", "Kristianstad University", "https://www.hkr.se/en/study-at-hkr/non-exchange-student/scholarship/",
       amount="The scholarship normally covers 50% to 100% of the tuition fee", eligibility="students from outside the EU/EEA and Switzerland with the requirement to pay tuition fee", closes=None,
       same="kristianstad-university-scholarships", note="The form is emailed to you after 1 February and is open for a short time. " + NOT_LIVING)
sweden("malmo-masters", "Malmö University Master's Scholarship", "Malmö University", "https://mau.se/en/education/scholarships/",
       amount="They cover partial or up to the full tuition fee but do not cover other expenses", eligibility="scholarships to qualified master students from outside the EU/EEA and Switzerland who are required to pay tuition fees",
       closes=None, same="malmo-university-scholarships", note="People who are admitted are told how to ask for it after the results on 1 April")
sweden("lund-global", "Lund University Global Scholarship", "Lund University", "https://www.lunduniversity.lu.se/admissions/bachelors-masters-studies/scholarships-awards/lund-university-global-scholarship",
       amount="Grants may cover part or all of the tuition fees", eligibility="You must be a citizen of a country from outside the EU/EEA (and Switzerland) and be required to pay tuition fees", closes=None,
       same="lund-university-scholarships", note="Its form opens in early February for a short time, and this year's closing date isn't out yet. " + NOT_LIVING)
sweden("bth-scholarship", "BTH Scholarship", "Blekinge Institute of Technology (BTH)", "https://www.bth.se/english/education/application-and-admission/scholarships", says="BTH scholarship",
       fields=["engineering", "ict", "business_law"], amount="BTH scholarship covers only the tuition fee in part", eligibility="students from outside the EU/EEA and Switzerland with the requirement to pay tuition fee", closes=None,
       same="bth-scholarships", note="The form and its closing date are emailed to you at the beginning of February")
call("jonkoping-scholarships-2027", "Jönköping University scholarship", "Jönköping University", "https://ju.se/en/education/how-to-apply/scholarships-and-funding/scholarships-from-jonkoping-university",
     host=["SE"], levels=["bachelor", "master"], category="fee_waiver", covers=["tuition"], opens="2026-10-16", closes="will be open from 16 October 2026 to 2 May 2027", same=["studyinsweden/jonkoping-university-scholarships"],
     says={"name": "Scholarships from Jönköping University", "amount": "Scholarships are awarded in amounts ranging from 10 % to 30% of the tuition fee", "eligibility": "be a citizen of a country which is required to pay tuition fees in Sweden"},
     note="Apply for a degree there first, through universityadmissions.se or on its own site. Earlier is safer: you still need time for a residence permit")
call("lulea-lkab", "LKAB scholarship for mining, geology and geotechnics", "Luleå University of Technology and LKAB", "https://www.ltu.se/en/education/scholarship-opportunities", host=["SE"], levels=["bachelor", "master"],
     at="Luleå University of Technology", kind="company", category="fee_waiver", off=100, covers=["tuition"], opens="2026-10-16", closes="The application period for the scholarship is open between the 16th of October to 28th of February", year=2027,
     fields=["engineering", "natural_sciences"], also=[SWEDEN], place=RANK,
     says={"name": "LKAB Scholarships", "amount": "Can apply for a scholarship that covers the tuition fee at LTU for the whole length of the programme", "eligibility": "Students from a country outside the EU/EEA and Switzerland"},
     note="Apply for the degree at universityadmissions.se by 15 January, and pay the application fee and send your papers by 1 February. People who rank the programme first are chosen first. " + NOT_LIVING, only="four degrees: mineral resource engineering, environmental geochemistry, mining and geotechnical engineering, and exploration geoscience",
     course="mining, mineral engineering, geology, geoscience, geochemistry, geotechnical engineering, civil engineering, metallurgy")
call("ki-global-masters", "KI Global Master's Scholarships", "Karolinska Institutet",
     "https://education.ki.se/bachelors-masters-studies/scholarships/the-ki-global-masters-scholarships-for-fee-paying-students", host=["SE"], levels=["master"],
     fields=["health", "natural_sciences"], category="fee_waiver", off=100, covers=["tuition"], opens="2027-02-08", closes="8 to 24 February 2027", also=[SWEDEN], place=RANK,
     says={"name": "Global Master's Scholarship", "amount": "The scholarship only covers tuition fees", "eligibility": "have ranked a master's programme at KI as your first choice"}, note=FIRST + ". " + NOT_LIVING)
call("si-global-professionals", "Swedish Institute Scholarships for Global Professionals", "Swedish Institute",
     "https://si.se/en/apply/scholarships/swedish-institute-scholarships-for-global-professionals/", host=["SE"], levels=["master"], kind="government",
     who=("between", "Armenia, Azerbaijan, Bangladesh", "Zambia"), full=True, amount=(12000, 12000, "SEK", "per_month"), covers=["tuition", "stipend", "travel"],
     opens="2027-02-08", closes="Submit your SI Scholarship application here between 8-24 February 2027",
     same=["flagship/swedish-institute-global-professionals", "studyinsweden/swedish-institute-scholarships-for-global-professionals-sisgp"],
     says={"name": "Scholarship for Global Professionals", "amount": "A monthly allowance of SEK 12,000", "eligibility": "You must be a citizen of one of the 34 eligible countries to be eligible to apply"}, also=[SWEDEN], place=RANK,
     note="Apply for the master's at universityadmissions.se by 15 January 2027 first, and choose one that's on the Swedish Institute's list")
call("kth-scholarship", "KTH Scholarship", "KTH Royal Institute of Technology",
     "https://www.kth.se/en/studies/master/admissions/scholarships/kth-scholarship-1.72827", host=["SE"], levels=["master"],
     fields=["engineering", "ict", "natural_sciences"], category="fee_waiver", covers=["tuition"], opens="2026-12-01", closes="15 January 2027: Application closes",
     says={"name": "KTH Scholarship", "amount": "The KTH Scholarship covers the full tuition fee of a one or two year master's programme",
           "eligibility": "you must be a fee-paying student and have applied for a master’s programme at KTH as your first priority"},
     note="Apply for the master's at universityadmissions.se first, with KTH ranked first; living costs aren't covered")
call("gothenburg-axel-adler", "Axel Adler Scholarship", "University of Gothenburg",
     "https://www.gu.se/en/study-in-gothenburg/apply/scholarships-for-fee-paying-students/axel-adler-scholarship", host=["SE"], levels=["bachelor", "master"],
     category="fee_waiver", off=100, covers=["tuition"], closes="submit your application for studies by 15 January 2027",
     says={"name": "Axel Adler Scholarship", "amount": "The scholarship covers the tuition fee for the study program you are admitted to",
           "eligibility": "apply for an international campus-based program at the University of Gothenburg, as your first choice"},
     note="Rank Gothenburg first at universityadmissions.se by 15 January; the scholarship form is sent to you around 10 February")
call("chalmers-scholarships-2027", "Chalmers scholarships for master's students", "Chalmers University of Technology",
     "https://www.chalmers.se/en/education/application-and-admission/scholarships-for-fee-paying-students/", host=["SE"], levels=["master"], category="fee_waiver",
     closes="The application period is open from mid December until 1 February", year=2027, says={"name": "Scholarships for Master's studies, administered by Chalmers"}, also=[SWEDEN], place=RANK,
     covers=["tuition"], fields=["engineering", "ict", "natural_sciences", "business_law"], note="Apply for the master's at universityadmissions.se by 15 January first. The scholarship form is open now", same=["studyinsweden/4833"])
call("aarhus-danish-state", "Danish state scholarships at Aarhus University", "Aarhus University",
     "https://masters.au.dk/scholarships-and-grants", host=["DK"], levels=["master"], category="fee_waiver", off=100, covers=["tuition", "stipend"], how="automatic",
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
     category="fee_waiver", off=100, covers=["tuition"], closes="To be considered for a waiver you must apply by 15 January", year=2027,
     says={"name": "Tuition fee waivers for non-EU/EEA MSc students", "amount": "Waivers are allocated on the basis of excellent academic performance and cover the tuition fee for two years",
           "eligibility": "The tuition fee waivers are offered to non-EU/EEA applicants with excellent academic performance"},
     note="Add a separate personal statement that asks for the waiver, about your grades and achievements. Without it you aren't considered. Living costs aren't covered")
call("roskilde-danish-state", "Danish state scholarships at Roskilde University", "Roskilde University", "https://ruc.dk/en/step-5-tuition-fees-tuition-fee-waivers-and-scholarships",
     also=["https://ruc.dk/en/step-1-application-deadlines"], host=["DK"], levels=["master"], fields=["social_sciences", "natural_sciences", "ict"], category="fee_waiver", full=True,
     covers=["tuition", "stipend"], amount=(7800, 7800, "DKK", "per_month"), closes="If you are required to pay tuition fees: January 15 (11.59 pm CET) for September study start", year=2027,
     says={"name": "Tuition fee waivers and scholarships", "amount": "The scholarship amounts to DKK 7,800 per month, and is meant to cover living expenses in Denmark",
           "eligibility": "highly talented students who come from countries outside of the EU/EEA"},
     note="Say yes to the scholarship question in the application, and add a motivation letter and a CV when you send it",
     only="five of its master's: media and communication, environmental science, Nordic urban planning, computer science, and global and development studies", course="media, communication, journalism, environmental science, urban planning, computer science, informatics, global studies, international development, development studies")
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
call("bocconi-full-tuition-waivers", "Bocconi4Access to Education: 100% Full tuition waivers", "Bocconi University",
     "https://www.unibocconi.it/en/applying-bocconi/bachelor-and-law-programs/funding/100-full-tuition-waivers-ay-2027-28",
     also=["https://www.unibocconi.it/en/applying-bocconi/bachelor-and-law-programs/funding/deadlines-and-procedure-ay-2027-28",
           "https://www.unibocconi.it/en/applying-bocconi/bachelor-and-law-programs/application-and-admissions/admissions"],
     host=["IT"], levels=["bachelor"], without=["IT"], category="fee_waiver", off=100, covers=["tuition"],
     closes="Starting from admission result - April 5th, 2027", place="Winter Session 25 November 2026 - 26 January 2027 (3:00pm Italian time)",
     says={"name": "100% Full tuition waivers", "amount": "full exemptions from the payment of academic tuition and fees for International students", "eligibility": "International candidates enrolled in the first year of a Bachelor’s degree programs or Law programs during a.y. 2027-28"},
     note="It depends on your family's money, and it runs out. You need a test score to apply for the course by 26 January, and you enrol before you can ask for the waiver. You pay the first instalment yourself each year and get it back by the end of December")
call("ip-paris-phd-track", "PhD Track excellence scholarships", "Institut Polytechnique de Paris", "https://www.ip-paris.fr/en/education/useful-information/scholarships",
     also=["https://www.ip-paris.fr/en/news/masters-and-phd-tracks-your-guide-2027-admissions"], host=["FR"], levels=["master", "phd"], fields=["engineering", "ict", "natural_sciences"], how="automatic",
     covers=["living"], amount=(10000, 10000, "EUR", "per_year"), closes="PhD Track: single session through January 14, 2027",
     says={"name": "awards excellence scholarships each year to PhD Track students", "amount": "including a Master's excellence scholarship (€10,000/year)",
           "eligibility": "No additional steps are required when applying to the PhD Track program"},
     note="A master's and a PhD in one, taught in English. Everyone admitted pays about €243 a year in fees during the master's years, and some also get their PhD funded", only="the five-year PhD Track, which starts after a bachelor's degree")
call("paris-cite-smarts-up", "SMARTS-UP scholarships for international master's students", "Université Paris Cité", "https://u-paris.fr/etudes-anglophones/en/masters-programs-research-based/", host=["FR"], levels=["master"],
     amount=(10000, 10000, "EUR", "one_off"), covers=["living"], closes="Applications for Master’s scholarship are open until 15 January 2027", fields=["arts_humanities"],
     says={"name": "SMARTS-UP: International scholarships for Master’s students", "amount": "We offer € 10,000 scholarships for one academic year"},
     note="Apply for the master's as well. If your country has a Campus France office, that goes through it, and it closes early",
     only="English studies and film studies in this call", course="english, literature, english studies, film, film studies, visual culture, media, languages")
call("polito-mathematical-engineering", "Scholarships for the master's in Mathematical Engineering", "Politecnico di Torino",
     "https://www.polito.it/en/education/services-and-life-at-politecnico/right-to-education-and-tuition-fees/scholarships-and-awards?tipo_borsa=S&tipo_laurea=M&tipo_iscriz=P", host=["IT"], levels=["master"],
     amount=(16000, 16000, "EUR", "total"), covers=["living"], opens="2026-10-14", closes="14/10/2026 13:50 - 29/01/2027 23:55", fields=["engineering", "natural_sciences"],
     says={"name": "Mathematical Engineering", "amount": "The total amount of each scholarship is €16,000.00 gross of all taxes payable by the recipient",
           "eligibility": "They have obtained a first-cycle foreign degree, or an equivalent qualification"},
     note="You have to have applied for the master's itself too", only="the master's in mathematical engineering", course="mathematics, mathematical engineering, applied mathematics, statistics, data science, physics, engineering")
call("invest-your-talent-italy", "Invest Your Talent in Italy", "Italian Ministry of Foreign Affairs", "https://investyourtalentapplication.esteri.it/SitoIYT/EN/how-does-it-work",
     also=["https://investyourtalentapplication.esteri.it/SitoIYT/EN/about-the-program"], host=["IT"], levels=["master"], kind="government", closes=None, varies=True, amount=(10800, 10800, "EUR", "per_year"), covers=["stipend", "tuition"],
     who=["AR", "AM", "AZ", "BD", "BR", "CL", "CO", "EG", "ET", "GH", "IN", "ID", "IR", "KZ", "MX", "MN", "PY", "PE", "CN", "TN", "TR", "UY", "VN"],
     fields=["engineering", "ict", "business_law", "arts_humanities"], only="the courses at Italian universities on its list",
     says={"name": "Invest Your Talent in Italy", "amount": "Winners of scholarships offered by the IYT programme are exempt from paying enrolment fees and university contributions",
           "eligibility": "Candidates must attach a certificate or attestation proving their English language skills, starting from level B2"},
     note="Its last call ran from 20 April to 11 May 2026, and the next one isn't out yet. Apply to one of its courses early: you need the university's place or pre-selection. It comes with an internship at an Italian company")

# ---------- Austria, Denmark ----------
call("ceu-doctoral", "Doctoral scholarships at Central European University", "Central European University", "https://www.ceu.edu/admissions/financial-aid", also=["https://www.ceu.edu/admissions/doctoral"], host=["AT"], levels=["phd"],
     category="fellowship", full=True, covers=["tuition", "stipend"], amount=(2002, 2002, "EUR", "per_month"), fields=["social_sciences", "arts_humanities", "business_law", "natural_sciences"], how="automatic",
     closes="Deadline: January 15, 2027 (23:59, Central European Time)",
     says={"name": "Financial Aid for Doctoral Programs", "amount": "covering the full cost of tuition, complete with a monthly stipend to assist with housing and living costs"},
     note="In Vienna, paid for 48 months, before tax. Ask for it in the PhD application itself")
call("ceu-bucerius-history", "Gerd Bucerius History Scholarship", "ZEIT STIFTUNG BUCERIUS and Central European University", "https://www.ceu.edu/news/2026-12/scholarship-announcement-gerd-bucerius-history-scholarship",
     host=["AT"], levels=["master"], at="Central European University", kind="foundation", full=True, covers=["tuition", "stipend"], fields=["arts_humanities", "social_sciences"], how="automatic",
     closes="by the application deadline of February 2, 2027",
     says={"name": "Gerd Bucerius History Scholarship", "amount": "The scholarship includes a 100% tuition-waiver and a monthly stipend for accommodation and cost of living in Vienna",
           "eligibility": "open to all students applying for the MA in Historical Studies"},
     note="No separate form: apply for the master's in historical studies by the closing date", only="the master's in historical studies", course="history, historical studies, medieval studies, classics, archaeology")
SDU = "https://www.sdu.dk/en/uddannelse/fees_and_funding/scholarships"
call("sdu-danish-state-master", "Danish Government Scholarship at the University of Southern Denmark: master's", "University of Southern Denmark", SDU, host=["DK"], levels=["master"], category="fee_waiver", covers=["tuition"],
     how="automatic", fields=["engineering", "ict", "natural_sciences"], closes="You must submit your application for admission no later than February 1", year=2027,
     says={"name": "Danish Government Scholarship", "amount": "The scholarship consists of a full tuition fee waiver covering the standard duration of the programme", "eligibility": "you must be a non-EU/EEA citizen enrolling in one of the following master programmes"},
     note="No separate form: apply for one of these degrees by 1 February with every paper it asks for, and rank it first", only="five engineering master's in Sønderborg: physics, electrical, mechanical, mechatronics and software",
     course="engineering physics, electrical engineering, electronics, mechanical engineering, mechatronics, robotics, software engineering, computer science")
call("sdu-danish-state-bachelor", "Danish Government Scholarship at the University of Southern Denmark: bachelor's", "University of Southern Denmark", SDU, host=["DK"], levels=["bachelor"], category="fee_waiver", covers=["tuition"],
     how="automatic", fields=["engineering", "ict"], closes="You must submit your application for admission no later than March 15", year=2027,
     says={"name": "Danish Government Scholarship", "amount": "The scholarship consists of a full tuition fee waiver covering the standard duration of the programme", "eligibility": "highly qualified non-EU/EEA citizens"},
     note="No separate form, but there's an online admission test and an interview in June", only="four degrees in Vejle: artificial intelligence, computer science, interactive technology and software engineering",
     course="computer science, artificial intelligence, software engineering, information technology, interactive technology, data science, computer engineering")
# ---------- Hungary, Belgium, the Netherlands, Germany ----------
call("stipendium-hungaricum-2027", "Stipendium Hungaricum 2027/2028", "Government of Hungary (Tempus Public Foundation)",
     "https://apply.stipendiumhungaricum.hu/news/new/142-application-deadline-extended-1-february-2027-important-updates-applicants", host=["HU"],
     levels=["bachelor", "master", "phd"], kind="government", who="hungary", full=True, covers=["tuition", "stipend", "housing", "insurance"],
     closes="has been extended to 1 February 2027, 2 p.m.", apply_url="https://apply.stipendiumhungaricum.hu/",
     says={"name": "future Stipendium Hungaricum applicants"}, how="nomination", same=["stipendiumhungaricum/*", "flagship/stipendium-hungaricum"],
     note="Also needs a nomination from the student's own government (its sending partner), which can close earlier: ask its scholarship office now. You can only send one application, and flights aren't paid")
# the date that counts is the one of the student's own country, wherever its ministry has published it
HUNGARY = dict(host=["HU"], levels=["bachelor", "master", "phd"], kind="government", full=True, covers=["tuition", "stipend", "housing", "insurance"], apply_url="https://apply.stipendiumhungaricum.hu/", how="nomination")
call("stipendium-hungaricum-uganda", "Stipendium Hungaricum for Uganda", "Government of Hungary (Tempus Public Foundation)",
     "https://www.education.go.ug/wp-content/uploads/2026/12/ADVERT-FOR-THE-HUNGARY-GOVERNMENT-SCHOLARSHIP-FOR-AY-2027-2028.pdf", who=["UG"], closes="To reach not later than Friday 15th January, 2027",
     says={"name": "SCHOLARSHIP OFFER FROM HUNGARY GOVERNMENT FOR ACADEMIC YEAR 2027/2028", "eligibility": "Applications are invited from suitably qualified Ugandan"}, same=["stipendiumhungaricum/uganda"], **HUNGARY,
     note="Apply on Hungary's site and get your papers to the Ministry of Education and Sports by 15 January. Uganda has 24 places this year: civil engineering, medicine, pharmacy and dentistry, and postgraduate computer science, agriculture and electrical engineering")
call("stipendium-hungaricum-rwanda", "Stipendium Hungaricum for Rwanda", "Government of Hungary (Tempus Public Foundation)",
     "https://www.hec.gov.rw/fileadmin/user_upload/HEC/Scholarships/REPUBLIC_OF_HUNGARY_-_GOVERNMENT_OF_RWANDA_SCHOLARSHIPS.pdf", who=["RW"], closes="Application Deadline: 15/01/2027",
     says={"name": "Stipendium Hungaricum Scholarship Program", "eligibility": "Applicants must submit applications through both portals to be considered eligible"}, same=["stipendiumhungaricum/rwanda"], **HUNGARY,
     note="Send it on both sites by 15 January: the Higher Education Council's and Hungary's")

call("vliruos-icp-connect", "VLIR-UOS ICP Connect Scholarships", "VLIR-UOS (Flemish universities, funded by Belgium)",
     "https://www.vliruos.be/get-funded/calls/icp-connect-2027-2028", host=["BE"], levels=["bachelor", "master"], fields=["agriculture", "engineering", "health", "natural_sciences", "social_sciences"], kind="government", full=True,
     covers=["tuition", "stipend", "travel", "insurance"], also=["https://www.vliruos.be/icp-connect-scholarship-country-list"],
     who=("between", "Country List Sub-Saharan Africa", "$"), closes="Submission Deadline 28 February 2027",
     says={"name": "ICP Connect 2027-2028", "amount": "We are offering full scholarships for 12 programmes",
           "eligibility": "must hold the nationality of one of the eligible countries listed below"},
     note="Each of the 12 programmes sets its own closing date, some as early as 1 February 2027; only one application a year. You also have to be living in one of the countries on its list when you apply", only="the 12 programmes on its list, such as food technology, road safety and development studies (some of them close on 1 February)", age=35,
     course="agriculture, agronomy, plant sciences, nematology, rural development, agricultural economics, aquaculture, fisheries, anthropology, development studies, governance, sustainable development, epidemiology, "
            "public health, medicine, urban planning, architecture, food technology, food science, nutrition, marine science, biodiversity, ecology, land management, soil science, statistics, data science, mathematics, "
            "transportation, road safety, civil engineering, water resources, hydrology")
call("kuleuven-master-mind", "Master Mind Scholarship at KU Leuven", "Flemish Government and KU Leuven",
     "https://www.kuleuven.be/scholarships/year/2027-2028/master-mind-scholarship", at="KU Leuven", host=["BE"], levels=["master"], without=["RU"], amount=(10750, 10750, "EUR", "total"), covers=["tuition", "stipend"],
     closes="Deadline 15 January 2027, 23.59 CET",
     says={"name": "The Master Mind Scholarship", "amount": "Incoming students will receive a scholarship of €10,750 to cover the full length of their programme at KU Leuven", "eligibility": "All nationalities are eligible, with the exception of Russian nationals"},
     note="The same application is also considered for the KU Leuven Scholarship for Africa and the Inspiring the Outstanding Scholarship")
call("uantwerp-master-mind", "Master Mind Scholarship at the University of Antwerp", "Flemish Government and University of Antwerp",
     "https://www.uantwerpen.be/en/study/scholarships/master-mind/", host=["BE"], levels=["master"], without=["RU"], kind="government", at="University of Antwerp",
     amount=(5375, 5375, "EUR", "one_off"), covers=["tuition", "living"], closes="Application deadline: 1 February 2027",
     says={"name": "Master Mind", "amount": "The scholarship at UAntwerp consists of a one-time grant of €5,375", "eligibility": "All nationalities can apply, except for Russian citizens"},
     only="the master's programmes it lists", course="economics, biology, biomedical sciences, bioscience engineering, business, chemistry, computer science, data science, artificial intelligence, electronics, epidemiology, law, physics, physiotherapy, rehabilitation, digital humanities",
     note="Five a year, for a first master's. You also pay the low European tuition fee. It doesn't cover all living costs. Tick the box in your course application and say why in your motivation letter")
call("ghent-master-mind", "Master Mind grant at Ghent University", "Flemish Government and Ghent University",
     "https://www.ugent.be/en/research/funding/globalsouth/master-mind", host=["BE"], levels=["master"], without=["RU"], kind="government", at="Ghent University",
     amount=(5375, 5375, "EUR", "one_off"), covers=["tuition", "living"], closes="Students must have received their Letter of Admission before the 1st of March 2027", how="automatic",
     says={"name": "Master Mind grants 2027-2028", "amount": "A one-time grant of € 5.375,- regardless of the duration of their study programme", "eligibility": "The programme is open to students of all nationalities, except Russian nationals"},
     only="Ghent's English-taught master's programmes",
     note="Five a year. You can't apply for it: each programme puts forward one admitted student, and you need your letter of admission before 1 March, so apply for the course now. You also pay the low European tuition fee. It doesn't cover all living costs, and it isn't for people who already have a master's from Belgium")
call("kuleuven-science-at-leuven", "Science@Leuven Scholarship", "KU Leuven Faculty of Science",
     "https://www.kuleuven.be/scholarships/year/2027-2028/science-leuven-scholarship", at="KU Leuven", host=["BE"], levels=["master"], fields=["natural_sciences", "ict"],
     amount=(12000, 12000, "EUR", "per_year"), covers=["stipend", "tuition"], closes="Application deadline 15 February 2027",
     says={"name": "The Science@Leuven Scholarship", "amount": "An allowance of €12,000 per academic year for a maximum of two consecutive years",
           "eligibility": "open to students of all nationalities except Belgian nationals"}, only="master's programmes at its Faculty of Science")
call("radboud-scholarship", "Radboud Scholarship Programme", "Radboud University", "https://www.ru.nl/en/education/scholarships/radboud-scholarship-programme",
     host=["NL"], levels=["master"], category="fee_waiver", off=85, covers=["tuition", "visa", "insurance"], closes="31 January 2027 23:59 CET",
     says={"name": "Radboud Scholarship Programme", "amount": "a grant holder in 2027/2028 will pay a tuition fee of only €2,771.- instead of €19,000 (depending on your programme)"})
call("twente-scholarship", "University of Twente Scholarship", "University of Twente", "https://www.utwente.nl/en/education/scholarship-finder/university-of-twente-scholarship/",
     host=["NL"], levels=["master"], amount=(3000, 22000, "EUR", "per_year"), closes="Application deadline 1 April 2027",
     says={"name": "University of Twente Scholarship (UTS)", "amount": "€ 3,000 - € 22,000 for one year"})
call("twente-itc-excellence", "ITC Excellence Scholarship Programme", "University of Twente, Faculty of Geo-Information Science and Earth Observation",
     "https://www.utwente.nl/en/education/scholarship-finder/itc-excellence-scholarship-programme", at="University of Twente", host=["NL"], levels=["master"], fields=["natural_sciences", "ict", "engineering"],
     who=("between", "Countries eligible for this scholarship", "Application deadline"), amount=(25000, 25000, "EUR", "total"), covers=["stipend", "tuition"],
     closes="Application deadline 1 March 2027",
     says={"name": "ITC Excellence Scholarship Programme", "amount": "The ITC Excellence Scholarship provides €25,000 in financial support towards your studies"},
     note="The student still pays 17,500 euros over the two years", only="master's programmes in geo-information and earth observation", course="geo-information, geoinformatics, geomatics, GIS, geography, remote sensing, earth observation, surveying, spatial engineering, land administration, natural hazards, water resources")
call("groningen-nl-scholarship", "NL Scholarship at the University of Groningen", "Dutch Ministry of Education and the University of Groningen",
     "https://www.rug.nl/education/master/international-students/financial-matters/holland-scholarship/?lang=en", at="University of Groningen", host=["NL"], levels=["master"],
     amount=(5000, 5000, "EUR", "total"), closes="The deadline for the 2027–2028 academic year is 1 February 2027",
     says={"name": "NL Scholarship", "amount": "The scholarship amounts to €5,000 and is awarded for one academic year only"})
call("boell-foundation", "Heinrich Böll Foundation Scholarships", "Heinrich Böll Foundation", "https://www.boell.de/en/scholarships", host=["DE"], levels=["phd"],
     kind="foundation", opens="2027-01-15", closes="The online application portal opens on January 15, 2027, and closes on March 1, 2027",
     covers=["stipend"], says={}, note="Good German is needed", same=["daad/a-10000113"])
call("vu-fellowship", "VU Fellowship Programme (VUFP)", "Vrije Universiteit Amsterdam",
     "https://vu.nl/en/education/more-about/incoming-master-scholarships", host=["NL"], levels=["master"], category="fee_waiver", off=100, covers=["tuition"],
     closes="Deadline VUFP application: 1 February 2027",
     says={"name": "VU Fellowship Programme (VUFP)", "amount": "The VUFP scholarship covers the tuition fees only", "eligibility": "you are not eligible for the lower tuition fee"},
     note="For very high grades (a Dutch 8 or its equivalent), once the university has offered you a place")
call("itm-dgd-master", "DGD Scholarships for the master's in public health and in tropical medicine", "Belgian Development Cooperation (DGD) and the Institute of Tropical Medicine, Antwerp",
     "https://www.itg.be/en/study/scholarships-at-itm-dgd-scholarships", host=["BE"], levels=["master"], who=LMIC, fields=["health", "natural_sciences"], kind="government", covers=["tuition", "housing", "stipend", "insurance"], off=100,
     closes="Application deadline: 15 January 2027, 23:59 CET for the course of 2027-2028", at="Institute of Tropical Medicine, Antwerp",
     also=["https://www.itg.be/en/study/courses/master-of-science-in-tropical-medicine/2027-2028", "https://www.itg.be/en/study/courses/master-msc-in-public-health-orientation-health-systems-and-disease-control/2027-2028"],
     only="its master's in public health and in tropical medicine", course="public health, medicine, nursing, pharmacy, midwifery, biomedical, medical laboratory, epidemiology, microbiology, biology, health",
     says={"name": "DGD Scholarships", "amount": "programmes can include registration and tuition fees, required insurance, accommodation and a living allowance to support your stay in Belgium",
           "eligibility": "Citizens from any low or middle-income country (LMIC) can apply"},
     note="One application for the course and the scholarship together. You have to live in a low or middle income country, and not work in or hold a second passport from a rich one. Some get only part of the costs. Ethiopia, Uganda and Rwanda are among the countries put first")
BONN = "https://www.econ.uni-bonn.de/"
call("bonn-bgse", "Funded places in the research master's and PhD in economics", "Bonn Graduate School of Economics, University of Bonn", BONN + "bgse/en/doctoral-program/funding-fees",
     host=["DE"], levels=["master", "phd"], fields=["business_law", "social_sciences", "natural_sciences"], category="fellowship", full=True, covers=["stipend", "tuition"], how="automatic",
     amount=(1565, 1565, "EUR", "per_month"), closes="Application deadline: January 15, 2027", at="University of Bonn",
     also=[BONN + "en/news/apply-now-bgse-application-portal-open-for-2027-intake", BONN + "bgse/en/apply-now"],
     course="economics, econometrics, finance, accounting, business administration, statistics, mathematics", only="the master's in economic research that leads into its PhD",
     says={"name": "Grants & Funding at the BGSE", "amount": "The Bonn Graduate School of Economics (BGSE) offers fully funded places in its program, ensuring that all doctoral students can focus entirely on their studies and research. © colourbox At the BGSE, we believe that talented students should be able to focus fully on their studies and research. This is why all students in our doctoral program receive a monthly grant, currently €1,565",
           "eligibility": "Talented and motivated students from around the world with an interest in advanced economic research are encouraged to apply"},
     note="There's no tuition fee, and the monthly grant starts on the first day. A bachelor's is enough. You need a GRE score with at least 160 in the quantitative part, two letters, and grades among the best 10% of your class")
call("afepa-scholarships", "AFEPA scholarships for the master's in agricultural, food and environmental policy", "AFEPA (Bonn, Louvain, Uppsala and Piacenza)", "https://www.ilr1.uni-bonn.de/afepa/en/application-admission",
     host=["DE", "BE", "SE", "IT"], levels=["master"], fields=["agriculture", "social_sciences", "business_law"], covers=["stipend"], amount=(700, 1400, "EUR", "per_month"),
     closes="February 12, 2027 for non-European applicants", course="agricultural economics, agriculture, agribusiness, economics, rural development, natural resource, food, environment", at="University of Bonn",
     says={"name": "Agricultural, Food and Environmental Policy Analysis", "amount": "2 Scholarships: €1,400/month for two years (24 months) - 2 Scholarships: €700/month for two years (24 months)",
           "eligibility": "The AFEPA consortium offers the following scholarships to support talented students for the 2027 intake"},
     note="Four are given. Apply for the master's and tick the scholarship on the same form. You need some economics in your degree, with one course in microeconomics and one in statistics")
call("tinbergen-research-master", "Scholarships for the research master's in economics", "Tinbergen Institute, Amsterdam", "https://tinbergen.nl/tuition-fees-scholarships-and-financial-support",
     host=["NL"], levels=["master"], fields=["business_law", "social_sciences", "natural_sciences"], covers=["stipend", "tuition"], amount=(750, 1500, "EUR", "per_month"), at="Tinbergen Institute",
     closes="February 1, 2027 : Deadline for the second admission round. Final deadline for non-EEA citizens", also=["https://tinbergen.nl/deadlines"],
     course="economics, econometrics, finance, mathematics, statistics", only="the research master's in economics",
     says={"name": "Scholarship program for Research Master students", "amount": "Full scholarship: a monthly stipend of €1,500. Partial scholarship: a monthly stipend of €750",
           "eligibility": "Both EEA and non-EEA applicants may indicate their request for financial support as part of the application process"},
     note="Ask for it on the application form. Some students also get part of the fee taken off. Many of the scholarships go out in the December round, so apply as early as you can")
UVA = "https://www.uva.nl/en/"
call("uva-economics-merit", "Amsterdam Merit Scholarship in economics and business", "University of Amsterdam", UVA + "masters/masters-programmes/accountancy-and-control/amsterdam-merit-scholarship",
     host=["NL"], levels=["master"], without=EEA, fields=["business_law", "social_sciences", "ict"], covers=["tuition", "stipend"], off=100,
     closes="Deadlines: 15 January for the September intake", year=2027, also=[UVA + "education/fees-and-funding/masters-scholarships-and-loans/scholarships"],
     course="economics, econometrics, finance, accounting, business, management, marketing, entrepreneurship, data science, operations research", only="master's degrees in economics and business",
     says={"name": "Amsterdam Merit Scholarship", "amount": "The value of the scholarship is equal to the tuition fee + €5,000 additional allowance for the duration of the programme", "eligibility": "hold non-EU nationality only"},
     note="Last year 12 of 150 applicants got it. You need a first-class degree or a GPA of 3.7, an English test, and a complete application for the master's by 15 January. The faculty's Talent Fund, for students who can't afford to come, closes the same day")
call("uva-humanities-llams", "Letje Lips Amsterdam Merit Scholarship (LLAMS) in the humanities", "University of Amsterdam", "https://gsh.uva.nl/fees-funding/scholarships/ams-scholarships-for-students-humanities",
     host=["NL"], levels=["master"], without=EEA, fields=["arts_humanities"], covers=["tuition"], amount=(23500, 40000, "EUR", "total"),
     closes="Make sure to submit your Master's application before 15 January, 23:59 CET", year=2027,
     course="history, literature, linguistics, philosophy, arts, media, culture, archaeology, heritage, religion, film, music, theatre, language, conflict, european studies", only="one-year master's degrees in the humanities",
     says={"name": "Letje Lips", "amount": "four (4) LLAMS tuition fee scholarships of €23,500 are available and one (1) full-ride LLAMS scholarship of €40,000", "eligibility": "You hold a non-EU/EEA nationality"},
     note="Apply for the master's by 15 January, with your English test. Those who are accepted get the scholarship form by 15 February")
call("uva-science-amsterdam-merit", "Amsterdam Merit Scholarship, Faculty of Science", "University of Amsterdam",
     UVA + "education/fees-and-funding/masters-scholarships-and-loans/science", host=["NL"], levels=["master"], fields=["natural_sciences", "ict"],
     without=[*EEA, "CH"], covers=["living"], amount=(26125, 26125, "EUR", "varies"), closes="The application deadline is 15 January", year=2027,
     says={"name": "Amsterdam Merit Scholarship", "amount": "only one Amsterdam Merit Scholarship (AMS) of € 26,125 will be awarded", "eligibility": "not have an EU/EEA or Suisse nationality"},
     only="the Faculty of Science's MSc programmes",
     note="One a year, €26,125, for September 2027: you need to be in the top 10% of your class and have finished your last degree no more than 3 years ago. You still pay tuition in full")
EUR = "https://www.eur.nl/en/"
call("ese-philip-hans-franses", "Philip Hans Franses Scholarship", "Erasmus School of Economics, Rotterdam", EUR + "ese/education/master/fees-and-scholarships/scholarships-and-grants/philip-hans-franses-scholarship",
     host=["NL"], levels=["master"], without=EEA, fields=["business_law", "social_sciences", "natural_sciences"], category="tuition_discount", covers=["tuition"], amount=(12000, 12000, "EUR", "one_off"), at="Erasmus University Rotterdam",
     closes="having submitted the application documents in the EUR Admission Portal before 1 February 2027", course="economics, econometrics, finance, accounting, statistics, mathematics, business",
     only="its master's in accounting, econometrics, and economics and business",
     says={"name": "Philip Hans Franses Scholarship", "amount": "This scholarship concerns a partial tuition fee waiver of €12.000,- for the first year of the Master programme", "eligibility": "Must be a national of a country that is not part of the European Economic Area (EEA)"},
     note="You need an average of 8 out of 10, or its equivalent, and to show that you can't pay without it")
call("erasmusmc-trustfonds", "Erasmus Trustfonds Scholarship for research master's in health", "Erasmus MC, Rotterdam", EUR + "erasmusmc/programmes/practical-matters/scholarships/erasmus-trustfonds-scholarship",
     host=["NL"], levels=["master"], without=EEA, fields=["health", "natural_sciences"], covers=["tuition", "stipend"], amount=(1200, 1200, "EUR", "per_month"), off=100, at="Erasmus University Rotterdam",
     closes="The application deadline for this scholarship is 1 March 2027 at 12.00 PM CET", course="public health, epidemiology, medicine, health, nursing, pharmacy, biomedical, medical laboratory, microbiology, immunology, genetics, neuroscience, biology, biostatistics",
     only="its research master's in health sciences, neuroscience, genomics in society, and infection and immunity",
     says={"name": "Erasmus Trustfonds Scholarship", "amount": "Statutory tuition fee: €2,771 Living allowance: €1,200 per month for 12 months (€14,400 in total) One-off personal allowance: €75 IND application fee: €254, if applicable An additional tuition fee waiver for the difference between the statutory fee and the institutional fee",
           "eligibility": "The scholarship is aimed at excellent non-EEA master's students"},
     note="It pays for one year. You need an average of 8 out of 10, or its equivalent. Apply for the research master's first, and check its own closing date: it can come earlier")
call("esl-trustfonds", "Erasmus Trustfonds Scholarship in law", "Erasmus School of Law, Rotterdam", EUR + "esl/education/scholarships", host=["NL"], levels=["master"], who=LMIC, fields=["business_law"], covers=["tuition", "stipend"],
     amount=(None, 17500, "EUR", "total"), closes="The deadline for application is 1 April 2027", at="Erasmus University Rotterdam", course="law, legal studies, llb",
     only="its master's in commercial law, international and European Union law, and law and technology",
     says={"name": "Erasmus Trustfonds Scholarship", "amount": "The scholarship (max € 17.500) is open to individuals from developing countries. Besides the scholarship, a tuition fee waiver by Erasmus School of Law is made available",
           "eligibility": "open to individuals from developing countries"},
     note="Eight are shared with the university's other faculties. Send a motivation letter, a CV and your law degree with its grades by email. The Ter Kulve Scholarship, for people with work experience who'll go home afterwards, is on the same page and closes the same day")
call("ihs-tsh-changemaker", "Changemaker Scholarship for the master's in Global Urban Change", "IHS, Erasmus University Rotterdam, and The Social Hub", "https://www.ihs.nl/en/ihs-tsh-changemaker-scholarship",
     host=["NL"], levels=["master"], fields=["engineering", "social_sciences"], covers=["tuition", "housing"], off=100, closes="TSH application deadline 28 February 2027", place="IHS academic deadline 31 January 2027", at="Erasmus University Rotterdam",
     course="urban planning, urban, architecture, regional planning, land administration, civil engineering, housing, geography, public administration, development studies, sociology, environmental management", only="the MSc in Global Urban Change",
     says={"name": "Changemaker", "amount": "Full coverage of MSc in Global Urban Change tuition fees", "eligibility": "Unconditional admission to one of the specialisations of the MSc in Global Urban Change at IHS"},
     note="Three are given each year, to people who had fewer chances than others. It pays the fee and a room for a year, and you show €14,100 to live on, which you get back month by month. Apply for the master's by 31 January")
call("iss-global-impact", "ISS Global Impact Scholarship", "International Institute of Social Studies, The Hague", "https://www.iss.nl/en/funding-scholarships/iss-global-impact-scholarship",
     host=["NL"], levels=["master"], fields=["social_sciences", "business_law", "agriculture"], category="tuition_discount", covers=["tuition"], off=30, closes=None, at="Erasmus University Rotterdam",
     course="development studies, development, economics, sociology, political science, gender, public administration, public policy, international relations, social work, human rights, agricultural economics", only="the master's in development studies",
     says={"name": "ISS Global Impact Scholarship", "amount": "The ISS Global Impact Scholarship provides a 30% discount on tuition fees", "eligibility": "The scholarship is open to international and Dutch/EU/EEA students who demonstrate strong motivation to study at ISS"},
     note="They read applications from January to July, once you have an offer. Pay the fee before 1 May and another 10% comes off")
call("hertie-data-for-good", "Data for Good Scholarship", "Hertie School, Berlin", "https://www.hertie-school.org/en/study/data-for-good-scholarship", host=["DE"], levels=["master"], fields=["ict", "social_sciences", "natural_sciences", "business_law"],
     covers=["tuition"], off=100, closes="non-EU/EEA 15 January; EU/EEA 15 February", year=("non-EU/EEA 15 January", 2027), also=["https://www.hertie-school.org/en/mds/admissions"],
     course="data science, computer science, software, information systems, information technology, artificial intelligence, statistics, mathematics, economics, public policy", only="the Master of Data Science and AI for Public Policy",
     says={"name": "Data for Good Scholarship", "amount": "5 full scholarships worth 39,500 euros each", "eligibility": "Open to applicants of all nationalities"},
     note="Apply for the master's by 15 January. The scholarship form comes after your offer, and you have two weeks to fill it in. It pays the whole tuition fee, not your living costs")
call("hertie-digital-governance", "Digital Governance Scholarship", "Hertie School, Berlin", "https://www.hertie-school.org/en/study/scholarships/special-focus-scholarships/digital-governance", host=["DE"], levels=["master"], fields=["social_sciences", "business_law"],
     covers=["tuition"], off=100, closes="non-EU/EEA 15 January; EU/EEA 15 February", year=("non-EU/EEA 15 January", 2027), also=["https://www.hertie-school.org/en/mds/admissions"],
     course="public policy, public administration, political science, governance, international relations, economics, law, sociology, development studies", only="the Master of Public Policy",
     says={"name": "Digital Governance Scholarship", "amount": "At least 2 full scholarships worth 39,500 euros", "eligibility": "Open to applicants from all nationalities"},
     note="For people interested in how governments handle technology. Apply for the master's by 15 January. The scholarship form comes after your offer, with a short essay")
HERTIE = ["https://www.hertie-school.org/en/news/detail/content/now-open-applications-for-fall-2027", "https://www.hertie-school.org/en/study/funding/full-scholarships"]
call("hertie-climate-action", "Climate Action Scholarship", "Hertie School, Berlin",
     "https://hertie-school.org/en/study/funding/full-scholarships/climate-action-scholarship", host=["DE"], levels=["master"],
     fields=["social_sciences", "business_law"], off=100, covers=["tuition"],
     closes="Priority Deadline I - 15 January - Students who require a visa to enter Germany and who wish to apply for partial and/or full scholarships should plan to apply by this deadline", year=2027,
     also=HERTIE,
     says={"name": "Climate Action Scholarship", "amount": "At least 2 full scholarships worth 39,500 euros", "eligibility": "Open to applicants from all nationalities",
           "covers": "They cover 100% of the tuition fees"},
     only="the Master of Public Policy", course="public policy, climate, sustainability, energy, environment, economics, political science",
     note="Apply for the course by 15 January. Once admitted, you have two weeks to apply for the scholarship. It pays tuition only, not living costs, and you can only ask for one of Hertie's full scholarships a year")
call("hertie-international-security", "International Security Policy Scholarship", "Hertie School, Berlin",
     "https://hertie-school.org/en/study/scholarships/special-focus-scholarships/isp-scholarship", host=["DE"], levels=["master"],
     fields=["social_sciences"], off=100, covers=["tuition"],
     closes="Priority Deadline I - 15 January - Students who require a visa to enter Germany and who wish to apply for partial and/or full scholarships should plan to apply by this deadline", year=2027,
     also=HERTIE,
     says={"name": "International Security Policy Scholarship", "amount": "At least 2 full scholarships worth 39,500 euros", "eligibility": "Open to applicants from all nationalities",
           "covers": "They cover 100% of the tuition fees"},
     only="the Master of International Affairs", course="international relations, international affairs, security studies, political science",
     note="Apply for the course by 15 January. Once admitted, you have two weeks to apply for the scholarship. It pays tuition only, not living costs, and you can only ask for one of Hertie's full scholarships a year")
call("sse-msc-waivers", "Full and half tuition scholarships for master's students", "Stockholm School of Economics", "https://www.hhs.se/education/information/scholarships/", host=["SE"], levels=["master"], without=[*EEA, "CH", "UA"],
     fields=["business_law", "social_sciences"], category="fee_waiver", covers=["tuition"], off=100, closes="January 15 - General application deadline (at 23:59 CET)", year=2027, also=["https://hhs.se/sv/utbildning/msc/mecon/mecon-admission"],
     course="economics, finance, accounting, business, management, marketing, international trade",
     says={"name": "Full and half tuition scholarships", "amount": "SSE offers several half tuition fee waivers and a limited number of full tuition fee waivers", "eligibility": "For non-EU/EEA/Swiss/Ukrainian citizens"},
     note="Most take off half the fee of SEK 180,000 a year, and a few take off all of it. Fill in the scholarships tab of the same form by 15 January. You need a GMAT or GRE score by then")
call("geneva-graduate-institute", "Financial aid for master's students", "Geneva Graduate Institute", "https://www.graduateinstitute.ch/fees-financial-aid", host=["CH"], levels=["master"], fields=["social_sciences", "business_law", "arts_humanities"],
     covers=["stipend", "tuition"], amount=(None, 20000, "CHF", "varies"), closes="14 January (CHF 100) – All programmes. This is the only deadline when master programme applicants can submit financial aid requests", year=2027,
     also=["https://www.graduateinstitute.ch/application"], course="international relations, development studies, development, economics, political science, international law, law, anthropology, sociology, history, public policy, diplomacy, human rights",
     says={"name": "Master Financial Aid", "amount": "Full or partial scholarship (maximum CHF 20'000) for two years", "eligibility": "Financial aid is available to students enrolling in a Master programmes at the Institute"},
     note="Ask for it on the same form as the master's, by 14 January: there's no second chance later. It goes by grades and need, and about one new student in ten gets something. The form costs CHF 100")
call("sciencespo-boutmy-bachelor", "Émile Boutmy Scholarship for the bachelor's", "Sciences Po", "https://www.sciencespo.fr/students/en/fees-funding/bursaries-financial-aid/emile-boutmy-scholarship/", host=["FR"], levels=["bachelor"], without=[*EEA, "CH"],
     fields=["social_sciences", "business_law", "arts_humanities"], category="fee_waiver", covers=["tuition"], off=100, closes="Deadline for undergraduate programme (applicants from foreign secondary schools) : January 13, 2027",
     course="political science, international relations, economics, law, history, sociology, public policy, public administration, philosophy, geography, journalism, development, business",
     says={"name": "Émile Boutmy scholarship", "amount": "students to either a total exemption or an exemption of €9,500 from tuition fees", "eligibility": "from a non-European Union state"},
     note="Ask for it in the financial part of the Sciences Po form, before 13 January: it can't be added later. It's for a first bachelor's, taught in English or French")
call("paris-saclay-international-masters", "International Master's Scholarships", "Université Paris-Saclay", "https://www.universite-paris-saclay.fr/en/admission/bourses-et-aides-financieres/international-masters-scholarships-program",
     host=["FR"], levels=["master"], covers=["stipend"], amount=(10000, 10000, "EUR", "per_year"), closes=None, varies=True, age=29,
     says={"name": "International Master's Scholarships Program", "amount": "The international master’s scholarship is 10 000 euros per year", "eligibility": "Students of foreign nationality meeting the following cumulative criteria are eligible to apply"},
     note="The 2027 dates aren't out yet. Last year your master's had to put your name forward by 25 March, so apply for the master's as soon as its form opens and say you want the scholarship. It's for people coming to study in France for the first time")
call("edhec-excellence", "EDHEC Academic Excellence Scholarship", "EDHEC Business School", "https://www.edhec.edu/en/programmes/masters-degree/scholarships",
     host=["FR"], levels=["master"], fields=["business_law", "social_sciences", "ict"], category="tuition_discount", covers=["tuition"], off=50, closes=None, varies=True, how="automatic",
     says={"name": "EDHEC Academic Excellence Scholarship", "amount": "offers high-potential candidates up to a 50% reduction in their tuition fees", "eligibility": "The scholarship supports high-profile candidates based on the excellence of their academic profile"},
     only="its master's degrees", course="business, management, finance, marketing, data science, analytics, economics, accounting, international business, entrepreneurship, supply chain",
     note="Women can get up to 60% off, and women from South Africa, Kenya and Côte d'Ivoire up to 75% through the EDHEC x Vivo Energy Scholarship")
call("bse-masters", "Tuition waivers and full scholarships for master's students", "Barcelona School of Economics", "https://bse.eu/masters-degrees/admissions",
     host=["ES"], levels=["master"], fields=["business_law", "social_sciences", "ict"], category="fee_waiver", covers=["tuition"], how="automatic", off=100, closes="First Round Application deadline: January 15, 2027",
     course="economics, finance, accounting, business, banking, data science, statistics, mathematics, public policy, international trade", only="master's in economics, finance, public policy and data science",
     says={"name": "Types of funding", "amount": "Waivers covering 25%, 50%, 75% or 100% of tuition fees A limited number of fully-funded scholarships",
           "eligibility": "Candidates who submit a completed application before January 15 will be considered for all funding opportunities"},
     note="There's no extra form: apply for the master's before 15 January. About one student in four gets something, and the few full scholarships add money to live on")
call("cemfi-masters", "Scholarships and tuition waivers for the master's in economics and finance", "CEMFI", "https://www.cemfi.es/studies/master/admissions.asp",
     host=["ES"], levels=["master"], fields=["business_law", "social_sciences"], category="fee_waiver", covers=["tuition"], closes="The deadline to be eligible for funding is 31 January 2027",
     course="economics, finance, statistics, mathematics, engineering", only="the master's in economics and finance",
     says={"name": "Funding", "amount": "We offer scholarships and/or tuition waivers on an academic-merit basis to students of all nationalities", "eligibility": "to be eligible, your complete application must be received by 31 January 2027"},
     note="In Madrid, taught in English. Tick the funding box on the application form. The GRE test counts for a lot, so take it soon")
PADUA = "https://www.unipd.it/en/"
PADUA_HOW = "There's no extra form: apply for an English-taught degree before 1 March and you're considered. "
call("padua-excellence", "Padua International Excellence Scholarship", "University of Padua", PADUA + "padua-international-excellence-scholarship-programme",
     host=["IT"], levels=["bachelor", "master"], covers=["tuition", "stipend"], how="automatic", amount=(8000, 8000, "EUR", "per_year"), off=100, closes="The second application window closes on 1 March 2027",
     also=[PADUA + "ammissione-studenti-internazionali"], only="degrees taught in English",
     says={"name": "Padua International Excellence Scholarship", "amount": "€8.000,00 (gross) + exemption from student fees for each academic year", "eligibility": "not hold Italian citizenship"},
     note=PADUA_HOW + "It goes to the highest scores and the strongest CVs. Courses with a limited number of places take applications from 7 January to 7 March")
call("padua-fee-waiver", "Full fee waivers for international students", "University of Padua", PADUA + "esoneri-totali-studenti-internazionali",
     host=["IT"], levels=["bachelor", "master"], category="fee_waiver", covers=["tuition"], how="automatic", off=100, closes="The second application window closes on 1 March 2027",
     also=[PADUA + "ammissione-studenti-internazionali"], only="degrees taught in English",
     says={"name": "Full fee waivers for international students", "amount": "The University of Padua offers 100 full tuition fee waivers to outstanding international students", "eligibility": "enrolling in an English-taught Degree Programme"},
     note=PADUA_HOW + "Families with a low income can also get the Veneto region's own student grant, which adds money to live on")
call("trento-computing", "UniTrento scholarships for students from outside the EU", "University of Trento", "https://www.unitn.it/en/study/fees-scholarships-accommodation/scholarships-and-awards/scholarships-international-students",
     host=["IT"], levels=["master"], fields=["ict", "engineering"], covers=["tuition", "stipend"], how="automatic", amount=(7200, 8500, "EUR", "per_year"), off=100, opens="2027-01-14",
     closes="Application : from January 14 to March 4, 2027 at 12:00 CET", also=["https://corsi.unitn.it/en/computer-science-master/enrollment/admission-extra-europeans"],
     course="computer science, software, information technology, information systems, artificial intelligence, data science, cyber security, computer engineering, electronics, telecommunication", only="its master's in computer science and artificial intelligence, taught in English",
     says={"name": "UniTrento scholarships", "amount": "The yearly amount of the scholarship is 8500 Euros for female students enrolled in STEM programmes, and 7200 Euros for all others", "eligibility": "If you are a citizen of a country outside the EU and live outside of Italy, you can apply for scholarships"},
     note="There's no extra form: the marks your application gets decide both the place and the scholarship. Whoever wins one pays no tuition either, and is promised a room on campus (you pay the rent)")
call("carlo-alberto-mecon", "Tuition waivers for the Master in Economics and Data Analytics", "Collegio Carlo Alberto, Turin", "https://www.carloalberto.org/education/master-in-economics/how-to-apply/",
     host=["IT"], levels=["master"], fields=["business_law", "social_sciences"], category="fee_waiver", covers=["tuition"], off=100, closes="Next deadline: January 15, 2027", also=["https://www.carloalberto.org/education/master-in-economics/"],
     course="economics, finance, statistics, mathematics, accounting, business", only="the Master in Economics and Data Analytics",
     says={"name": "Merit based tuition waivers are available", "amount": "Are you applying for a partial or total tuition waiver?", "eligibility": "Applicants must be university graduates (four or five-year degree)"},
     note="A one-year master's in English that costs 9,571 euros. You need a degree of four years or more. Ask for the waiver on the application form itself")
call("cerge-ei-maer", "Master in Economic Research with no tuition fee", "CERGE-EI, Charles University, Prague", "https://www.cerge-ei.cz/phd-admissions/ma-in-economic-research",
     host=["CZ"], levels=["master"], fields=["business_law", "social_sciences"], category="fee_waiver", covers=["tuition"], off=100, closes="Application deadline March 31", year=2027, course="economics, finance, statistics, mathematics, accounting, business",
     only="the Master in Economic Research", at="Charles University",
     says={"name": "Master in Economic Research", "amount": "No tuition fee in the '0311TA050010' version", "eligibility": "Entry requirements Bachelor's degree"},
     note="Two years in English. The same master's has two codes: 0311TA050010 is free and 0311TA050011 costs 8,000 euros a year, so check which one you may choose before you apply")
# its six: law, politics and governance, and liberal arts in social sciences for a bachelor's; international relations, human rights and social entrepreneurship for a master's
call("tallinn-governance-tuition-discounts", "Tuition fee discounts, School of Governance, Law and Society", "Tallinn University",
     "https://www.tlu.ee/en/scholarships", host=["EE"], levels=["bachelor", "master"], fields=["social_sciences", "business_law"], category="tuition_discount", off=100, covers=["tuition"], how="automatic",
     closes="To qualify for the tuition fee discount, the candidate must have submitted their application by February 1st", year=2027,
     says={"name": "School of Governance, Law and Society", "amount": "SOGOLAS awards a total of two 100% tuition fee discounts across all six English-medium degree programmes combined",
           "eligibility": "the discount is awarded to the top two students in the admission ranking based on the entrance exam results"},
     only="the English-taught programmes of its School of Governance, Law and Society", course="law, politics, political science, governance, public administration, international relations, human rights, social entrepreneurship, social sciences, sociology",
     note="Only two full discounts a year across six programmes, given on entrance exam ranking; after the first year you apply again and are ranked on grades. It pays no living costs")
call("embl-phd-programme", "EMBL International PhD Programme", "European Molecular Biology Laboratory",
     "https://www.embl.org/about/info/embl-international-phd-programme/application/",
     also=["https://www.embl.org/about/info/embl-international-phd-programme/overview/",
           "https://www.embl.org/about/info/embl-international-phd-programme/wp-content/uploads/2025/08/Fellows-rates_2025.pdf"],
     host=["DE", "ES", "FR", "IT", "GB"], levels=["phd"], fields=["natural_sciences", "health", "ict", "engineering"], kind="multilateral", covers=["stipend", "insurance"], amount=(1976, 2965, "EUR", "per_month"), closes=None, varies=True,
     says={"name": "EMBL International PhD Programme", "amount": "The stipend is competitive by international standards and offers broad benefits including health care and pension",
           "stipend": "Qualifying Assessment 2.520,49 € 2.231,50 € 1.975,77 €", "stipend_last_year": "(100% of 72% of 1a) 2.965,28 €", "length": "EMBL predoctoral fellowships are initially awarded for 3.5 years",
           "eligibility": "We welcome applications from highly qualified students of all nationalities"},
     course="biology, molecular biology, biochemistry, bioinformatics, biotechnology, chemistry, physics, mathematics, computer science, engineering, molecular medicine",
     note="A paid PhD place with health cover and pension. You need a degree that would let you start a PhD where you earned it. The next round opens towards the end of January 2027; its closing date isn't on the page yet. The pay shown is its July 2025 rate, which depends on the country and your year")
# ---------- Canada ----------
call("york-presidents-international", "President's International Scholarship of Excellence", "York University",
     "https://futurestudents.yorku.ca/financing-your-degree/international-scholarships", host=["CA"], levels=["bachelor"], amount=(45000, 45000, "CAD", "per_year"), covers=["tuition"],
     closes="Student Application Deadline: January 27, 2027", says={"name": "President's International Scholarship of Excellence", "amount": "International award valued at $180,000 ($45,000 x 4 years)",
           "eligibility": "will be awarded to international high school applicants who demonstrate academic excellence"},
     only="students coming from secondary school, under 21, whose school nominates them", also=["https://futurestudents.yorku.ca/presidents-international-scholarship-excellence-application-guides"],
     note="Your school has to nominate you by 4 February, and may only name two people a year. Apply for a place at York first, because the form asks for its reference number. You need an average of at least 80%")
call("laval-citizens-of-the-world", "Citizens of the World Scholarships", "Université Laval",
     "https://www.ulaval.ca/en/student-zone/student-awards-and-financial-aid/scholarships/citizens-of-the-world-scholarships-excellence-and-commitment-components",
     host=["CA"], levels=["master", "phd"], amount=(20000, 30000, "CAD", "total"), closes="Deadline: January 15, 2027",
     says={"name": "Citizens of the World scholarships", "amount": "Total value of $20,000 ($5,000 per semester, up to four semesters)"},
     note="For research degrees with a thesis. Laval teaches most of its courses in French", taught="French", only="research degrees with a thesis, most of them taught in French")
call("ubc-international-entrance", "International Major Entrance Scholarship", "University of British Columbia",
     "https://you.ubc.ca/financial-planning/scholarships-awards-international-students/international-entrance-scholarships/", host=["CA"], levels=["bachelor"],
     also=["https://you.ubc.ca/applying-ubc/dates-deadlines/"], covers=["tuition"], amount=(10000, 25000, "CAD", "per_year"), closes="January 15, 2027 (11:59PM PCT) Applications due", how="automatic",
     says={"name": "International Major Entrance Scholarships (IMES) are awarded to exceptional international students", "amount": "IMES awards will be valued at $10,000 – $25,000/year",
           "eligibility": "If you are an international student applying to UBC, you will automatically be considered for our entrance awards"},
     only="students coming straight from secondary school", note="Decided from your application for a place: apply to UBC by the closing date")
call("tmu-international-leadership", "International Student Leadership Award", "Toronto Metropolitan University",
     "https://www.torontomu.ca/international/admissions/paying-for-your-education/scholarships-awards/", host=["CA"], levels=["bachelor"],
     amount=(10000, 10000, "CAD", "total"), closes="until the deadline to apply, February 16, 2027",
     says={"name": "International Student Leadership Award (ISLA)", "amount": "has a value of $10,000 CAD for up to 53 recipients",
           "eligibility": "You must have a final admission average of at least 86%, an A, or an equivalent"},
     only="new first-year students with an average of at least 86%", note="You also write a personal statement, and you can't have been out of school for more than a year. It's paid once")
call("carleton-prestige", "Prestige Scholarships", "Carleton University", "https://carleton.ca/awards/scholarships/prestige/", host=["CA"], levels=["bachelor"],
     covers=["tuition"], amount=(20000, 32000, "CAD", "total"), closes="Application deadline: March 1, 2027",
     says={"name": "Prestige Scholarships", "amount": "Awards range from $20,000 to full tuition and are renewable for up to four years of undergraduate study",
           "eligibility": "Can international Students apply? Yes"}, note="For an admission average of 90% or more, with leadership in your school or community")
call("guelph-presidents-international", "Dr. Franco J. Vaccarino President's Scholarship for international students", "University of Guelph",
     "https://www.uoguelph.ca/admission/undergraduate/international/funding", host=["CA"], levels=["bachelor"], amount=(42500, 42500, "CAD", "total"),
     closes="Applications are due March 8, 2027",
     says={"name": "Dr. Franco J. Vaccarino President’s Scholarship: $42,500 CAD", "amount": "$42,500 CAD",
           "eligibility": "2 awards for top international fee-paying students entering U of G"},
     only="new first-year students with an average of at least 90%", note="Apply for a place first, because the form asks for your Guelph student number. The reference letters are due by 15 March")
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
HURON = "https://huronu.ca/future-students/international/scholarships"
call("huron-weston-international", "Hilary & Galen Weston International Scholarship", "Huron University College", HURON,
     host=["CA"], levels=["bachelor"], without=["CA"], full=True, covers=["tuition", "housing", "living"],
     closes="The Common Scholarship Application deadline for the 2027-28 academic year is February 1, 2027",
     says={"name": "Hilary & Galen Weston International Scholarship (INTL)", "amount": "Value: Full Tuition, Ancillary Fees, Housing, Meals & Supplies",
           "eligibility": "Awarded to entering international students who have demonstrated resilience and perseverance in the face of significant adversity"},
     note="Pays fees, housing and meals for up to four years. It's for students who've come through serious hardship. Apply for admission to Huron, then send its Common Scholarship Application")
call("huron-international-presidential", "International Presidential Scholarship", "Huron University College", HURON,
     host=["CA"], levels=["bachelor"], without=["CA"], off=100, covers=["tuition"],
     closes="The Common Scholarship Application deadline for the 2027-28 academic year is February 1, 2027",
     says={"name": "International Presidential Scholarship (INTL)", "amount": "Value: Full Tuition & Ancillary Fees Renewability: Up to 4 years",
           "eligibility": "awarded to an incoming international student with a mid-year average of 90% or higher"},
     note="Full tuition and fees, not housing or meals. You need a mid-year average of 90% or more, a counsellor's letter and a statement. Apply for admission to Huron, then send its Common Scholarship Application")
WESTERN = "https://www.registrar.uwo.ca/Student_finances/scholarships_awards/admission/national_scholarship_program.html"
call("western-international-presidents", "International President's Entrance Scholarship", "Western University", WESTERN, also=["https://welcome.uwo.ca/africa.html"],
     host=["CA"], levels=["bachelor"], without=["CA"], category="tuition_discount", covers=["tuition"], amount=(100000, 100000, "CAD", "total"), only="students whose own school nominates them",
     closes="The online National Scholarship application and all supporting documentation must be submitted by the February 14, 2027 deadline",
     place="Apply on the Ontario Universities' Application Centre (OUAC) by January 15", year=2027,
     says={"name": "International President’s Entrance Scholarships", "amount": "International President’s Entrance Scholarships 3 at $100,000",
           "eligibility": "Schools may include international students among their five nominees, as there are scholarships specifically designated for international students"},
     note="Your school has to nominate you, and you send Western's own scholarship form too. Apply for the course through OUAC by 15 January. You need an average of 90% or more. There are three of these, and one more Neen Hodgins award of up to $100,000 for international students")
call("western-james-jenkins-black", "James Jenkins President's Entrance Scholarship for Black Students", "Western University", WESTERN, also=["https://welcome.uwo.ca/africa.html"],
     host=["CA"], levels=["bachelor"], category="tuition_discount", covers=["tuition"], amount=(50000, 50000, "CAD", "total"), only="Black students whose own school nominates them", personal=True,
     closes="The online National Scholarship application and all supporting documentation must be submitted by the February 14, 2027 deadline",
     place="Apply on the Ontario Universities' Application Centre (OUAC) by January 15", year=2027,
     says={"name": "James Jenkins President’s Entrance Scholarship for Black Students", "amount": "5 at $50,000 ($20,000 for year one, $10,000 annually for years two to four)",
           "eligibility": "With the exception of the International President’s Entrance Scholarships, the Neen Hodgins President's International Entrance Scholarship and the President's Entrance Scholarship for Black Students, National Scholarship applicants must be Canadian Citizens or a Permanent Resident of Canada"},
     note="Open to international students. Your school has to nominate you, and you send Western's own scholarship form too. Apply for the course through OUAC by 15 January. You need an average of 90% or more. It doesn't cover all of an international student's tuition")
call("waterloo-math-black-international", "Faculty of Mathematics Entrance Scholarship for Black International Students", "University of Waterloo", "https://uwaterloo.ca/math/scholarships",
     also=["https://uwaterloo.ca/future-students/admissions/deadlines"], host=["CA"], levels=["bachelor"], without=["CA"], fields=["ict", "natural_sciences"], category="tuition_discount", covers=["tuition"], amount=(20000, 40000, "CAD", "total"), closes=None, varies=True,
     place="Programs other than Engineering February 1, 2027", personal=True,
     says={"name": "Faculty of Mathematics Entrance Scholarship for Black International Students", "amount": "$20,000 to $40,000 Spread equally over eight academic terms",
           "eligibility": "Full-time undergraduate Black international students entering Year One"},
     only="Black students in the Faculty of Mathematics", course="mathematics, computer science, statistics, actuarial science, data science",
     note="There are several. Send the award application as well as your admission one. The last deadline was 15 April 2026; the 2027 one isn't posted. Not for Software Engineering")
call("windsor-global-lancer", "Global Lancer Scholarship", "University of Windsor", "https://www.future.uwindsor.ca/global-lancer-scholarship",
     host=["CA"], levels=["bachelor"], without=["CA", "US"], category="tuition_discount", covers=["tuition"], amount=(4000, 24000, "CAD", "total"), closes=None, how="automatic",
     says={"name": "Global Lancer Scholarship", "amount": "It provides up to $24,000 over four years",
           "eligibility": "offered to international undergraduate students entering directly from full-time secondary school who are paying international tuition rates"},
     note="You must come straight from secondary school. You get it with your admission if your grades qualify. $24,000 needs 95% or more; 80 to 89% gets $10,000. It's at most about a fifth of tuition")
call("acadia-entrance", "Acadia entrance scholarships", "Acadia University", "https://www2.acadiau.ca/student-services/scholarships-financial-aid/international-students/entrance-scholarships.html",
     host=["CA"], levels=["bachelor"], category="tuition_discount", covers=["tuition"], amount=(500, 40000, "CAD", "total"),
     closes="To be considered, complete and submit the scholarship forms in your portal by March 1", year=2027,
     says={"name": "Acadia University - Entrance Scholarships", "amount": "$40,000 ($10,000/year) Chancellor's Scholarship",
           "eligibility": "When you apply to an Acadia undergraduate program as a Canadian or International student, you will automatically be considered for an entrance scholarship"},
     note="The $28,000 to $40,000 awards need an average of 95% or more. Smaller first offers are $500 to $2,500. Fill in the scholarship form in your Acadia account too, by 1 March")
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
call("waterloo-phd-minimum", "Minimum funding for every PhD student at Waterloo", "University of Waterloo", "https://uwaterloo.ca/future-graduate-students/funding/funding-research-based-graduate-programs",
     host=["CA"], levels=["phd"], category="fellowship", covers=["living", "tuition"], amount=(29145, 29145, "CAD", "per_year"), closes=None, varies=True, how="automatic",
     says={"name": "Minimum funding is the guaranteed minimum level of funding you will receive for your studies from the University",
           "amount": "receive minimum funding of $29,145 per year (effective May 1, 2026) for up to four years",
           "eligibility": "Full-time doctoral students (both domestic and international)"},
     note="You pay tuition out of it. International students also get an award of about the extra tuition they're charged. Sponsorships can replace both. Deadlines differ by programme")
call("toronto-phd-base-funding", "Base funding for PhD students", "University of Toronto", "https://www.sgs.utoronto.ca/about/whats-new-in-graduate-studies/graduate-funding/",
     host=["CA"], levels=["phd"], category="fellowship", covers=["living", "tuition"], amount=(40000, 40000, "CAD", "per_year"), closes=None, varies=True, how="automatic",
     says={"name": "base funding commitment for all PhD / SJD students in the funded cohort", "amount": "increasing the base funding commitment for all PhD / SJD students in the funded cohort to $40,000, inclusive of tuition",
           "eligibility": "all PhD / SJD students in the funded cohort"},
     note="It's $40,000 a year with tuition counted in. Check that your place is in the funded cohort. Deadlines differ by programme, and many close in December or January")
call("sfu-phd-minimum", "Minimum funding for every research PhD student", "Simon Fraser University", "https://www.sfu.ca/sfunews/stories/2026/01/how-sfu-s-strategic-financial-support-is-helping-graduate-studen.html",
     host=["CA"], levels=["phd"], category="fellowship", covers=["living", "tuition"], amount=(28000, 28000, "CAD", "per_year"), closes=None, varies=True, how="automatic",
     says={"name": "University-wide minimum funding guarantee", "amount": "a minimum funding level of $28,000 per year for 12 terms",
           "eligibility": "for all incoming research PhD students starting in Fall 2024 and onward"},
     note="You pay tuition out of it. Some programmes pay more. Deadlines differ by programme")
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
     note="There's no extra form. Write to a professor whose work fits yours before you apply", only="the MASc in electrical and computer engineering", course="electrical engineering, electronics, computer engineering, telecommunications, power systems, robotics, control")
call("queens-chemistry", "Funding for every master's and PhD student in chemistry", "Queen's University at Kingston", "https://www.chem.queensu.ca/graduate/financial-support",
     host=["CA"], levels=["master", "phd"], fields=["natural_sciences"], category="fellowship", closes=None, varies=True, how="automatic", covers=["living", "tuition"], amount=(29530, 30652, "CAD", "per_year"),
     says={"name": "Financial Support", "amount": "guaranteed annual minimum stipend is $29,530 for Master's and $30,652 for PhD",
           "eligibility": "The minimum stipend is guaranteed for all full-time graduate students, both domestic and international"}, note="There's no extra form. Check the programme's own closing date first", only="degrees in chemistry", course="chemistry, chemical sciences, biochemistry")
call("western-epidemiology", "Funding for every MSc student in epidemiology and biostatistics", "Western University", "https://www.schulich.uwo.ca/epibio/graduate/student_finances.html",
     host=["CA"], levels=["master"], fields=["health"], category="fellowship", closes=None, varies=True, how="automatic", covers=["living", "tuition"], amount=(22800, 22800, "CAD", "per_year"),
     says={"name": "Epidemiology and Biostatistics", "amount": "The minimum guaranteed base funding for full-time, international MSc students is"}, note="There's no extra form. Check the programme's own closing date first", only="the MSc in epidemiology and biostatistics", course="epidemiology, biostatistics, public health")
call("waterloo-environment", "Funding for international research master's students in Environment", "University of Waterloo", "https://uwaterloo.ca/environment/funding-international-research-masters-students",
     host=["CA"], levels=["master"], fields=["natural_sciences", "social_sciences"], category="fellowship", closes=None, varies=True, how="automatic", covers=["living", "tuition"],
     amount=(22500, 22500, "CAD", "total"),
     says={"name": "Funding for international research master's students", "amount": "are guaranteed a funding offer of $22,500 over the course of their program",
           "eligibility": "Open to international students (those studying in Canada on a study permit)"},
     note="For geography, planning and sustainability master's with a thesis. Write to a possible supervisor before you apply", only="research master's in geography, planning and sustainability", course="geography, urban planning, sustainability, environment, climate")
call("saskatchewan-chemistry", "Funding for every master's and PhD student in chemistry", "University of Saskatchewan", "https://grad.usask.ca/programs/chemistry.php", host=["CA"], levels=["master", "phd"],
     fields=["natural_sciences"], category="fellowship", closes=None, varies=True, how="automatic", covers=["living", "tuition"], amount=(26500, 28500, "CAD", "per_year"),
     says={"name": "Chemistry", "amount": "In 2026/2027 M.Sc. students will receive a minimum of $26,500 and Ph.D. students will receive a minimum of $28,500",
           "eligibility": "All eligible students will be guaranteed a stipend"}, note="There's no extra form. Check the programme's own closing date first", only="degrees in chemistry", course="chemistry, chemical sciences, biochemistry")
call("sfu-biological-sciences", "Funding for every MSc and PhD student in biological sciences", "Simon Fraser University", "https://www.sfu.ca/biology/graduate/current/financial/funding-policy.html",
     host=["CA"], levels=["master", "phd"], fields=["natural_sciences"], category="fellowship", closes=None, varies=True, how="automatic", covers=["living", "tuition"], amount=(31300, 34800, "CAD", "per_year"),
     says={"name": "BISC Graduate Student Funding Policy", "amount": "Students in the MSc and MPM programs will receive guaranteed minimum funding in the amount of $31,300 per year",
           "eligibility": "Students in the PhD program will receive guaranteed minimum funding"}, note="There's no extra form. Write to a professor whose work fits yours, and check the programme's closing date first", only="degrees in biological sciences", course="biology, biological sciences, ecology, zoology, botany, physiology")
call("sfu-molecular-biology", "Funding for every MSc and PhD student in molecular biology and biochemistry", "Simon Fraser University", "https://www.sfu.ca/mbb/graduate/current/financial-aid.html",
     host=["CA"], levels=["master", "phd"], fields=["natural_sciences"], category="fellowship", closes=None, varies=True, how="automatic", covers=["living", "tuition"], amount=(28500, 30500, "CAD", "per_year"),
     says={"name": "Graduate Student Stipend", "amount": "Effective Fall 2026 the minimum stipend is $28,500 for MSc students and $30,500",
           "eligibility": "Students accepted into the MBB graduate program are guaranteed financial support"}, note="There's no extra form. A professor has to agree to supervise you: write to one before you apply", only="degrees in molecular biology and biochemistry", course="molecular biology, biochemistry, genetics, biotechnology, microbiology")
call("sfu-environmental-science", "Funding for every research master's and PhD student in environmental science", "Simon Fraser University",
     "http://www.sfu.ca/evsc/currentstudents/current-graduates/evsc-funding-policy-for-graduate-students.html", host=["CA"], levels=["master", "phd"], fields=["natural_sciences"], category="fellowship",
     closes=None, varies=True, how="automatic", covers=["living", "tuition"], amount=(27000, 30000, "CAD", "per_year"),
     says={"name": "EVSC Funding Policy for Graduate Students", "amount": "program will receive guaranteed minimum funding in the amount of $27,000",
           "eligibility": "Students in the PhD program will receive guaranteed minimum funding in the amount of $30,000"}, note="There's no extra form. Write to a professor whose work fits yours, and check the programme's closing date first", only="research degrees in environmental science", course="environmental science, ecology, climate, earth sciences")
call("mcmaster-psychology", "Funding for every MSc and PhD student in psychology, neuroscience and behaviour", "McMaster University",
     "https://wikis.mcmaster.ca/mediawiki/pnbgraduatehandbook/index.php/Financial_Support", host=["CA"], levels=["master", "phd"], fields=["natural_sciences", "social_sciences", "health"], category="fellowship",
     closes=None, varies=True, how="automatic", covers=["living", "tuition"], amount=(20127, 25254, "CAD", "per_year"),
     says={"name": "Financial Support", "amount": "The minimum stipend for 2026-2027 is $20,127 for MSc and $25,254 for PhD students",
           "eligibility": "all applicants are automatically considered for financial support within the Department"}, note="There's no extra form. Check the programme's own closing date first", only="degrees in psychology, neuroscience and behaviour", course="psychology, neuroscience")
call("mcmaster-biology", "Funding for every MSc and PhD student in biology", "McMaster University", "https://biology.mcmaster.ca/graduate/grad-guide/", host=["CA"], levels=["master", "phd"], fields=["natural_sciences"],
     category="fellowship", how="automatic", covers=["living", "tuition"], amount=(28797, 31387, "CAD", "per_year"),
     closes="International Students: September Term Entry ONLY: Application deadline for September 2027 applications is January 31st, 2027",
     says={"name": "Department Of Biology", "amount": "in 2026-2027 is at least $28,797 and for a Ph.D. student $31,387",
           "eligibility": "Additional funding is provided for international students due to higher tuition fees"},
     note="There's no extra form, but the department takes only one to three international students a year: write to a possible supervisor first", only="degrees in biology", course="biology, biological sciences, ecology, genetics, zoology, microbiology")
call("victoria-physics", "Funding for every master's and PhD student in physics and astronomy", "University of Victoria", "https://www.uvic.ca/science/physics/current/doctorate/financial/index.php",
     host=["CA"], levels=["master", "phd"], fields=["natural_sciences"], category="fellowship", closes=None, varies=True, how="automatic", covers=["living", "tuition"],
     says={"name": "Financial support", "amount": "International students within the guaranteed minimum funding limits receive an additional $1,740 award per year",
           "eligibility": "All students who are admitted to a graduate program in the Department of Physics and Astronomy have access to a funding package"},
     note="There's no extra form. Check the programme's own closing date first", only="degrees in physics and astronomy", course="physics, astronomy, astrophysics")
# research degrees that pay everyone they admit: the tuition and enough to live on. (a professor has to agree to supervise you, so the
# place is the hard part, not the money)
TORONTO = "https://gradstudies.engineering.utoronto.ca/prospective-students/"
PLACE = "Everyone admitted gets it, whatever their passport, so the place is the hard part: a professor has to agree to supervise you. Write to the ones whose work fits yours now. "
call("ista-phd", "Funded places in the ISTA PhD programme", "Institute of Science and Technology Austria (ISTA)", "https://phd.pages.ist.ac.at/phd-application-admission/",
     host=["AT"], levels=["phd"], fields=["natural_sciences", "ict", "engineering"], category="studentship", full=True, covers=["stipend", "tuition"], amount=(3053, 3673, "EUR", "per_month"),
     closes="The deadline to submit applications is January 8, 2027, 3:00 PM CET", also=["https://phd.pages.ist.ac.at/funding/", "https://phd.pages.ista.ac.at/for-bsc-students/"],
     course="biology, chemistry, neuroscience, mathematics, computer science, physics, data science, scientific computing, astronomy, earth science",
     says={"name": "ISTA PhD program", "amount": "Gross salaries in the year 2026 for PhD students range – dependent on the criteria above – from 3053 EUR/month to 3673 EUR/month",
           "eligibility": "At ISTA, it is possible to be admitted to the PhD straight out of your Bachelor’s program"},
     note="It's a paid job, with no tuition fee and nothing to pay to apply. A bachelor's is enough. Your referees have until 12 January to send their letters")
call("vistec-full-scholarship", "Full scholarship for every master's and PhD student", "Vidyasirimedhi Institute of Science and Technology (VISTEC)", "https://admission.vistec.ac.th/",
     host=["TH"], levels=["master", "phd"], fields=["natural_sciences", "engineering", "ict"], full=True, covers=["tuition", "stipend", "housing", "research"], how="automatic", opens="2026-10-01",
     closes="October 01, 2026 – February 15, 2027", also=["https://admission.vistec.ac.th/announcementread/1"],
     course="chemistry, chemical engineering, materials science, physics, biology, biotechnology, biochemistry, energy, computer science, information technology, electrical engineering, mechanical engineering, data science, artificial intelligence, mathematics",
     says={"name": "Full scholarship for all students", "amount": "Full scholarship for all students (up to THB 5 million) with no obligation after graduation",
           "eligibility": "Both Thai and international students with strong academic backgrounds in science, engineering, or related fields are welcome"},
     note="Everyone who gets in is funded: no fees, a room on campus and up to THB 20,000 a month. The courses are in English. The form costs USD 20, and an English test result can follow until the interview on 27 February")
call("ictp-diploma", "ICTP Postgraduate Diploma Programme", "The Abdus Salam International Centre for Theoretical Physics (ICTP)", "https://www.ictp.it/opportunity/ictp-postgraduate-diploma-programme",
     host=["IT"], levels=["master", "phd"], fields=["natural_sciences"], kind="multilateral", full=True, covers=["tuition", "travel", "living"], who=LMIC, age=28,
     closes="the deadline is 28 February 2027", also=["https://www.ictp.it/news/2026/11/call-applications-postgraduate-diploma-programme"],
     course="physics, mathematics, statistics, earth science, meteorology, climate science, atmospheric science, biophysics, computational biology",
     only="a one-year diploma that prepares you for a PhD",
     says={"name": "ICTP Postgraduate Diploma Programme", "amount": "10 yearly scholarships plus travel grant for applicants from developing countries",
           "eligibility": "The Postgraduate Diploma Programme is open to young (generally below 28 years of age), qualified graduates from all countries that are members of the United Nations, UNESCO or IAEA"},
     note="There are no course fees, and about ten people in each subject get their travel and living costs paid. They ask for a master's, or an exceptionally good bachelor's, in physics, mathematics or a field close to them")
call("iuj-scholarships", "Scholarships for the master's at the International University of Japan", "International University of Japan", "https://www.iuj.ac.jp/admissions/cost/",
     host=["JP"], levels=["master"], fields=["social_sciences", "business_law", "ict"], covers=["tuition", "stipend"], off=100, closes="Dec. 10 (Thu), 2026 Feb. 11 (Thu) Apr. 14 (Wed)", year=("Apr. 14", 2027),
     also=["https://www.iuj.ac.jp/admissions/", "https://www.iuj.ac.jp/inquiry/scholarship/"],
     course="international relations, development studies, development, economics, public policy, public administration, political science, business administration, management, finance, entrepreneurship, digital transformation",
     says={"name": "S. Nakayama Memorial Scholarship", "amount": "Full Exemption of Tuition: 2-year Programs: 3,200,000 yen/year 1-year Programs: 3,900,000 yen Stipend: 100,000 yen per month",
           "eligibility": "Scholarships are awarded competitively at the time of admission"},
     note="One tick in the application puts you in for all of them: the best pays all the tuition and 100,000 yen a month, others 30% to 100% of the tuition. African students can also get the Mitsui O.S.K. Lines one. The next round closes on 11 February, the last on 14 April. The courses are in English")
call("kdis-global-policy", "Global Policy Scholarship for Young Leaders", "KDI School of Public Policy and Management", KDIS + "&list_no=20429&nPage=1",
     host=["KR"], levels=["master"], fields=["social_sciences", "business_law"], full=True, covers=["tuition", "stipend", "travel"], amount=(1400000, 1400000, "KRW", "per_month"), opens="2026-12-21",
     who=("between", "Non-Recipient Countries (Non-ODA, Advanced Economy)", r"Recipient Countries \(ODA"), also=[KDIS + "&list_no=20256&nPage=1"], closes="to 16 April 2027, 18:00 (KST)",
     course="public policy, public administration, development studies, development, economics, political science, international relations, law, management, governance",
     says={"name": "Global Policy Scholarship for Young Leaders", "amount": "A monthly stipend of KRW 1.4 million throughout the residential period in Korea",
           "eligibility": "You must be a national of a Non-Recipient country (excluding the Republic of Korea) to be eligible"},
     note="It's for passports of richer countries, such as Canada, Poland or Chile, and a form from anyone else is deleted unread. It pays the whole tuition and KRW 2.5 million each way for travel. Any subject, any age")
call("imperial-public-health", "School of Public Health Master's Scholarships", "Imperial College London", "https://www.imperial.ac.uk/study/fees-and-funding/scholarships-search/school-of-public-health-masters-scholarships-20272028.php",
     host=["GB"], levels=["master"], fields=["health", "ict", "natural_sciences"], covers=["tuition"], closes="Friday 30 April 2027 at 23:59 (UK local time)",
     course="public health, epidemiology, global health, health, medicine, nursing, biostatistics, health data, environmental health",
     says={"name": "School of Public Health Master's Scholarships", "amount": "Master of Public Health (online) : One scholarship covering full tuition fees at either the Home or Overseas rate",
           "eligibility": "Applications are welcomed from candidates from the UK, EU and Overseas"},
     note="There are five. The one for the online Master of Public Health pays the whole fee wherever you're from. The four on campus pay only as much as the home fee, so an overseas student pays the difference. Apply for the course first")
call("nazarbayev-abay", "Abay Kunanbayev Scholarship", "Nazarbayev University", "https://apply.nu.edu.kz/international-students", host=["KZ"], levels=["bachelor", "master", "phd"], full=True, how="automatic",
     covers=["tuition", "insurance", "stipend"], closes=None, varies=True,
     says={"name": "Abay Kunanbayev Scholarship", "amount": "The scholarship covers your tuition, medical insurance and a monthly stipend for the whole length of your program",
           "eligibility": "Every international applicant is considered automatically"},
     note="Bachelor's applications for 2027 are open now, and the scholarship closes earlier than the course, so apply soon. The dates for master's and PhD courses aren't out yet. Everything is taught in English")
call("gssi-mathematics-phd", "Six funded PhDs in mathematics", "Gran Sasso Science Institute (GSSI)", "https://www.gssi.it/communication/news-events/item/26427-call-open-for-the-mathematics-phd-programme-at-gssi",
     host=["IT"], levels=["phd"], fields=["natural_sciences", "ict", "engineering"], category="studentship", full=True, covers=["stipend", "housing", "research"], closes="The application deadline is on January 12, 2027 at 3 p.m. (Italian time)",
     course="mathematics, applied mathematics, statistics, physics, computational science", only="mathematics in the natural, social and life sciences",
     says={"name": "Call open for the Mathematics PhD programme at GSSI", "amount": "six fully funded four-year postgraduate scholarships", "eligibility": "English is the official language of the program"},
     note="They come with free accommodation and a research allowance, and no teaching. A second round follows only if places are left")
call("aubg-distinguished", "AUBG Distinguished Scholarship", "American University in Bulgaria", "https://www.aubg.edu/admissions/bachelors/cost-aid/scholarships/",
     host=["BG"], levels=["bachelor"], fields=["business_law", "social_sciences", "ict", "arts_humanities", "natural_sciences"], covers=["tuition"], off=100, how="automatic", closes="Regular Admission May 15", year=2027,
     also=["https://www.aubg.edu/admissions/bachelors/how-to-apply/"],
     says={"name": "AUBG Distinguished Scholarship", "amount": "AUBG will award nine full-tuition scholarships to outstanding students for Fall 2027",
           "eligibility": "Every applicant is automatically reviewed for these scholarships"},
     note="There's no separate form. It goes to the best school results and test scores, so apply by the first closing date, 15 January: the others are 15 March and 15 May. It pays the tuition, not your room and food")
call("constructor-achievement", "Academic Achievement Scholarship", "Constructor University", "https://constructor.university/scholarships",
     host=["DE"], levels=["bachelor", "master"], covers=["tuition"], how="automatic", amount=(None, 11000, "EUR", "per_year"), closes=None, varies=True,
     fields=["ict", "engineering", "natural_sciences", "business_law", "social_sciences"],
     says={"name": "Academic Achievement Scholarship", "amount": "Partial tuition coverage – up to €11,000 per academic year",
           "eligibility": "All students applying to bachelor’s and master’s programs are considered for an academic achievement scholarship based on their school grade point average (GPA)"},
     note="There's no separate form: they tell you the amount as soon as you're admitted for autumn 2027. It takes part of the tuition off, and you pay the rest and your living costs")
CAM = "https://www.mastercardfoundation.fund.cam.ac.uk/"
call("cambridge-mastercard", "Mastercard Foundation Scholars Program at the University of Cambridge", "Mastercard Foundation and the University of Cambridge", CAM + "apply/how-apply",
     host=["GB"], levels=["master"], who="africa", kind="foundation", full=True, covers=["tuition", "living", "visa", "insurance", "travel"], at="University of Cambridge",
     closes="Wednesday 6 January 2027", also=[CAM + "faq", CAM + "apply/eligibility", "https://www.postgraduate.study.cam.ac.uk/funding"],
     says={"name": "Mastercard Foundation Scholars Program", "amount": "We aim to cover everything you need to pursue your master’s and get the most out of your time in Cambridge",
           "eligibility": "Be from, and live in, an African country"},
     note="It takes any full-time master's except the MBA, MAcc, MCL and MFin. Each course has its own funding deadline, and those of 8 December are over: pick one whose page says 6 January, and have your references in by then. It's not for people who also hold a British passport")
call("cambridge-funding", "University of Cambridge funding for postgraduates", "University of Cambridge", "https://www.postgraduate.study.cam.ac.uk/funding",
     host=["GB"], levels=["master", "phd"], how="automatic", covers=["tuition", "stipend"], closes="Wednesday 6 January 2027",
     says={"name": "Postgraduate Funding", "amount": "you'll be considered for a range of funds based on the information you have entered in your application", "eligibility": "Almost all funding is reserved for incoming students"},
     note="Tick 'I wish to apply for funding' in the course application, and one form puts you in for every university fund you fit, from part of the fee to all your costs. Each course has its own funding deadline, and those of 8 December are over")
call("felix-soas", "Felix Scholarship at SOAS", "Felix Scholarship Trust", "https://www.soas.ac.uk/study/student-life/finance/scholarships/felix-scholarships",
     host=["GB"], levels=["master", "phd"], who=["IN"], kind="foundation", fields=["arts_humanities", "social_sciences", "business_law"], full=True, covers=["tuition", "stipend", "travel"], at="SOAS University of London",
     closes="You must submit your application no later than 11:59 AM UK local time on 26 February 2027",
     says={"name": "Felix Scholarships", "amount": "The Felix Scholarship covers the full cost of tuition fees, living costs and a return air fare", "eligibility": "Felix Scholarships are available to Indian nationals"},
     note="You need a first class bachelor's and at least a conditional offer from SOAS by 26 February. Offers can take four weeks, so apply for the course in January")
call("mps-solar-system", "PhD positions in the Solar System School", "Max Planck Institute for Solar System Research", "https://www.mps.mpg.de/phd/applynow",
     host=["DE"], levels=["phd"], fields=["natural_sciences"], kind="other", category="studentship", full=True, covers=["stipend"], closes="2027 February 1 Latest deadline for submission of application", year=("February 1", 2027),
     course="physics, chemistry, geosciences, geology, geophysics, astronomy, space science",
     says={"name": "PhD positions: Call for applications in 2027", "amount": "Successful applicants will be offered a 3,5-year doctoral support contract", "eligibility": "They must have, or must be about to obtain, an M.Sc. degree or equivalent in physics, chemistry, geosciences or a related field"},
     note="It's a paid contract for three and a half years. If you miss 1 February, the next closing dates are 1 June and 1 October 2027")


def toronto(ref, dept, closes, course, more=""):
    call("toronto-engineering-" + ref, "Guaranteed funding for research master's and PhD students in " + dept, "University of Toronto", TORONTO + "money-matters/",
         host=["CA"], levels=["master", "phd"], fields=["engineering"], category="studentship", full=True, how="automatic", covers=["tuition", "stipend"], amount=(20000, 31000, "CAD", "per_year"),
         closes=closes, also=[TORONTO + "how-to-apply/"], only="the MASc and the PhD, not the MEng", course=course,
         says={"name": "Guaranteed funding for MASc and PhD students",
               "amount": "After tuition and fees, MASc candidates receive at least $20,000/year for two years and PhD candidates receive at least $31,000/year",
               "eligibility": "provide financial support to all MASc and PhD students to cover tuition and contribute to living costs"},
         note=PLACE + "The money named is what's left for living once tuition is paid" + more)


toronto("electrical", "electrical and computer engineering", "Electrical & Computer Engineering January 7, 2027", "electrical, electronics, computer engineering, software engineering, telecommunication, control, power engineering")
toronto("aerospace", "aerospace engineering", "Aerospace Engineering January 8, 2027 for payment to SGS", "aerospace, aeronautical, aviation, mechanical, robotics", ". Pay the fee by 8 January, then you have until 15 January for the papers")
toronto("chemical", "chemical engineering", "Chemical Engineering February 1, 2027 Second round deadline: March 15, 2027", "chemical, process engineering, food engineering, petroleum, environmental engineering, materials, biotechnology", ". The first round closes on 1 February: aim for that one")
toronto("materials", "materials science and engineering", "Materials Science & Engineering February 1, 2027", "materials, metallurg, chemistry, physics, mechanical, manufacturing")
toronto("civil", "civil and mineral engineering", "Civil & Mineral Engineering February 2, 2027", "civil, construction, structural, geotechnical, transport, water, hydraulic, environmental engineering, mining, mineral, surveying")
toronto("biomedical", "biomedical engineering", "Biomedical Engineering February 28, 2027 Second round deadline: May 31, 2027", "biomedical, biotechnology, medical laboratory, electrical, mechanical, chemical, biology, medicine", ". The first round closes on 28 February: aim for that one")
call("toronto-biochemistry", "Guaranteed funding for master's and PhD students in biochemistry", "University of Toronto", "https://biochemistry.utoronto.ca/graduate-stipends",
     host=["CA"], levels=["master", "phd"], fields=["natural_sciences", "health"], category="studentship", full=True, how="automatic", covers=["tuition", "stipend", "insurance"], amount=(30416, 33569, "CAD", "per_year"),
     closes="Regular Admission Deadline: March 31, 2027", also=["https://biochemistry.utoronto.ca/application-deadlines"], only="degrees in biochemistry", course="biochemistry, molecular biology, genetics, biotechnology, chemistry, biology, pharmacy, biomedical",
     says={"name": "Graduate Stipends", "amount": "International Students: $30,416.28 living allowance", "eligibility": "Graduate Stipends cover the cost of tuition+incidental fees and provide a basic living allowance"},
     note="A professor in the department has to agree to sponsor you before you apply, and signs a form: write to them now. The early round closes on 15 January")
call("toronto-medical-biophysics", "Guaranteed funding for master's and PhD students in medical biophysics", "University of Toronto", "https://medbio.utoronto.ca/program-fees-and-stipends",
     host=["CA"], levels=["master", "phd"], fields=["natural_sciences", "health"], category="studentship", full=True, how="automatic", covers=["tuition", "stipend", "insurance"], amount=(30416, 33569, "CAD", "per_year"),
     closes="January 22, 2027 Late March 2027", also=["https://medbio.utoronto.ca/admission-requirements-and-deadlines"], year=None, only="degrees in medical biophysics",
     course="biology, biochemistry, chemistry, computer science, genetics, immunology, medicine, physics, biotechnology, biomedical, medical laboratory",
     says={"name": "Program Fees and Stipends", "amount": "All graduate students in Medical Biophysics are guaranteed a minimum stipend", "eligibility": "The Department strongly encourages all International students to apply directly to the PhD program"},
     note="It pays the tuition and at least 30,416 Canadian dollars a year to live on (33,569 for a PhD). From abroad, apply for the PhD, even straight after a bachelor's: the master's needs a supervisor who agrees to pay your fees first")
call("toronto-medical-science", "Guaranteed funding for master's and PhD students in medical science", "University of Toronto, Institute of Medical Science", "https://ims.utoronto.ca/international-supervision-funding-awards",
     host=["CA"], levels=["master", "phd"], fields=["health", "natural_sciences"], category="studentship", full=True, how="automatic", covers=["tuition", "stipend", "insurance"], amount=(31364, 34517, "CAD", "per_year"),
     closes="September 2027 Admission June 1, 2027 March 15 , 2027", year=("March 15 , 2027", None), also=["https://ims.utoronto.ca/application-deadlines-and-requirements"], at="University of Toronto", only="degrees in medical science",
     course="medicine, public health, nursing, pharmacy, medical laboratory, biology, biochemistry, physiology, biomedical, neuroscience, health, epidemiology",
     says={"name": "International Supervision, Funding & Awards", "amount": "The minimum annual stipend for new and continuing international students in the MSc program is $31,364.28 living allowance + tuition fees",
           "eligibility": "An IMS graduate supervisor guaranteeing their willingness to supervise and fund you"},
     note="From abroad you apply by 15 March (1 February to be looked at early). You need a letter from a supervisor there saying they'll take you and fund you: write to them now")
call("mcgill-biochemistry", "Guaranteed funding for master's and PhD students in biochemistry", "McGill University", "https://www.mcgill.ca/biochemistry/graduate-studies/current-students/fundingopportunities",
     host=["CA"], levels=["master", "phd"], fields=["natural_sciences", "health"], category="studentship", full=True, how="automatic", covers=["tuition", "stipend", "insurance"], amount=(23321, 24821, "CAD", "per_year"),
     closes="FALL September 15 January 15", year=("January 15", 2027), also=["https://www.mcgill.ca/gradapplicants/program/biochemistry"], only="degrees in biochemistry",
     course="biochemistry, molecular biology, genetics, biotechnology, chemistry, biology, pharmacy, biomedical",
     says={"name": "minimum annual stipend for the 2026-2027 academic year", "amount": "MSc $ 23,321 Base Living Allowance + Tuition + Student Fees + Insurance",
           "eligibility": "the Department of Biochemistry offers a Tuition Support to eligible International M.Sc. and Ph.D. students"},
     note=PLACE + "From abroad you apply by 15 January")
call("mcgill-biomedical-phd", "Guaranteed funding for PhD students in biological and biomedical engineering", "McGill University", "https://www.mcgill.ca/bbme/programs/funding",
     host=["CA"], levels=["phd"], fields=["engineering", "health", "natural_sciences"], category="studentship", full=True, how="automatic", covers=["tuition", "stipend"], amount=(25000, 25000, "CAD", "per_year"),
     closes="FALL September 15 January 15", year=("January 15", 2027), also=["https://www.mcgill.ca/gradapplicants/program/biological-and-biomedical-engineering"], only="the PhD in biological and biomedical engineering",
     course="biomedical, biotechnology, electrical, mechanical, computer, chemical, biology, medicine, medical laboratory",
     says={"name": "Doctoral Students Minimum Annual Funding", "amount": "All thesis Master’s and Doctoral students are guaranteed support under our minimum-stipend policy", "eligibility": "Students starting at PhD1 have funding guaranteed for 4 years"},
     note=PLACE + "It covers the fees and at least 25,000 Canadian dollars a year to live on. From abroad you apply by 15 January")
call("mcgill-cell-biology", "Guaranteed funding for master's and PhD students in cell biology", "McGill University", "https://www.mcgill.ca/anatomy/graduate/funding",
     also=["https://www.mcgill.ca/anatomy/graduate/applying"], host=["CA"], levels=["master", "phd"], fields=["natural_sciences", "health"], category="studentship", full=True, covers=["tuition", "stipend"], how="automatic",
     closes="Fall 2027 January 15, 2027", only="the MSc with a thesis and the PhD in cell biology", course="cell biology, anatomy, developmental biology, molecular biology",
     says={"name": "Funding and Support Full-time MSc-Thesis and PhD graduate students", "amount": "will receive funding to support for their living expenses, tuition and fees",
           "eligibility": "all students will receive the Base Living Allowance + Tuition and Student Fees every year"},
     note="15 January 2027 is the international deadline for autumn 2027. The funding is guaranteed for two years of an MSc and five of a PhD")
call("ubc-earth-ocean", "Guaranteed funding for research master's students in earth, ocean and atmospheric sciences", "The University of British Columbia", "https://www.eoas.ubc.ca/grads/funding",
     host=["CA"], levels=["master"], fields=["natural_sciences"], category="studentship", how="automatic", covers=["living", "tuition"], amount=(31793, 31793, "CAD", "per_year"), off=100,
     closes="International Applicants Application Deadline 15 January 2027", also=["https://www.grad.ubc.ca/prospective-students/graduate-degree-programs/master-of-science-geological-sciences"],
     only="master's with a thesis in geology, geophysics, oceanography and atmospheric science", course="geology, geological, geophysics, earth science, hydrology, hydrogeology, meteorology, climate, oceanography, marine, environmental science, mining",
     says={"name": "Minimum Funding", "amount": "Master minimum stipend: $31,793.40 CDN is guaranteed for the first 2 years, as well as tuition coverage for the first year", "eligibility": "All thesis-based graduate students are offered stipends based on their level of study"},
     note=PLACE + "It pays the first year's tuition and part of the second's")
call("queens-biology", "Funding for every master's and PhD student in biology", "Queen's University at Kingston", "https://biology.queensu.ca/current-students/graduate-students/fees-and-funding-0",
     host=["CA"], levels=["master", "phd"], fields=["natural_sciences"], category="fellowship", closes=None, varies=True, how="automatic", covers=["living", "tuition"], amount=(25750, 27750, "CAD", "per_year"),
     says={"name": "Fees and Funding", "amount": "$25,750 / year for MSc students for two years", "eligibility": "Funding is guaranteed for both domestic and international students"},
     note="There's no extra form. Write to a professor whose work fits yours, and check the programme's closing date first", only="degrees in biology", course="biology, biological sciences, ecology, genetics, zoology, botany, microbiology")
call("guelph-biological-science", "Funding for every research master's and PhD student in biological science", "University of Guelph", "https://www.uoguelph.ca/cbs/graduate/how-fund-your-studies",
     host=["CA"], levels=["master", "phd"], fields=["natural_sciences", "health"], category="fellowship", closes=None, varies=True, how="automatic", covers=["living"], amount=(24259, 28259, "CAD", "per_year"),
     says={"name": "Funding Your Studies", "amount": "the minimum stipend (effective Fall 2026) is $24,259 per year for a full-time MSc student and $28,259 per year for a full-time PhD student",
           "eligibility": "Graduate students in CBS who undertake a research-based thesis on a full-time basis are guaranteed a minimum salary or stipend"},
     note="You pay the tuition out of it. Write to a professor whose work fits yours, and check the programme's closing date first", only="degrees in biological science with a thesis",
     course="biology, biological sciences, molecular biology, genetics, microbiology, botany, zoology, ecology, nutrition, human health, biochemistry")
call("guelph-environmental-sciences", "Guaranteed funding for master's and PhD students in environmental sciences", "University of Guelph", "https://ses.uoguelph.ca/node/2386",
     host=["CA"], levels=["master", "phd"], fields=["natural_sciences", "agriculture"], category="fellowship", covers=["living", "tuition"], amount=(19500, 20500, "CAD", "per_year"), closes=None, varies=True, how="automatic",
     only="its MSc and PhD in environmental sciences", course="environmental science, ecology, soil science",
     says={"name": "Guaranteed Minimum Yearly funding in the School of Environmental Sciences", "amount": "PhD students will be guaranteed minimum funding of $20,500 per year for 4 years",
           "eligibility": "All MSc and PhD full-time students will receive funding while registered full-time"},
     note="International master's students get at least $19,500 a year for two years, with tuition paid out of it. PhD students with an A- average also get $12,500 towards the higher tuition. The MES, a shorter master's, isn't funded")
call("guelph-computer-science", "Funding for every MSc student in computer science", "University of Guelph", "https://uoguelph.ca/computing/graduates-graduate-programs/msc-computer-science",
     host=["CA"], levels=["master"], fields=["ict"], category="fellowship", closes="Fall 2027: International: March 1, 2027", how="automatic", covers=["living", "tuition"], amount=(20000, 20000, "CAD", "per_year"),
     says={"name": "Guaranteed Funding", "amount": "a minimum funding stipend of $20,000 per year (maximum 2 years) is guaranteed to all international and domestic M.Sc. students",
           "eligibility": "who are able to secure a graduate faculty advisor and admission to the program"},
     note="A professor there has to agree to supervise you first: write to them now", only="the MSc in computer science", course="computer science, software engineering, information technology, information systems, computer engineering, artificial intelligence, data science")
call("waterloo-recreation", "Funding for every research master's student in recreation and leisure studies", "University of Waterloo", "https://uwaterloo.ca/recreation-and-leisure-studies/current-graduate-students/funding-awards",
     host=["CA"], levels=["master"], fields=["social_sciences"], category="fellowship", closes=None, varies=True, how="automatic", covers=["living", "tuition"], amount=(15348, 15348, "CAD", "per_year"),
     says={"name": "FUNDING", "amount": "for a minimum total of $30,696 ($15,348 per year)", "eligibility": "Full-time domestic and international students enrolled in the thesis-based master’s program are guaranteed funding"},
     note="For the master's with a thesis. Check the programme's own closing date first", only="the MA with a thesis in recreation and leisure studies", course="tourism, hospitality, recreation, leisure, sport, event management")

# ---------- sponsors at home: they pay for a place abroad ----------
call("ptdf-overseas", "PTDF Overseas Postgraduate Scholarship 2027", "Petroleum Technology Development Fund, Nigeria", "https://scholarship.ptdf.gov.ng/guidelines",
     host=["GB", "DE", "FR", "MY"], levels=["master", "phd"], who=["NG"], kind="government", apply_url="https://scholarship.ptdf.gov.ng/", full=True,
     covers=["tuition", "living", "travel", "insurance"], fields=["engineering", "natural_sciences", "ict", "business_law"], only="courses that matter to the oil, gas and energy industry",
     closes="The closing date for applications is 10th February 2027",
     says={"name": "invites applicants for its 2027 Overseas MSc and PhD Scholarships",
           "amount": "Return flight tickets Health insurance Tuition and bench fees (where applicable) Allowances for accommodation and living expenses",
           "eligibility": "Possess a minimum of Second Class Upper (2.1) in the first degree, or a Second Class Lower (2.2) with relevant industry experience"},
     note="You need your NYSC certificate, five O'level credits with English and maths, a local government letter and a verified NIN: verify the NIN first, it can take days. Choose a course at a university on the Fund's list. "
          "UK doctorates are split between the UK and the Fund's university in Kaduna. One application only: a second one disqualifies you")
call("inlaks-scholarship", "Inlaks Scholarship 2027", "Inlaks Shivdasani Foundation", "https://inlaksfoundation.org/opportunities/scholarship/",
     host=["GB", "US"] + EEA, levels=["master", "phd"], who=["IN"], kind="foundation", also=["https://onlineapplication.inlaksfoundation.org/Application/IndexTemp"], apply_url="https://onlineapplication.inlaksfoundation.org/Application/IndexTemp",
     fields=["natural_sciences", "social_sciences", "arts_humanities", "education", "agriculture"], full=True, amount=(120000, 120000, "USD", "total"), covers=["tuition", "living", "travel", "insurance"], age=30,
     opens="2027-02-15", closes="Applications close: 30 March", year=2027,
     says={"name": "Inlaks Scholarships are awarded across a wide range of subjects to young Indian graduates",
           "amount": "covers tuition fees, living expenses, one-way travel, visa costs and health allowance, up to USD 120,000",
           "eligibility": "The applicant must be an Indian passport holder who is resident in India at the time of application"},
     note="Not for engineering, computer science, business, management or medicine. You need the university's offer before you apply, and marks of 65% (arts, social sciences, law) or 70% (science, maths). The form is done in one sitting: it can't be saved")

# ---------- the United States ----------
call("wesleyan-african-scholars", "Wesleyan African Scholars Program", "Wesleyan University", "https://www.wesleyan.edu/admission/informationfor/international.html",
     host=["US"], levels=["bachelor"], who="africa", full=True, covers=["tuition", "stipend"], closes="Regular Decision – January 15, 2027", how="automatic",
     says={"name": "Wesleyan African Scholars Program", "amount": "full scholarships for four years of undergraduate study",
           "eligibility": "Financial aid applicants who are citizens or permanent residents of any of Africa’s 54 countries will be considered"},
     note="No separate form: apply for a place and ask for financial aid by the closing date",
     aid="Apply by the date anyway: Wesleyan also takes the ISFAA form")
call("wesleyan-freeman-asian", "Wesleyan Freeman Asian Scholarship Program", "Wesleyan University", "https://www.wesleyan.edu/admission/informationfor/international.html",
     host=["US"], levels=["bachelor"], who=["CN", "HK", "ID", "JP", "MY", "PH", "SG", "KR", "TW", "TH", "VN"], full=True, covers=["tuition", "stipend"],
     closes="Regular Decision – January 15, 2027", how="automatic",
     says={"name": "Wesleyan Freeman Asian Scholarship Program", "amount": "full scholarships for four years of undergraduate study",
           "eligibility": "citizens or permanent residents of China, Hong Kong, Indonesia, Japan, Malaysia, the Philippines, Singapore, South Korea, Taiwan, Thailand, and Vietnam"},
     note="No separate form: apply for a place and ask for financial aid by the closing date",
     aid="Apply by the date anyway: Wesleyan also takes the ISFAA form, and says it's being flexible on every aid date")
# colleges that meet all the need a student can show, whatever their citizenship: the aid is asked for with the application
NEED = "It isn't a full scholarship for everyone: the college works out what your family can pay and covers the rest. Ask for aid when you apply, not after"
call("colgate-need", "Need-based aid for international students", "Colgate University", "https://www.colgate.edu/admission-aid/apply/international-applicants",
     host=["US"], levels=["bachelor"], category="grant", covers=["tuition", "housing", "living"], closes="Regular Decision Application Deadline: Jan. 15", year=2027,
     says={"name": "International Applicants", "amount": "Colgate meets 100% of demonstrated financial need for every admitted student, including those who would require a full financial package",
           "eligibility": "To be considered for financial aid, international applicants must submit the CSS Profile by the application deadline"}, note=NEED,
     aid="Apply by the date anyway: the aid form is due by 1 February, and it's free this year")
call("denison-need", "Need-based aid for international students", "Denison University", "https://denison.edu/campus/admission/international-applicant-financial-aid",
     host=["US"], levels=["bachelor"], category="grant", covers=["tuition", "housing", "living"], closes="Regular Decision: January 15", year=2027,
     says={"name": "International Applicant Financial Aid", "amount": "We meet 100% of all demonstrated need",
           "eligibility": "international students are eligible for the same"}, note=NEED + ". The aid form is free")
call("lafayette-need", "Need-based aid for international students", "Lafayette College", "https://admissions.lafayette.edu/apply/international-students/",
     host=["US"], levels=["bachelor"], category="grant", covers=["tuition", "housing", "living"], closes="Regular Decision and Early Decision II applications are due by January 15", year=2027,
     says={"name": "International Applicants", "amount": "need of all admitted students, both domestic and international"}, note=NEED,
     aid="Apply by the date anyway, then ask Lafayette about its own aid form")
call("grinnell-need", "Need-based aid for international students", "Grinnell College", "https://www.grinnell.edu/admission/apply/international",
     host=["US"], levels=["bachelor"], category="grant", covers=["tuition", "housing", "living"], closes="RD Jan. 15 Jan. 15", year=2027,
     says={"name": "International Financial Aid Packaging Policy", "amount": "Grinnell is committed to meeting 100% of institutionally determined need for all admitted international students who complete a financial aid application by the deadline",
           "eligibility": "Outstanding international applicants may be considered for merit scholarships, regardless of their financial need profile"},
     note=NEED + ". Applying is free, and so is Grinnell's own aid form",
     aid="Use the aid form in Grinnell's own portal instead")
call("gettysburg-need", "Need-based aid for international students", "Gettysburg College", "https://www.gettysburg.edu/admissions-aid/international-students/financial-aid-international-students",
     host=["US"], levels=["bachelor"], category="grant", covers=["tuition", "housing", "living"], closes="Regular Decision: January 15", year=2027,
     says={"name": "Financial Aid", "amount": "We strive to meet the demonstrated financial need for all admitted international students"},
     note="Money is limited and many people ask. The college works out what your family can pay and tries to cover the rest. Ask when you apply: you can't ask in a later year")
call("macalester-turck", "Charles J. Turck Presidential Honor Scholarship", "Macalester College", "https://www.macalester.edu/financial-aid/apply/international/",
     host=["US"], levels=["bachelor"], also=["https://www.macalester.edu/admissions/deadlines/"], how="automatic", amount=(None, 40000, "USD", "per_year"), covers=["tuition"],
     closes="This is your deadline! Application Deadline Friday, January 15", year=2027,
     says={"name": "Charles J. Turck Presidential Honor Scholarship", "amount": "The scholarship ranges up to $40,000 USD per year",
           "eligibility": "Every international applicant is automatically considered for the Turck Scholarship"},
     note="If you need more than that, ask for need-based aid with your application. The college's own form (ISAFA) stands in for the CSS Profile",
     aid="Apply for the place by the date anyway: Macalester has moved its date for the aid form to 31 January")
call("st-olaf-international", "Grants and scholarships for international students", "St. Olaf College", "https://wp.stolaf.edu/financialaid/how-to-apply-for-financial-aid-international/",
     host=["US"], levels=["bachelor"], also=["https://wp.stolaf.edu/admissions/apply/"], category="tuition_discount", covers=["tuition"], closes="Regular Decision January 15", year=2027,
     says={"name": "International Student Grant", "amount": "Non-UWC students can receive up to 100% of tuition in St. Olaf institutional need based grants + merit scholarships",
           "eligibility": "Degree-seeking students are also automatically considered for international scholarships"},
     note="It can pay the tuition, not your room and meals. Merit awards need no form; for a need-based grant, send the free ISFAA form",
     aid="Send the ISFAA form instead, which St. Olaf also takes")
call("whitman-need", "Need-based aid for international students", "Whitman College", "https://www.whitman.edu/admission-and-aid/applying-to-whitman/international-students/financial-aid",
     host=["US"], levels=["bachelor"], category="grant", covers=["tuition", "housing", "living"], also=["https://www.whitman.edu/admission-and-aid/applying-to-whitman/first-year-students/deadlines"],
     closes="Regular Decision: Jan. 15", year=2027,
     says={"name": "International Applicant Financial Aid", "amount": "Whitman will meet 100% of demonstrated need for international students who are offered admission",
           "eligibility": "Whitman College provides both need-based and merit-based scholarships to assist international students in financing a college education"},
     note=NEED + ". Whitman's own aid form is free. It says fewer than two in a hundred of the international students who need everything paid are offered a place")
call("fandm-need", "Need-based aid for international students", "Franklin & Marshall College", "https://www.fandm.edu/apply/international-student-admission/",
     host=["US"], levels=["bachelor"], category="grant", covers=["tuition", "housing", "living"], closes="Regular Decision* January 15", year=2027,
     says={"name": "International Student", "amount": "we will meet 100% of your institutionally determined financial need for all four years"}, note=NEED,
     aid="Send the Application for Financial Assistance instead, which the college also takes")
call("holy-cross-international-need", "Need-based aid for international students at Holy Cross", "College of the Holy Cross", "https://www.holycross.edu/admissions-aid/tuition-financial-aid/financial-aid",
     also=["https://www.holycross.edu/admissions-aid/how-to-apply/international-students"], host=["US"], levels=["bachelor"], without=["US"], category="grant", covers=["tuition", "housing", "living"],
     closes='Non-binding "Regular Decision": January 15', year=2027,
     aid="Apply for the place by the date anyway, and file it once it reopens: Holy Cross's date for it is 1 February",
     says={"name": "International Students", "amount": "Holy Cross meets 100% of demonstrated financial need at time of admission for all admitted international students",
           "eligibility": "Funding is limited, so financial aid for international applicants is very competitive"},
     note=NEED + ". Money for students from abroad is limited, so it's very competitive")
call("dickinson-international-aid", "Need-based aid for international students at Dickinson", "Dickinson College", "https://www.dickinson.edu/info/20045/admissions/1179/international_scholarships_and_financial_aid", also=["https://www.dickinson.edu/quickfacts"],
     host=["US"], levels=["bachelor"], category="grant", covers=["tuition"], closes="Regular Decision: January 15", year=2027, aid="Send the ISFAA form instead, which Dickinson accepts",
     says={"name": "International Scholarships and Financial Aid", "amount": "the amount of available need-based financial aid is limited, and students will be expected to contribute to their educational expenses", "eligibility": "Dickinson College is proud to offer an array of financial options for international students"},
     note="Asking for aid counts when they decide on your place, and money is limited. You always pay the health insurance, $2,500, yourself")
call("trinity-texas-international", "International Student Scholarship at Trinity University, Texas", "Trinity University, Texas", "https://trinity.edu/admissions/aid/types/scholarships/international-scholarship",
     host=["US"], levels=["bachelor"], covers=["tuition"], closes="Apply through Regular Decision: February 1", year=2027,
     says={"name": "International Student Scholarship", "amount": "Cost of Attendance - Expected Family Contribution = Demonstrated Financial Need", "eligibility": "Undergraduate, entering first-year and transfer international students"},
     note="What you get depends on what your family can pay. Send Trinity's own aid form and the Statement of Financial Responsibility by the same day")
call("depauw-rector", "Rector Scholarship and merit awards for international students", "DePauw University",
     "https://www.depauw.edu/admission-aid/apply/international-applicants/international-students/scholarships-and-financial-aid-for-international-students/",
     host=["US"], levels=["bachelor"], how="automatic", category="tuition_discount", covers=["tuition"], off=100, also=["https://www.depauw.edu/admission-aid/apply/international-applicants/application-checklist/"],
     closes="Regular Decision Feb. 1", year=2027,
     says={"name": "Rector Scholarship", "amount": "the Rector scholarship provides full tuition scholarship",
           "eligibility": "DePauw provides generous merit scholarships and financial aid grants to international students"},
     note="There's no application fee. Full tuition goes to about the best five in a hundred applicants, and others can get part of it. For help based on need, send DePauw's own finances form with your application")
call("clark-presidential", "Presidential Scholarship at Clark University", "Clark University", "https://www.clarku.edu/financial-aid/scholarships/",
     also=["https://www.clarku.edu/financial-aid/apply/international-students/"], host=["US"], levels=["bachelor"], full=True, covers=["tuition", "housing", "living"], how="automatic",
     closes="Regular Decision January 15", year=2027,
     says={"name": "Presidential Scholarship", "amount": "This scholarship covers full tuition, as well as on-campus housing and meals for all four years",
           "eligibility": "All admitted students will be considered by the scholarship committee"},
     note="About five a year. No extra form, but send Clark's finances form: Clark refuses admission if you need more than its merit awards can cover. Fees, books, insurance and travel aren't covered")
call("maryville-global-scholar", "Global Scholar Award", "Maryville College", "https://www.maryvillecollege.edu/international/admissions/costs/",
     host=["US"], levels=["bachelor"], without=["US"], off=100, covers=["tuition"], closes="Global Scholar Award & Fellowships – January 15", year=2027,
     says={"name": "Global Scholar Award", "amount": "Full-Tuition ($41,300)", "eligibility": "Awarded to one first-year international student per year"},
     note="One student a year wins it. Apply for admission first, then send the separate award form in your MaryVille portal by 15 January, and do an online interview. You must live on campus; it doesn't pay room or food")
call("coe-global-leadership", "Global Leadership Scholarship", "Coe College", "https://coe.edu/admission/international-students/tuition-fees-scholarships",
     host=["US"], levels=["bachelor"], without=["US"], off=100, covers=["tuition"], closes="Application deadline: February 15, 2027",
     says={"name": "Global Leadership Scholarship (Full-Tuition)", "amount": "a full-tuition scholarship worth up to four years of tuition support", "eligibility": "First-time eligible students must be non-U.S. citizens attending high school outside the United States"},
     note="You must be at a secondary school outside the United States. One student a year wins it. Coe looks at everyone else who applies for up to $16,000 a year. There's a scholarship form as well as the admission one, and you must live on campus")
call("soka-opportunity-plan", "Soka Opportunity Plan", "Soka University of America", "https://www.soka.edu/soka-opportunity-plan",
     also=["https://www.soka.edu/admission_aid/applying-to-soka.aspx", "https://www.soka.edu/admissions-aid/aid-international-undergraduate-students"],
     host=["US"], levels=["bachelor"], off=100, covers=["tuition"], closes="Regular Admission Jan 15", year=2027,
     says={"name": "Soka Opportunity Plan", "amount": "Full tuition coverage for family incomes of $200,000 or less",
           "eligibility": "Be a domestic or international student working toward your first bachelor’s degree"},
     note="Your family's total income must be $200,000 or less for full tuition. Send Soka's own aid form too: its priority date is 15 February and its last day 2 March 2027")
call("hobart-william-smith-merit", "Merit and need-based aid for international students", "Hobart and William Smith Colleges",
     "https://www.hws.edu/admissions/tuition-scholarships-and-aid/international-student-financial-aid.aspx", host=["US"], levels=["bachelor"], how="automatic", covers=["tuition"],
     amount=(None, 40000, "USD", "per_year"), also=["https://www.hws.edu/admissions/apply/international-students.aspx"], closes="Fall 2027 Regular Decision February 1, 2027",
     says={"name": "Financial Aid for International Students", "amount": "Merit scholarships are awarded at the time of admission and can be as much as $40,000 per year",
           "eligibility": "Highly competitive applicants may be considered for a full tuition scholarship"},
     note="Everyone sends a form about their family's money. The colleges' own form (ISDOF) stands in for the CSS Profile",
     aid="Send the ISDOF form instead, which the college also takes")
call("lake-forest-merit", "Merit award for international students", "Lake Forest College", "https://www.lakeforest.edu/admissions/financial-aid/financial-aid-for-international-students",
     host=["US"], levels=["bachelor"], how="automatic", covers=["tuition"], amount=(None, 37000, "USD", "per_year"), closes="Regular Decision - February 15", year=2027,
     says={"name": "Financial Aid for International Students", "amount": "International students offered admission may receive a merit-based award of up to $37,000 per year",
           "eligibility": "You may receive additional funds by applying for need-based financial aid"},
     note="To ask for more because of need, send the College Board's CSS Profile by the same day. It's free this year",
     aid="You'd still have a month to send it")
call("wooster-deans-scholar", "Dean's Scholar award", "The College of Wooster", "https://wooster.edu/scholarship-aid/merit-scholarships",
     host=["US"], levels=["bachelor"], how="automatic", covers=["tuition"], amount=(25000, 43000, "USD", "per_year"), also=["https://wooster.edu/admissions/international"],
     closes="Regular Decision ( Standard Timeline ) February 15", year=2027,
     says={"name": "Dean's Scholar", "amount": "Dean's Scholar $25,000 – $43,000", "eligibility": "Eligible applicants are new entering domestic and international First-Year students"},
     note="The college's own financial aid forms are free. Its full-tuition award for this year has closed")
call("beloit-merit", "Merit scholarships for international students", "Beloit College", "https://www.beloit.edu/admission/tuition-aid/international-student-aid/",
     host=["US"], levels=["bachelor"], how="automatic", covers=["tuition"], amount=(None, 50000, "USD", "per_year"), also=["https://www.beloit.edu/admission/apply/application-deadlines/"],
     closes="Regular Decision January 15", year=2027,
     says={"name": "Merit Based Scholarships", "amount": "All international applicants are considered for merit scholarships that can total up to $50,000 per year",
           "eligibility": "additional financial assistance is available on a competitive basis"},
     note="A few full-tuition awards go to strong applicants who also need the money. Beloit says it doesn't pay for everything. Its own aid form is free",
     aid="Use the aid form on Beloit's own applicant page instead")
call("luther-merit", "Academic merit scholarships for international students", "Luther College", "https://www.luther.edu/admission-aid/how-to-apply/international/financial-aid",
     host=["US"], levels=["bachelor"], how="automatic", covers=["tuition"], amount=(None, 39000, "USD", "per_year"), closes=None,
     says={"name": "Academic Merit Scholarships", "amount": "Current academic scholarships are valued at up to $39,000 per academic year",
           "eligibility": "Students are automatically considered for academic merit scholarships"},
     note="Need-based aid is decided from the same application, with no form and no closing date. A job on campus is guaranteed. The college puts a year's whole cost at about $78,700")
call("iwu-merit", "Merit scholarships for international students", "Illinois Wesleyan University", "https://www.iwu.edu/international/scholarships.html",
     host=["US"], levels=["bachelor"], how="automatic", covers=["tuition"], also=["https://www.iwu.edu/international/admission.html"], amount=(None, 38000, "USD", "per_year"),
     closes="The preferred international application deadline for the fall semester is March 15th", year=2027,
     says={"name": "Merit-Based Scholarships", "amount": "Students can receive up to $38,000 per year in merit scholarships and are renewable for up to four years",
           "eligibility": "Students who complete the admissions application are automatically considered for scholarships"},
     note="There's no separate form. For more help, send the CSS PROFILE by 1 March")
call("usf-green-and-gold", "Green and Gold Waiver Awards for first-year international students", "University of South Florida",
     "https://www.usf.edu/admissions/international/admission-information/cost-of-attendance/scholarships.aspx", host=["US"], levels=["bachelor"], how="automatic",
     amount=(5000, 11000, "USD", "per_year"), covers=["tuition"], closes="complete the freshman application for Summer or Fall 2027 by January 15, 2027",
     says={"name": "Green and Gold Presidential Waiver Award", "amount": "Green and Gold Presidential Waiver Award: ~$44,000 (up to $11,000 per year)",
           "eligibility": "USF will automatically consider you for competitive, merit-based scholarships"}, note="No separate form, but your whole application has to be in by the closing date")
call("ndsu-international", "International Student Scholarship", "North Dakota State University", "https://www.ndsu.edu/international/apply/scholarships", host=["US"], levels=["bachelor"], how="automatic",
     covers=["tuition"], amount=(8000, 12000, "USD", "total"), closes="You must be admitted to NDSU by July 1 (for August start)", year=2027,
     says={"name": "International Student Scholarship", "amount": "3.5 - 4.0 U.S. cGPA equivalent $12,000 ($1,500/semester)", "eligibility": "No special application is necessary to receive these guaranteed awards"},
     note="There's no form. It's guaranteed for grades worth 3.0 or more out of 4.0, but you must have your offer by 1 July, so apply well before")
call("missouri-st-provost", "Provost's International Master's Scholarship", "Missouri University of Science and Technology",
     "https://sfs.mst.edu/financialaid/typesofaid/scholarships/graduate/merit-basedscholarships/provostsinternationalmastersscholarship/", host=["US"], levels=["master"], covers=["tuition"], how="automatic",
     amount=(15000, 20000, "USD", "total"), closes=None, fields=["engineering", "ict", "natural_sciences", "business_law"],
     says={"name": "Provost's International Master's Scholarship", "amount": "The total scholarship value is $20,000, distributed over two years",
           "eligibility": "International students pursuing a master’s degree in all other programs may be eligible for a scholarship of up to $5,000 per semester for up to four semesters"},
     note="$15,000 for computing degrees and up to $20,000 for the rest, over two years. There's no form: it's decided when you're admitted")
call("new-mexico-amigo", "International Amigo Scholarship", "University of New Mexico", "https://international.unm.edu/graduate/scholarship-and-cost-of-attendance.html", host=["US"], levels=["master", "phd"], covers=["tuition"],
     how="automatic", amount=(15000, 15000, "USD", "per_year"), closes=None, varies=True,
     says={"name": "International Amigo Scholarship", "amount": "This is a value of over $15,000 per year!", "eligibility": "3.0 GPA on a US scale in previous Undergraduate Degree Program"},
     note="You pay the fee people from New Mexico pay. There's no form, but business degrees with one flat price don't count. Check your department's own closing date: many are between January and March")
call("wright-state-international", "International Graduate Scholarship", "Wright State University", "https://www.wright.edu/admissions/international/graduate-student-scholarships", host=["US"], levels=["master"], covers=["tuition"],
     how="automatic", amount=(3000, 6000, "USD", "per_year"), closes=None,
     says={"name": "Graduate Student Scholarships", "amount": "Scholarships range in value from $3,000 to $6,000 annually", "eligibility": "no scholarship application is needed"},
     note="$6,000 a year for grades worth 3.0 out of 4.0 or more, $3,000 for 2.7 to 2.9. It's given as money allows, so apply early")
call("georgetown-applied-economics", "Tuition discount for the MA in Applied Economics", "Georgetown University", "https://econ.georgetown.edu/ma-applied-economics/", host=["US"], levels=["master"], category="tuition_discount",
     covers=["tuition"], how="automatic", closes="January 15 | Priority Consideration Deadline April 1 | Final Deadline", year=2027, fields=["social_sciences", "business_law"],
     says={"name": "Applied Economics", "amount": "will receive a guaranteed tuition discount of 60 percent through merit-based financial aid", "eligibility": "who enroll on a full-time basis in Fall 2027"},
     note="Everyone admitted to study full time gets it. Apply by 15 January to be considered first", only="the one-year master's in applied economics", course="economics, applied economics, econometrics, finance, statistics, public policy")
call("temple-engineering", "Merit scholarships for master's students in engineering", "Temple University", "https://engineering.temple.edu/admissions/graduate-admissions", host=["US"], levels=["master"], category="tuition_discount",
     covers=["tuition"], how="automatic", closes="Fall 2027 by March 1, will automatically qualify for a scholarship", year=2027, fields=["engineering", "ict"],
     says={"name": "MS Student Scholarships", "amount": "will automatically qualify for a scholarship for up to 30% of tuition cost", "eligibility": "Scholarship eligibility is contingent upon acceptance into the MS program as a full-time degree seeking student"},
     note="No form: finish your whole application for a full-time master's by 1 March")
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
     category="fee_waiver", off=50, covers=["tuition"], closes="Application Deadline: February 1, 2027",
     says={"name": "International Cultural Service Program (ICSP)", "amount": "a scholarship covering approximately half their tuition",
           "eligibility": "New and continuing international students may apply"}, note="Apply for a place first, because you can't ask for a scholarship without one. You need an average of about 3.5 out of 4 and money for the part it doesn't pay. In return, you talk about your home culture in local schools and groups")

call("texas-am-bush-mia", "Funding for every full-time student in the Master of International Affairs", "Texas A&M University, Bush School", "https://bush.tamu.edu/admissions/graduate/masters/mia/",
     host=["US"], levels=["master"], fields=["social_sciences"], category="scholarship", how="automatic", covers=["tuition"], closes="Application Deadline for International Applicants: January 31, 2027", at="Texas A&M University",
     also=["https://bush.tamu.edu/admissions/resources/cost-funding/"], only="the Master of International Affairs", course="international relations, political science, governance, diplomacy, peace, security, development, economics, law, history, journalism, public administration",
     says={"name": "Cost & Funding", "amount": "All admitted students who enroll full-time in the MIA are awarded some level of funding based entirely on merit", "eligibility": "The Master of International Affairs considers applicants with a bachelor’s degree from all majors"},
     note="It isn't a full scholarship, and the page doesn't say how much. An award of 1,000 dollars or more also lets you pay the lower tuition that Texans pay")

# ---------- Africa, Türkiye, Saudi Arabia ----------
call("aims-ai-for-science", "AI for Science master's: Google DeepMind Scholars", "African Institute for Mathematical Sciences (AIMS) South Africa",
     "https://ai.aims.ac.za/", host=["ZA"], levels=["master"], who="africa", fields=["ict", "natural_sciences"], kind="university", at="AIMS South Africa",
     full=True, covers=["tuition", "stipend", "housing"], opens="2027-01-04", closes="11:59 PM SAST on 8 March 2027",
     says={"name": "Google DeepMind Scholars", "amount": "The funding covers full scholarships, equipment and computation costs for students",
           "eligibility": "Applications are open to students from across Africa who are passionate about mathematics, artificial intelligence and machine learning"},
     note="The last cohort of this programme")
call("turkiye-scholarships-2027", "Türkiye Scholarships 2027", "Government of Türkiye (YTB)",
     "https://turkiyeburslari.gov.tr/announcements/ytb-islamic-development-bank-isdb-joint-scholarship-program-2027-applicaiton-period-128", host=["TR"],
     levels=["bachelor", "master", "phd"], kind="government", also=["https://turkiyeburslari.gov.tr/calendar"], full=True, covers=["tuition", "stipend", "housing", "insurance", "travel"],
     opens="2027-01-10", closes="Application Dates: 10 January – 20 February 2027",
     says={"name": "Türkiye Scholarships", "amount": "The scholarship covers a monthly stipend, accommodation support, tuition fees, health insurance",
           "eligibility": "General Application Period Application Period January 10 – February 20"}, same=["flagship/turkiye-burslari"],
     note="You need an average of at least 70% for a bachelor's, 75% for a master's or PhD, and 90% for medicine, dentistry or pharmacy. You can't be studying for the same level in Türkiye already")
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
call("mandela-rhodes", "The Mandela Rhodes Scholarship", "The Mandela Rhodes Foundation", "https://www.mandelarhodes.org/scholarship/apply/", host=["ZA"], levels=["master"], who="africa", kind="foundation", full=True,
     covers=["tuition", "housing", "living", "travel"], opens="2027-03-09", closes="Applications close by the end of Wednesday, 14 April 2027",
     says={"name": "The Mandela Rhodes Scholarship", "amount": "offers comprehensive funding for the core costs associated with your studies", "eligibility": "I am a citizen of an African country"},
     note="For an honours year or a master's at a university in South Africa from 2028. You have to be 19 to 29 in the year you apply, with results above 70% or an upper second", age=29)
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


# germany, whatever the passport. the DAAD's own pages say it too, but they've been offline since a cyberattack on 17 december
call("germany-no-tuition", "No tuition fees at Germany's public universities", "Germany's public universities", "https://www.deutschland.de/en/topic/knowledge/universities-in-germany",
     also=["https://saudiarabien.diplo.de/ksa-en/topics/weitere-themen/-/1686436", "https://www.tum.de/en/studies/fees/tuition"],
     host=["DE"], levels=["master"], category="fee_waiver", closes=None, varies=True, how="automatic", off=100, covers=["tuition"],
     pays="only a contribution each semester, about €150 to €250",
     says={"name": "How much does it cost to study in Germany?", "amount": "In general, state universities do not charge fees for the majority of their courses. There is an obligatory contribution of 150-250 Euro per semester for student services",
           "eligibility": "Only in Baden-Württemberg are international students from non-EU countries required to pay €1,500 per semester"},
     note="It isn't an award to win: a place is enough. Look for courses in Ivyward's library, which lists about 1,000 in Germany, and check the fee on each course's own page. Private universities charge tuition. Public ones in Baden-Württemberg take €1,500 a semester from students from outside the EU, and the Technical University of Munich will take €4,600 or €6,800 a semester for a master's from winter 2027/28. Plan on €800 to €1,200 a month to live on")

# scholarships universities keep for students from africa
IE_PAGE = "https://www.ie.edu/ie-foundation/our-pillars/scholarships-and-talent-development/masters-scholarship-programs/"
call("ie-kistefos-africa", "Kistefos Young Talented Leaders Scholarship for Africa", "Kistefos and IE University", IE_PAGE, at="IE University, Madrid", also=["https://static.ie.edu/fundacion/pdf/Kistefos_Scholarship_Africa.pdf"],
     host=["ES"], levels=["master"], who=["ET", "GH", "LR", "NG", "ZA", "TZ"], kind="foundation", off=100, covers=["tuition", "living", "housing"],
     fields=["business_law", "ict", "social_sciences", "arts_humanities"], closes="April 15th for Master programs that begin in fall of the same year", year=2027,
     says={"name": "Kistefos Young Talented Leaders Scholarship for Africa", "amount": "Scholarships, both full and partial, including room and board, are available for master’s programs in technology, business, and development",
           "eligibility": "This scholarship is open to candidates from Africa (*Ethiopia, Ghana, Liberia, Nigeria, South Africa and Tanzania)"},
     only="17 of its full-time master's", course="management, business, finance, strategy, sustainability, analytics, data science, computer science, artificial intelligence, financial technology, international relations, international development, economics, public policy, global affairs, design, law",
     note="It can pay your living costs too, depending on what you need. You must have a place at IE first, which can take four weeks, so apply for the course by early March")
call("mci-african-innovation", "African Innovation & Entrepreneurship Scholarship", "MCI Innsbruck", "https://www.mci.edu/en/african-innovation-entrepreneurship-scholarship",
     host=["AT"], levels=["master"], who="africa", category="tuition_discount", covers=["tuition"], amount=(8250, 8250, "EUR", "per_year"), closes="Application Deadline March 31, 2027",
     fields=["business_law", "engineering", "ict", "health", "natural_sciences"],
     says={"name": "African Innovation & Entrepreneurship Scholarship", "amount": "Successful candidates will benefit from a scholarship valued at EUR 8,250.- per year", "eligibility": "applicable for nationals of African countries for the aforementioned masters' programs"},
     only="nine of its master's and its MBA", course="biotechnology, entrepreneurship, tourism, environmental engineering, process engineering, energy, business, law, management, communication, information technology, health, social work, mechatronics, robotics, medical technology, sport",
     note="It's for the first year, and they can renew it for the second. Apply for the course first, then send a letter about what you do for your community")
call("loughborough-better-futures", "Creating Better Futures Master's Scholarship for African Students", "Loughborough University", "https://www.lboro.ac.uk/study/postgraduate/fees-funding/masters-funding/creating-better-futures-scholarship/",
     host=["GB"], levels=["master"], who="africa", category="tuition_discount", covers=["tuition"], amount=(6000, 6000, "GBP", "one_off"), closes=None, how="automatic",
     says={"name": "Creating Better Futures Master's Scholarship for African Students", "amount": "£6,000 tuition fee discount for one academic year", "eligibility": "Be domiciled (permanently living) in Africa"},
     note="They take it off the fee by themselves once you have an offer, for January or September 2027")
UML = "https://www.uml.edu/grad/costs/"
UML_NOTE = "The page still gives the terms for 2026-27. They look at applications after 15 January too, if any are left"
call("umass-lowell-africa", "Graduate Scholarship for Emerging Leaders: Africa", "University of Massachusetts Lowell", UML + "africa-scholarships.aspx", also=[UML + "graduate-scholarships.aspx"],
     host=["US"], levels=["master"], who="africa", category="tuition_discount", covers=["tuition"], amount=(20000, 20000, "USD", "total"), closes="strongly encouraged to apply by January 15 of that year", year=2027, how="automatic",
     says={"name": "Graduate Scholarship for Emerging Leaders: Africa", "amount": "will be awarded up to $20,000 in Graduate Scholarship funding", "eligibility": "supports international students from Africa who demonstrate academic achievement"},
     note=UML_NOTE + ". For a Master of Public Health it's up to $25,000")
call("umass-lowell-engineering", "Global Engineering Leaders Scholarship", "University of Massachusetts Lowell", UML + "global-engineering-leaders.aspx",
     host=["US"], levels=["master"], fields=["engineering"], category="tuition_discount", covers=["tuition"], amount=(20000, 20000, "USD", "total"), closes="strongly encouraged to apply by January 15 of that year", year=2027, how="automatic",
     says={"name": "Global Engineering Leaders Scholarship", "amount": "The Scholarship awards $5,000 per semester over four consecutive semesters", "eligibility": "Ten exceptional students from around the world who have demonstrated academic excellence"},
     only="its master's in engineering", note=UML_NOTE)
call("hec-future-leaders-africa", "Future Leaders of Africa", "HEC Paris", "https://www.hec.edu/en/hec-paris-scholarships",
     host=["FR"], levels=["master"], who=["ZA", "NG", "GH", "KE", "UG"], fields=["business_law", "social_sciences", "ict"], category="tuition_discount", covers=["tuition"], amount=(15000, 15000, "EUR", "one_off"), closes=None, varies=True,
     says={"name": "Future Leaders of Africa", "amount": "Up to 15.000 euros", "eligibility": "Applicants must be citizens of South Africa, Nigeria, Ghana, Kenya, or Uganda"},
     note="Ten students a year. With your application you send a 350-word essay on Africa's challenges and how you'd meet them")

# united states: degrees where the department pays for everyone it takes, and money that comes off by itself
call("arkansas-art-education", "Full funding for every student in the MA in Art Education", "University of Arkansas", "https://art.uark.edu/graduate-program/master-of-arts-art-ed.php",
     host=["US"], levels=["master"], fields=["arts_humanities", "social_sciences"], category="assistantship", full=True, covers=["tuition", "stipend"], amount=(19000, 19000, "USD", "per_year"), closes="application deadline of Jan. 15, 2027",
     says={"name": "Art Education", "amount": "a full tuition waiver and an annual stipend of $15,000, and a Graduate Fellowship in the amount of $4,000 per year", "eligibility": "All accepted M.A. students are eligible for a full Graduate Assistantship"},
     only="its MA in Art Education", course="art education, art, fine arts, education, teaching", note="You work up to 20 hours a week in the school for it", how="automatic")
call("arkansas-chemistry-phd", "Full funding for every PhD student in chemistry and biochemistry", "University of Arkansas", "https://chemistry.uark.edu/academics/graduate/prospective/",
     host=["US"], levels=["phd"], fields=["natural_sciences"], category="assistantship", full=True, covers=["tuition", "stipend"], amount=(21163, 21163, "USD", "per_year"),
     closes="Must submit the application and all required admissions documents by January 15", year=2027, how="automatic",
     says={"name": "Chemistry", "amount": "$21,163 stipend is provided for the 9-month academic year", "eligibility": "All PhD students admitted to the graduate program are supported by a graduate assistantship for the duration of their graduate studies"},
     only="its PhD in chemistry and biochemistry", course="chemistry, biochemistry, chemical, pharmacy, materials science, molecular biology", note="They pay the whole fee. Your referees have until 24 January")
call("syracuse-physics-phd", "Funding for PhD students in physics", "Syracuse University", "https://artsandsciences.syracuse.edu/physics/graduate-study/phd-faq/",
     host=["US"], levels=["phd"], fields=["natural_sciences"], category="studentship", full=True, covers=["tuition", "stipend"], how="automatic",
     closes="our final deadline, January 15th, 2027", only="its PhD in physics", course="physics",
     says={"name": "Ph.D. Program", "amount": "The department only guarantees tuition and stipend support to students who are admitted to the Ph.D. program",
           "eligibility": "students who are admitted to the Ph.D. program"},
     note="There's no extra form. The early date, 15 December, has passed, so 15 January is the last one. Master's students aren't funded")
call("tennessee-chemistry-phd", "Graduate assistantships for every admitted chemistry student", "University of Tennessee, Knoxville", "https://chem.utk.edu/graduate-students/prospective-students",
     host=["US"], levels=["phd"], fields=["natural_sciences"], category="studentship", full=True, covers=["tuition", "stipend", "insurance"], how="automatic",
     closes="Final Deadline (Domestic and International Applicants) – January 15", year=2027, only="its PhD in chemistry", course="chemistry",
     says={"name": "Graduate Assistantships", "amount": "~$32.5K in total annual compensation guaranteed for four years Tuition waiver Health insurance",
           "eligibility": "Admitted students will receive a package of financial support in the form of a graduate assistantship"},
     note="No extra form. You work as a teaching or research assistant. The page gives the date without a year")
call("kent-state-physics-phd", "Assistantships for every admitted physics PhD student", "Kent State University", "https://www.kent.edu/physics/prospective-physics-graduate-students",
     also=["https://www.kent.edu/physics/physics-phd", "https://www.kent.edu/physics/frequently-asked-questions-graduate-level-applications"],
     host=["US"], levels=["phd"], fields=["natural_sciences"], category="studentship", full=True, covers=["tuition", "stipend"], how="automatic",
     amount=(26780, 26780, "USD", "per_year"), closes="Priority deadline: February 1", year=2027, only="its PhD in physics", course="physics",
     says={"name": "Graduate Assistantship", "amount": "with a 12 month stipend of $26,780 plus a full tuition scholarship",
           "eligibility": "100% of admitted PhD applicants are offered an Assistantship"},
     note="No extra form. 1 February is a priority date for starting in August, and the page gives it without a year")
call("wichita-global-select", "Global Select Scholarship", "Wichita State University", "https://www.wichita.edu/admissions/international/undergraduate/globalselect.php", also=["https://www.wichita.edu/academics/business/msba/tuition-scholarships-aid.php"],
     host=["US"], levels=["bachelor", "master"], category="tuition_discount", covers=["tuition"], amount=(5500, 6000, "USD", "per_year"), closes=None, how="automatic",
     says={"name": "Global Select", "amount": "Estimated Award per Academic Year $5,500 $6,000", "eligibility": "Available for incoming International Students (freshman, transfer, and graduate)"},
     note="For a master's you need marks worth 3.30 out of 4.00. Answer the one scholarship question on the admission form")
call("uah-international-merit", "International Merit and Super Scholar scholarships", "University of Alabama in Huntsville", "http://www.uah.edu/admissions/undergraduate/financial-aid/scholarships/international",
     host=["US"], levels=["bachelor"], without=["US"], category="tuition_discount", amount=(5000, 10000, "USD", "per_year"), covers=["tuition"], closes=None, how="automatic",
     says={"name": "Freshman International Student Academic Scholarships", "amount": "International Super Scholar 3.5-4.0+ $10,000 $40,000",
           "eligibility": "new first-time freshmen who have demonstrated superior academic achievement in high school"},
     note="No form: $5,000 a year for a 3.0 high school GPA, $10,000 from 3.5, for the 2027-28 year. It doesn't pay all the tuition")
call("arkansas-tech-in-state-waiver", "In-state tuition waiver for international students", "Arkansas Tech University", "https://www.atu.edu/imsso/internationalfactsheet.php",
     host=["US"], levels=["bachelor"], without=["US"], category="tuition_discount", covers=["tuition"], off=50, closes=None, how="automatic",
     says={"name": "Tuition Waiver Policy", "amount": "In-state tuition is approximately half the amount of out-of-state tuition",
           "eligibility": "The ATU tuition waiver policy allows any student who enrolls with a 2.25 out of 4.0 GPA to pay in-state tuition rates"},
     note="About half the tuition comes off if your GPA is 2.25 out of 4 or higher, and you must keep it there")
call("louisiana-lafayette-fleur-de-lis", "Fleur-de-Lis Scholarship", "University of Louisiana at Lafayette", "https://louisiana.edu/scholarship/international",
     host=["US"], levels=["bachelor"], without=["US"], category="fee_waiver", covers=["tuition"], amount=(6864, 6864, "USD", "per_semester"), closes=None, varies=True, how="automatic",
     says={"name": "Fleur-de-Lis Scholarship", "amount": "Full non-resident fee exemption $6,864 per semester* for up to 8 semesters",
           "eligibility": "new incoming undergraduate students who are citizens of countries other than the United States"},
     note="It removes the extra fee for non-residents, not the whole tuition. You need a 2.5 GPA and SAT 1030 or ACT 20. For 2026-27 the last day to apply for fall was 20 June")
call("semo-international-achievement", "International Achievement Award", "Southeast Missouri State University", "https://semo.edu/student-support/financial-services/financial-aid/international-scholarships",
     host=["US"], levels=["bachelor"], without=["US"], category="tuition_discount", amount=(8850, 8850, "USD", "per_year"), covers=["tuition"], closes=None, varies=True, how="automatic",
     says={"name": "International Achievement Award", "amount": "This scholarship covers the difference between the nonresident tuition and in-state tuition rates",
           "eligibility": "Beginning Freshmen and IEP Pathway students GPA 3.25"},
     note="It brings tuition down to about the in-state rate if your high school GPA is 3.25. The $8,850 is the 2026-27 figure")
call("kutztown-international-discount", "International Tuition Discount", "Kutztown University of Pennsylvania", "https://kutztown.edu/admissions/apply/international-admissions/funding-your-education/international-tuition-waiver.html",
     host=["US"], levels=["bachelor"], without=["US"], category="tuition_discount", amount=(7000, 7000, "USD", "per_year"), covers=["tuition"], closes=None, varies=True, how="automatic",
     says={"name": "International Tuition Discount", "amount": "~ $7,000",
           "eligibility": "Non-Pennsylvania residents including out-of-state and international undergraduate students are automatically given a tuition discount"},
     note="About $7,000 a year off with a 2.0 GPA, on top of which there are merit awards up to $6,000. The page's figures are for students starting by spring 2027")

# canada: what universities take off the fee, or pay, by themselves. most students there never hear of it before they apply
UDEM = "https://admission.umontreal.ca/en/scholarship-for-international-students/"
UDEM_SAYS = "You don't have to ask for it: your marks decide, and they tell you soon after your offer. Most of its teaching is in French, so look for the programmes open to English speakers. These are the amounts for 2026-27; the scheme runs until the winter 2028 term"
call("montreal-exemption-bachelor", "UdeM exemption scholarship for bachelor's students", "Université de Montréal", UDEM, host=["CA"], levels=["bachelor"], without=["FR", "BE"], category="tuition_discount", covers=["tuition"],
     amount=(6879.6, 14436, "CAD", "per_year"), closes=None, varies=True, how="automatic", personal=True,
     says={"name": "UdeM exemption scholarship for international students", "amount": "A $481,20 $7 218,00 $14 436,00 B $229,32 $3 439,80 $6 879,60", "eligibility": "The UdeM exemption scholarship is intended for international students (except French and French-speaking Belgian students)"},
     note=UDEM_SAYS)
call("montreal-exemption-master", "UdeM exemption scholarship for master's students", "Université de Montréal", UDEM, host=["CA"], levels=["master"], without=["FR", "BE"], category="tuition_discount", covers=["tuition"],
     amount=(11334.6, 15916.05, "CAD", "per_year"), closes=None, varies=True, how="automatic", personal=True,
     says={"name": "UdeM exemption scholarship for international students", "amount": "Research $353,69 $5 305,35 $15 916,05 Non-research $251,88 $3 778,20 $11 334,60", "eligibility": "The UdeM exemption scholarship is intended for international students (except French and French-speaking Belgian students)"},
     note=UDEM_SAYS)
call("montreal-exemption-phd", "UdeM exemption scholarship for doctoral students", "Université de Montréal", UDEM, host=["CA"], levels=["phd"], without=["FR", "BE"], category="fee_waiver", covers=["tuition"],
     amount=(24067.8, 24067.8, "CAD", "per_year"), closes=None, varies=True, how="automatic", personal=True, pays="what Québec's own students pay",
     says={"name": "UdeM exemption scholarship for international students", "amount": "This exemption bursary allows you to benefit from the same tuition fees as Québec graduate studies students", "eligibility": "The UdeM exemption scholarship is intended for international students (except French and French-speaking Belgian students)"},
     note=UDEM_SAYS)
call("sherbrooke-phd-exemption", "Exemption from the higher international fees for doctoral students", "Université de Sherbrooke", "https://www.usherbrooke.ca/international/fr/etudier-a-udes/exemption-droits-scolarite-majores",
     host=["CA"], levels=["phd"], without=["CA"], category="fee_waiver", covers=["tuition"], closes=None, how="direct", taught="French", pays="what Québec's own students pay",
     says={"name": "Programme des exemptions supplémentaires de l’Université de Sherbrooke", "amount": "paieront des droits de scolarité équivalents à ceux des étudiants québécois",
           "eligibility": "tous les étudiants internationaux qui s’inscriront dans un programme régulier de doctorat en recherche"},
     note="You pay the Quebec rate, not nothing. You have to ask for it every term: from your own government if it has a fee agreement with Quebec, otherwise from Sherbrooke, by 15 September, 15 January or 15 May. It's taught in French")
MUN = "https://www.mun.ca/become/graduate/"
call("memorial-graduate-funding", "Graduate funding at Memorial University", "Memorial University of Newfoundland", MUN + "tuition-fees-and-funding/graduate-funding--scholarships/", also=[MUN + "apply-to-memorial/application-deadlines/"],
     host=["CA"], levels=["master", "phd"], category="fellowship", covers=["stipend"], amount=(4000, 12000, "CAD", "per_year"), closes=None, varies=True, how="automatic",
     says={"name": "Memorial University offers competitive funding packages", "amount": "School of Graduate Studies fellowships – ranging from $4,000 to $12,000 per year",
           "eligibility": "academically eligible full-time graduate students, both Canadian and international, in all eligible research programs"},
     note="Paid work as an assistant ($3,000 to $6,000) and a supervisor's grant ($3,000 to $15,000 a year) can come on top. For autumn 2027 many programmes close on 15 January, 31 January or 1 February, others up to 1 April: check yours", only="its research degrees")
call("ottawa-doctoral-admission", "Admission scholarship for doctoral students", "University of Ottawa", "https://www.uottawa.ca/study/graduate-studies/funding-financing/awards/admission-scholarship",
     host=["CA"], levels=["phd"], category="scholarship", covers=["stipend"], amount=(72000, 72000, "CAD", "total"), closes=None, varies=True, how="automatic",
     says={"name": "Admission Scholarship", "amount": "This financial support offers a minimum value of $72,000 over a period of four (4) years", "eligibility": "Have an admission average of 8.0/10 or higher"},
     note="Half of it is paid work as an assistant, or another award from your department")
call("ottawa-arts-merit", "Special Merit Scholarship, Faculty of Arts", "University of Ottawa", "https://www.uottawa.ca/faculty-arts/graduate-studies-office/admission-scholarships", at="University of Ottawa",
     host=["CA"], levels=["master", "phd"], fields=["arts_humanities"], covers=["stipend"], amount=(7500, 7500, "CAD", "one_off"), closes=None, varies=True, how="automatic",
     says={"name": "Special Merit Scholarships", "amount": "The total value of this scholarship is $7,500", "eligibility": "international candidates who have an admission average of 8.0 or higher at the time of admission"},
     only="graduate degrees in its Faculty of Arts", course="arts, communication, english, french, geography, history, linguistics, music, philosophy, theatre, translation, religious studies, literature, classics, languages")
call("lethbridge-research-award", "Lethbridge scholarship for thesis students (ULGRA)", "University of Lethbridge", "https://www.ulethbridge.ca/graduate-studies/awards/u-l-graduate-research-award-ulgra",
     also=["https://www.ulethbridge.ca/graduate-studies/awards/school-graduate-studies-fellowship"],
     host=["CA"], levels=["master", "phd"], covers=["stipend"], amount=(3000, 21000, "CAD", "per_year"), closes=None, varies=True, how="automatic",
     says={"name": "U of L Graduate Research Award (ULGRA)", "amount": "up to a maximum of 7 units ($21,000) per annum", "eligibility": "All students applying for admission to a full or part time thesis program are automatically considered for ULGRA funding"},
     only="degrees with a thesis", note="Find a supervisor first: their letter is part of what decides it. Once you have a place you can also try for the School of Graduate Studies Fellowship, $15,000, by 15 May 2027")
call("usask-management", "Guaranteed funding for the MSc in Management", "University of Saskatchewan", "https://grad.usask.ca/programs/management.php",
     host=["CA"], levels=["master"], fields=["business_law"], category="fellowship", covers=["tuition"], closes="International Deadline September April 30 January 15", year=("January 15", 2027), how="automatic",
     says={"name": "Management", "amount": "These funding packages help offset tuition costs for both year one and two", "eligibility": "All accepted domestic and international applicants will be eligible for guaranteed funding packages"},
     only="its MSc in Management", course="management, business, marketing, finance, accounting, commerce, economics",
     note="Paid as a scholarship, or for work as a teaching assistant, if you apply by 15 January")
call("smu-applied-economics", "Entrance scholarship for the Master of Applied Economics", "Saint Mary's University, Halifax", "https://www.smu.ca/academics/sobey/mae-tuition-and-fees.html",
     host=["CA"], levels=["master"], fields=["business_law", "social_sciences"], covers=["tuition"], amount=(5000, 10000, "CAD", "one_off"), closes=None, how="automatic",
     says={"name": "Entrance scholarships", "amount": "Entrance scholarships are available for well-qualified Canadian and international applicants, ranging from $5,000 – $10,000",
           "eligibility": "Prospective students are automatically considered for scholarships when they submit their applications"},
     only="its Master of Applied Economics", course="economics, finance, statistics, business, mathematics", note="They give them out as applications come in, so apply early")
call("unb-chemistry", "Funding for graduate students in chemistry", "University of New Brunswick", "https://www.unb.ca/gradstudies/programs/chemistry.html",
     host=["CA"], levels=["master", "phd"], fields=["natural_sciences"], category="assistantship", covers=["stipend"], amount=(20000, 21000, "CAD", "per_year"),
     closes="Application Deadline: Open, April 1 for scholarship consideration", year=2027,
     says={"name": "Chemistry", "amount": "Chemistry graduate students normally receive financial support of at least $20,000 or $21,000 / year (MSc or PhD, respectively)", "eligibility": "Potential applicants must contact faculty members with expertise in their area of interest to secure a position before applying on-line"},
     only="its MSc and PhD in chemistry", course="chemistry, biochemistry, chemical, materials science", note="Write to a professor in your area first: you need their yes before you apply")
call("unb-earth-sciences", "Funding for graduate students in earth sciences", "University of New Brunswick", "https://www.unb.ca/gradstudies/programs/earth-sciences.html",
     host=["CA"], levels=["master", "phd"], fields=["natural_sciences", "engineering"], category="assistantship", covers=["stipend"], amount=(21000, 25000, "CAD", "per_year"), closes=None,
     says={"name": "Earth Sciences", "amount": "Funding for graduate students, including teaching and research assistantships, is typically between $21,000 and $25,000 depending on the supervisor", "eligibility": "Prospective students should approach faculty with aligned interests directly to find out if projects and funding are available"},
     only="its MSc and PhD in earth sciences", course="geology, earth science, geophysics, geochemistry, mining, petroleum, hydrogeology, geological engineering, environmental", note="Write to a professor in your area first and ask what they can fund")

# master's and doctorates for women from africa, most of them in spain
call("learn-africa-women", "Learn Africa", "Fundación Mujeres por África", "https://mujeresporafrica.es/en/programme-learn-africa-2026/", kind="foundation",
     host=["ES"], levels=["master", "phd"], who="africa", closes=None, varies=True, personal=True, full=True, covers=["tuition", "travel", "housing", "insurance"],
     says={"name": "Learn Africa", "amount": "Face-to-face scholarships cover: Tuition fees Round-trip travel Accommodation and meals", "eligibility": "Be a woman and hold the nationality of, and reside in, an African country"},
     only="women, on the master's and doctorates it lists each year", note="There were more than 100 places in 2026. The ones you study online, or in Morocco, pay only the tuition. You need a degree from, or a place at, an African university. The 2026 call closed between April and June; the 2027 one isn't out yet")

# grants for women who are already studying abroad
MMEG_WHO = "For women aged 25 or more who are registered on a full-time, in-person degree and will study at least one more semester. They want essays you wrote yourself, without AI"
call("mmeg-us-canada", "MMEG grant for women studying in the US or Canada", "Margaret McNamara Education Grants", "https://www.mmeg.org/apply", also=["https://www.mmeg.org/programs", "https://www.mmeg.org/eligibility-country-list"],
     host=["US", "CA"], levels=["bachelor", "master", "phd"], who=("between", "inférieur ou égal à 1 175 $US en 2025)", "Based on The World Bank"), category="grant", kind="foundation", personal=True,
     closes="Applications are accepted between September 15 and January 15 each year and successful grantees are notified by April", year=("January 15", 2027),
     says={"name": "MMEG awards education grants", "amount": "MMEG awards education grants on a competitive basis to exceptional women from developing countries", "eligibility": "be a self-identifying woman, and at least 25 years old at time of application deadline"}, note=MMEG_WHO)
call("mmeg-france", "MMEG grant for women studying in France", "Margaret McNamara Education Grants", "https://www.mmeg.org/programs", also=["https://www.mmeg.org/apply", "https://www.mmeg.org/eligibility-country-list"],
     host=["FR"], levels=["bachelor", "master", "phd"], who=("between", "inférieur ou égal à 1 175 $US en 2025)", "Based on The World Bank"), category="grant", kind="foundation", personal=True,
     closes="Applications are accepted between October 15 and January 15 each year and successful grantees are notified by April", year=("January 15", 2027),
     says={"name": "MMEG awards grants", "amount": "MMEG awards grants on a competitive basis to exceptional women from developing countries", "eligibility": "enrolled as full-time students for the following academic term in accredited universities in France"},
     note=MMEG_WHO + ". The interview is in French")

# the 56 members, from https://thecommonwealth.org/our-member-countries
COMMONWEALTH = "AG AU BS BD BB BZ BW BN CM CA CY DM SZ FJ GA GM GH GD GY IN JM KE KI LS MW MY MV MT MU MZ NA NR NZ NG PK PG RW KN LC VC WS SC SL SG SB ZA LK TG TO TT TV UG GB TZ VU ZM".split()
# the scholarship's own site (acu.ac.uk) turns our reader away; one of the universities that send students prints the call
call("qecs-commonwealth", "Queen Elizabeth Commonwealth Scholarship", "Association of Commonwealth Universities",
     "https://kcmcu.ac.tz/call-for-applications-fully-funded-queen-elizabeth-commonwealth-scholarships-qecs-2027-2028/", also=["https://thecommonwealth.org/our-member-countries"],
     apply_url="https://www.acu.ac.uk/funding-opportunities/for-students/scholarships/queen-elizabeth-commonwealth-scholarships/",
     host=["GH", "KE", "UG", "LS", "SZ", "JM", "LK"], levels=["master"], who=COMMONWEALTH, kind="foundation", full=True,
     closes="APPLICATION DEADLINE 13 January 2027", says={"name": "Queen Elizabeth Commonwealth Scholarships", "amount": "The QECS offer fully funded Master’s scholarships to Commonwealth citizens",
           "eligibility": "Successful applicants can study in another Commonwealth country"},
     only="the master's degrees listed on its page, at universities in seven countries", note="Seven places in this round, for a two-year master's in a Commonwealth country that isn't yours")

# germany's foundations, from their own pages: the DAAD's list has some of them, but its links are switched off for now
KAAD = "https://www.kaad.de/en/"
KAAD_WHO = "It's for Christians, Catholics first; people of another religion can be put forward by a Catholic partner. They look for work experience at home, commitment, and a plan to come back"
call("kaad-in-country", "KAAD scholarship for a master's at home in Ghana, Kenya, Ethiopia or Zimbabwe", "Catholic Academic Exchange Service (KAAD)",
     KAAD + "stipendien/stipendienprogramm-1/sur-place-/drittlandstipendien", also=[KAAD + "stipendien/stipendienprogramm-1", KAAD + "kaad-network/africa/our-program-1"],
     host=["GH", "KE", "ET", "ZW"], levels=["master"], who=["GH", "KE", "ET", "ZW"], kind="foundation", closes=None, varies=True, personal=True, apply_url=KAAD + "scholarship-application",
     says={"name": "In-country and Third-country Scholarships", "amount": "scholarships for In-country Master's programmes can be granted in our partner countries Ghana, Kenya, Ethiopia and Zimbabwe",
           "eligibility": "have a university degree and professional experience in your home country"},
     note="You study in Kumasi, Addis Ababa, Nairobi or Harare. " + KAAD_WHO + ". Partner committees choose, and the site gives no closing day: send the short inquiry form")
call("kaad-africa-doctorate", "KAAD scholarship for a doctorate in Germany", "Catholic Academic Exchange Service (KAAD)",
     KAAD + "stipendien/stipendienprogramm-1", also=[KAAD + "kaad-network/africa/our-program-1"],
     host=["DE"], levels=["phd"], who=["GH", "ET", "ZW", "KE", "UG", "TZ"], kind="foundation", closes=None, varies=True, personal=True, apply_url=KAAD + "scholarship-application",
     says={"name": "KAAD Scholarship Programme 1", "amount": "KAAD can provide for a German language course of max. 6 months in Germany",
           "eligibility": "come from and currently reside in a developing or emerging country in Africa, Asia, the Middle East or Latin America"},
     note=KAAD_WHO + ". You need German at B1, or A2 for a programme in English. Its focus in Africa: health, social sciences, farming, the environment, engineering and culture. The site gives no closing day: send the short inquiry form")
call("naumann-foundation", "Friedrich Naumann Foundation scholarship", "Friedrich Naumann Foundation for Freedom", "https://www.freiheit.org/faq", also=["https://www.freiheit.org/scholarships-friedrich-naumann-foundation-freedom"],
     host=["DE"], levels=["master", "phd"], without=EEA, kind="foundation", opens="2027-04-01", closes="The application deadlines are 30 April and 31 October at 11:59 pm respectively", year=("30 April", 2027),
     says={"name": "The scholarship programme of the Friedrich-Naumann-Foundation for Freedom", "amount": "Financial benefits in the funding of international applicants (non-EU)", "eligibility": "Non-EU-applicants can apply for support of their MA or PhD programme"},
     note="They look for very good marks, social commitment and a liberal outlook. Apply with at least two semesters of the degree still to go. A second round runs from 1 to 31 October")
call("kas-international", "Konrad Adenauer Foundation scholarship for international students", "Konrad-Adenauer-Stiftung",
     "https://www.kas.de/en/web/begabtenfoerderung-und-kultur/international-talent-development", host=["DE"], levels=["master", "phd"], without=EEA, kind="foundation",
     amount=(992, 1400, "EUR", "per_month"), covers=["stipend"], closes=None, varies=True,
     says={"name": "International Scholarship Program", "amount": "recipients can receive up to €992 per month in scholarship funding", "eligibility": "German language proficiency: Minimum B2 level"},
     note="You need German at B2 and a master's of four semesters; a doctorate gets up to €1,400 a month. If you live outside Germany you apply through the foundation's office in your country, and only some offices take part each year")

# the netherlands' own 5,000 euros for students from outside europe. each school runs it by itself, with its own marks and day.
# breda, nhl stenden, hanze and zuyd take part too, but their sites turn our reader away or give no day yet
call("utrecht-nl-scholarship", "NL Scholarship at Utrecht University", "Dutch Ministry of Education and Utrecht University",
     "https://www.uu.nl/en/masters/general-information/application-and-admission/scholarships-and-grants/nl-scholarship", at="Utrecht University", host=["NL"], levels=["master"], without=EEA,
     amount=(5000, 15000, "EUR", "total"), closes="must apply before 1 February 23:59 CET", year=2027,
     says={"name": "NL Scholarship", "amount": "Scholarship amount €5,000, €10,000 or €15,000",
           "eligibility": "You must not hold an EU/EEA passport"},
     note="Not every master's takes part: its page says so under tuition fees and financial support. They also ask how you'd pay the rest")
call("saxion-nl-scholarship", "NL Scholarship at Saxion", "Dutch Ministry of Education and Saxion University of Applied Sciences",
     "https://www.saxion.edu/studying-in-the-netherlands/finance-your-studies/scholarships", at="Saxion University of Applied Sciences", host=["NL"], levels=["bachelor"], without=EEA,
     amount=(5000, 5000, "EUR", "total"), opens="2026-11-01", closes="Applications are open from 1 November 2026 until 30 April 2027",
     says={"name": "NL Scholarship (NLS)", "amount": "Amount EUR 5,000", "eligibility": "GPA 80% or higher and IELTS 7.0 or higher"},
     note="For marks of 80% and IELTS 7.0. The same application puts you forward for the Saxion Talent Scholarship, €2,750, which asks for 75% and IELTS 6.0. The names are drawn by lottery")
call("han-nl-scholarship", "HAN NL Scholarship", "Dutch Ministry of Education and HAN University of Applied Sciences",
     "https://www.hanuniversity.com/en/study-and-living/scholarships/", at="HAN University of Applied Sciences", host=["NL"], levels=["bachelor"], without=EEA + ["SR"],
     amount=(5000, 12500, "EUR", "total"), closes="Submit before: Starting in September Starting in February 1 May", year=2027,
     says={"name": "HAN NL Scholarship", "amount": "you receive € 2,500 in the 1st semester and € 2,500 in the 2nd semester. After that you can receive € 2,500 per year for the following 3 years of study",
           "eligibility": "You have an IELTS score of at least 6.5"},
     note="You need your place at HAN by 1 April; they then send you the form")
call("han-nl-scholarship-master", "HAN NL Scholarship for master's students", "Dutch Ministry of Education and HAN University of Applied Sciences",
     "https://www.hanuniversity.com/en/study-and-living/scholarships/", at="HAN University of Applied Sciences", host=["NL"], levels=["master"], without=EEA + ["SR"],
     amount=(5000, 5000, "EUR", "total"), closes="Submit before: Starting in September Starting in February 1 May", year=2027,
     says={"name": "HAN NL Scholarship", "amount": "HAN NL Scholarship You receive € 2,500 in the 1st semester and € 2,500 in the 2nd semester",
           "eligibility": "You have an IELTS score of at least 6.5"},
     note="You need your place at HAN by 1 April; they then send you the form")
call("hz-nl-scholarship", "NL Scholarship at HZ", "Dutch Ministry of Education and HZ University of Applied Sciences",
     "https://hz.nl/en/practical-information/fees-and-finances", at="HZ University of Applied Sciences", host=["NL"], levels=["bachelor"], without=EEA, fields=["engineering", "ict", "natural_sciences"],
     amount=(5000, 5000, "EUR", "total"), closes="Send your application to study@hz.nl before 1 May 2027",
     says={"name": "The NL Scholarship is a €5,000 scholarship", "amount": "Total amount of €5,000 Paid in two instalments of €2,500", "eligibility": "have an IELTS score of 6.5 or higher"},
     only="its bachelor's in chemistry, civil engineering, engineering, industrial engineering, ICT, logistics, water management and global project management",
     course="chemistry, civil engineering, engineering, industrial engineering, information technology, computer, software, logistics, water, project management")
call("rotterdam-wdka-nl-scholarship", "NL Scholarship at Willem de Kooning Academy", "Dutch Ministry of Education and Rotterdam University of Applied Sciences",
     "https://www.rotterdamuas.com/study-information/finance/scholarships/NL-scholarship/", at="Rotterdam University of Applied Sciences", host=["NL"], levels=["bachelor", "master"], without=EEA, fields=["arts_humanities"],
     amount=(5000, 5000, "EUR", "total"), closes="Submission deadline: May 1st 2027",
     says={"name": "Apply for the NL Scholarship!", "amount": "The scholarship amounts to € 5000. You will receive this in the first year of your studies"},
     only="art and design bachelor's at the Willem de Kooning Academy and master's at the Piet Zwart Institute", course="art, design, animation, illustration, photography, fashion, film, audiovisual, advertising, media design, interior architecture")
call("rotterdam-shipping-nl-scholarship", "NL Scholarship for the master's in shipping and transport", "Dutch Ministry of Education and Rotterdam Mainport Institute",
     "https://www.rotterdamuas.com/study-information/finance/scholarships/NL-scholarship/", at="Rotterdam University of Applied Sciences", host=["NL"], levels=["master"], without=EEA, fields=["business_law", "engineering"],
     amount=(5000, 5000, "EUR", "total"), closes="before May 1 st 2027",
     says={"name": "Master Shipping and Transport", "amount": "The scholarship amounts to € 5000. You will receive this in the first year of your studies", "eligibility": "Your average grade on your Bachelor diploma is at least 8.0 or higher"},
     only="its master's in shipping and transport", course="shipping, transport, logistics, supply chain, maritime, port",
     note="They ask for a bachelor's average of 8.0 out of 10, IELTS 7.0, a short video and a two-page research plan")

# ---------- Africa and the Gulf: full scholarships for master's and PhD students ----------
CMU_AFRICA = "https://www.africa.engineering.cmu.edu/"
call("cmu-africa-mastercard", "Mastercard Foundation Scholars Program at Carnegie Mellon University Africa", "Mastercard Foundation and Carnegie Mellon University Africa", CMU_AFRICA + "impact/mastercard-foundation-scholars.html",
     host=["RW"], levels=["master"], who="africa", fields=["ict", "engineering", "natural_sciences"], kind="foundation", full=True, covers=["tuition", "insurance", "travel", "stipend"], closes="January 15: Final application deadline", year=2027,
     also=[CMU_AFRICA + "admissions/how-to-apply/index.html", CMU_AFRICA + "admissions/faq.html"], at="Carnegie Mellon University Africa", only="its master's in information technology, electrical and computer engineering, and engineering artificial intelligence",
     course="computer science, computer, software, information technology, information systems, artificial intelligence, data science, cyber security, electrical, electronics, telecommunication, engineering, mathematics, statistics, physics",
     says={"name": "Mastercard Foundation Scholars Program", "amount": "The scholarship covers application preparation support, orientation, tuition and fees, health insurance, travel and basic living expenses",
           "eligibility": "only admitted applicants of African nationality are eligible for financial aid"},
     note="In Kigali, Rwanda, and applying is free. Apply for the master's by 15 January with an English test (the Duolingo one can be taken at home in a day), then fill in the financial aid form. The same form counts for the university's other awards")
call("auc-african-graduate", "African Graduate Fellowships", "The American University in Cairo",
     "https://aucegypt.edu/admissions/fellowships/listings/african-graduate", host=["EG"], levels=["master"], who=[c for c in AFRICA if c != "EG"], without=["EG"], category="fellowship",
     also=["https://www.aucegypt.edu/admissions/fellowships"], covers=["tuition", "stipend", "insurance", "housing"], full=True, opens="2026-12-22",
     closes="Fellowship cycle 2 is from April 6, 2027 until May 6, 2027",
     says={"name": "African Graduate Fellowships", "amount": "Tuition fees, for a maximum of nine credits per semester Stipend Student services and activities fees Medical service and health insurance fees",
           "eligibility": "Non-Egyptian African nationals. African nationals with dual non-African nationality are not eligible"},
     note="Two rounds: until 17 January 2027, then 6 April to 6 May. Your application for the master's itself has to be in two weeks before a round closes, and they ask for proof of financial need and an English test")
call("makerere-henkel", "Gerda Henkel PhD scholarship at Makerere University", "Gerda Henkel Foundation and Makerere University",
     "https://chuss.mak.ac.ug/en/2027-call-for-applications-inter-disciplinary-phd-programme-by-research/", host=["UG"], levels=["phd"], who="africa", without=["DZ", "EG", "LY", "MA", "TN"], kind="foundation",
     at="Makerere University", fields=["arts_humanities", "social_sciences"], full=True, covers=["tuition", "stipend", "insurance", "travel"], age=39,
     closes="must be submitted by Friday, January 29, 2027",
     says={"name": "The 2027 Call for Applications", "amount": "The scholarship will cover all costs of PhD training listed below. Tuition Stipend Medical insurance",
           "eligibility": "Be Ugandan nationals or nationals of a sub-Saharan African country"},
     note="Ten places on a three-year PhD in Kampala that starts in July 2027. You need a master's in the humanities or social sciences, a proposal and two reference letters. If you have a job, your employer has to give you study leave. Women can be up to 44")
MAURITIUS = ("You don't send it to Mauritius: the office in your own country that picks up to 15 people takes your papers, and it closes its list weeks before that day (Kenya's on 23 February, and there you apply for your place by the end of January). "
             "In Ethiopia it's the ministry in charge of higher education, in Nigeria the Federal Scholarship Board. Apply for a place at a public university there first: the receipt for its fee is enough")
call("mauritius-africa-degree", "Mauritius-Africa Scholarship: diploma or bachelor's", "Government of Mauritius", "https://tertiaryeducation.govmu.org/te/wp-content/uploads/2026/10/Call-for-Application-2027.pdf",
     host=["MU"], levels=["bachelor"], who="africa", without=["MU"], kind="government", how="nomination", covers=["tuition", "living", "travel"], age=25,
     apply_url="https://tertiaryeducation.govmu.org/te/index.php/mass/", also=["https://tertiaryeducation.govmu.org/te/wp-content/uploads/2026/10/Guidelines-MASS-2027.pdf"],
     closes="Soft copies of all documents Hard copies of all documents 17 March 2027",
     says={"name": "MAURITIUS-AFRICA SCHOLARSHIP SCHEME 2027", "amount": "A monthly living allowance of MUR 16,500 will be paid to awardees as part support to meet their living expenses",
           "eligibility": "deserving students who are resident citizens of active member states of the African Union or African Commonwealth countries"}, note=MAURITIUS)
call("mauritius-africa-research", "Mauritius-Africa Scholarship: MPhil or PhD", "Government of Mauritius", "https://tertiaryeducation.govmu.org/te/wp-content/uploads/2026/10/Call-for-Application-2027.pdf",
     host=["MU"], levels=["master", "phd"], who="africa", without=["MU"], kind="government", how="nomination", covers=["tuition", "living", "travel"], age=39,
     only="research degrees (an MPhil or a PhD)", apply_url="https://tertiaryeducation.govmu.org/te/index.php/mass/", also=["https://tertiaryeducation.govmu.org/te/wp-content/uploads/2026/10/Guidelines-MASS-2027.pdf"],
     closes="Soft copies of all documents Hard copies of all documents 17 March 2027",
     says={"name": "MAURITIUS-AFRICA SCHOLARSHIP SCHEME 2027", "amount": "A monthly living allowance of MUR 16,500 will be paid to awardees as part support to meet their living expenses",
           "eligibility": "deserving students who are resident citizens of active member states of the African Union or African Commonwealth countries"},
     note=MAURITIUS + ". You also need a letter from the professor who would supervise you, and a short research proposal")
call("auc-mastercard-bachelor", "Mastercard Foundation Scholars Program at AUC: bachelor's", "Mastercard Foundation and The American University in Cairo",
     "https://www.aucegypt.edu/admissions/mastercard-foundation-scholars-program/FAQs", host=["EG"], levels=["bachelor"], who="africa", kind="foundation", at="The American University in Cairo",
     covers=["tuition", "stipend", "insurance", "housing", "travel"], full=True, place="complete and submit their AUC admission applications by April 1 2027", year=2027,
     closes="submit the scholarship/fellowship application as well as their English testing scores by May 6, 2027",
     says={"name": "Mastercard Foundation Scholars Program", "amount": "The Mastercard Foundation Scholars Program covers tuition, housing, academic fees, health insurance, stipends, program fees and one round-trip flight per academic year",
           "eligibility": "all applicants must possess citizenship of at least one African country and also reside in Africa"},
     note="It's for people finishing secondary school this school year, not for changing university. Applying to AUC is free for Africans from outside Egypt who apply from inside Africa")
call("alu-need", "Scholarships and grants for students with financial need", "African Leadership University", "https://www.alueducation.com/apply-now/", host=["RW"], levels=["bachelor"],
     fields=["business_law", "ict", "social_sciences"], category="grant", covers=["tuition"], closes=None, varies=True, opens="2027-01-05",
     says={"name": "Scholarships and grants are available to those with significant financial need", "amount": "Total annual tuition. $3000 for BEL and BSE and $4000 for IBT",
           "eligibility": "Applications for the May 2027 intake will open on 5 January 2027"},
     note="The fee is already low: $3,000 a year for its business and software degrees, $4,000 for international business. New students start in January, May and September, and you ask for aid once you've applied")
call("auc-mastercard", "Mastercard Foundation Scholars Program at AUC", "Mastercard Foundation and The American University in Cairo",
     "https://www.aucegypt.edu/admissions/fellowships/mastercard-foundation-scholars-program", host=["EG"], levels=["master"], who="africa", kind="foundation", at="The American University in Cairo",
     also=["https://www.aucegypt.edu/admissions/fellowships"], covers=["tuition", "stipend", "insurance", "housing", "travel"], full=True, opens="2026-12-22", age=35,
     closes="Fellowship cycle 2 is from April 6, 2027 until May 6, 2027",
     says={"name": "Mastercard Foundation Scholars Program", "amount": "provides full scholarships and comprehensive support to talented young people from across Africa",
           "eligibility": "Currently residing in an African country and in possession of citizenship of at least one African country"},
     note="Two rounds: until 17 January 2027, then 6 April to 6 May. Your application for the master's itself has to be in two weeks before a round closes, and people who apply for it by 1 April are looked at first. You need an average of at least 3.2 out of 4")
call("ughe-mastercard", "Mastercard Foundation Scholars Program at the University of Global Health Equity", "Mastercard Foundation and the University of Global Health Equity",
     "https://ughe.org/mastercard-foundation-scholars-program-at-the-university-of-global-health-equity/", host=["RW"], levels=["master"], who="africa", kind="foundation", fields=["health"],
     also=["https://ughe.org/admission-for-the-mghd-program-mastercard-foundation-scholars/"], at="University of Global Health Equity", full=True, age=35, opens="2026-12-14",
     covers=["tuition", "living", "travel"], closes="Application Closes 31 January 2027",
     says={"name": "Mastercard Foundation Scholars Program at the University of Global Health Equity",
           "amount": "This full-cost scholarship is available to Masters students, covering tuition fees and living expenses",
           "eligibility": "Applicants must be residents and citizens or hold refugee status in an African country"},
     note="For the master's in global health delivery. A bachelor's in any subject counts, and women, refugees and people with disabilities are especially welcome")
call("hbku-phd", "PhD scholarships at Hamad Bin Khalifa University", "Hamad Bin Khalifa University",
     "https://hbku.edu.qa/scholarship", host=["QA"], levels=["phd"], also=["https://hbku.edu.qa/graduate-admissions"], fields=["engineering", "ict", "health", "social_sciences", "arts_humanities", "business_law"],
     full=True, covers=["tuition", "stipend", "travel"], amount=(9000, 9000, "QAR", "per_month"), how="automatic",
     closes="Admission application deadline for international graduate applicants 01 Feb 2027",
     says={"name": "Scholarship Guidelines for HBKU Graduate Programs", "amount": "International PhD 9,000 QAR 108,000 QAR 45 months",
           "eligibility": "You are considered for scholarships during the admissions process; no separate application is needed"},
     note="Tuition is waived in full and the monthly pay runs for 45 months. Not guaranteed: it goes to selected students, who also work as research assistants")
call("hbku-masters", "Master's scholarships at Hamad Bin Khalifa University", "Hamad Bin Khalifa University",
     "https://hbku.edu.qa/scholarship", host=["QA"], levels=["master"], also=["https://hbku.edu.qa/graduate-admissions"], fields=["engineering", "ict", "health", "social_sciences", "arts_humanities"],
     covers=["tuition", "stipend", "travel"], amount=(7000, 7000, "QAR", "per_month"), how="automatic",
     closes="Admission application deadline for international graduate applicants 01 Feb 2027",
     says={"name": "Scholarship Guidelines for HBKU Graduate Programs", "amount": "International Master’s 7,000 QAR 84,000 QAR 21 months",
           "eligibility": "You are considered for scholarships during the admissions process; no separate application is needed"},
     note="60% to 75% off tuition, and monthly pay for 21 months for selected students. Law and economics master's have no tuition waiver")
# austria charges citizens of the countries on its own list nothing, for the whole degree: only the students' union fee
AT_NAME, AT_NOTE = "Tuition fee waiver for students from developing countries", "It lasts for the whole degree and there's nothing to win: a place is enough. You pay the students' union fee, about €26 a semester, and your own living costs. "
call("wu-vienna-waiver", AT_NAME, "WU Vienna University of Economics and Business", "https://www.wu.ac.at/en/students/getting-organized/tuition-fees-students-union-oeh-dues",
     host=["AT"], levels=["master"], fields=["business_law", "social_sciences"], category="fee_waiver", how="automatic", covers=["tuition"], off=100, pays="no tuition",
     who=("between", "The permanent waiver of tuition fees applies to students from any of the following countries:", "Non-degree program students"),
     also=["https://www.wu.ac.at/en/programs/application-and-admission/deadlines-rolling-admission"], closes="March 8, 2027 (23:59 CET) Deadline Priority deadline III",
     says={"name": "tuition fees", "amount": "A permanent waiver of tuition fees is granted to degree program students who are citizens of one of the least developed countries according to the Tuition Fee Ordinance"},
     note=AT_NOTE + "Its English-taught master's degrees take applications in batches. Apply as early as you can: WU warns that a late residence permit can cost you the start of the year")
call("tu-wien-waiver", AT_NAME, "TU Wien", "https://www.tuwien.at/en/studies/admission/students-union-fee-and-tuition-fee/tuition-fee",
     host=["AT"], levels=["master", "phd"], fields=["engineering", "ict", "natural_sciences"], category="fee_waiver", how="automatic", covers=["tuition"], off=100, pays="no tuition", opens="2027-01-16",
     who=("between", "Only the ÖH fee is to be paid for the entire duration of studies.", "Other non-EU-countries"), also=["https://www.tuwien.at/en/studies/admission/academic-calendar"],
     closes="Winter semester 2027/28 16 January until 15 July 2027",
     says={"name": "Exemption, waiver and reimbursement of tuition fees", "amount": "are generally exempt from paying tuition fees"},
     note=AT_NOTE + "Check the language: many of its master's degrees are taught in English, not all")
call("vienna-waiver", AT_NAME, "University of Vienna", "https://studieren.univie.ac.at/en/studying-and-learning/financial-matters/amount-of-the-tuition-fee/students-union-fee",
     host=["AT"], levels=["master", "phd"], category="fee_waiver", how="automatic", covers=["tuition"], off=100, pays="no tuition", opens="2027-03-01",
     who=("between", "with citizenship from one of the following countries during the full duration of their studies.", "Exemption 2"),
     also=["https://studieren.univie.ac.at/en/applying-for-a-programme/deadlines"], closes="Academic year 2027/28: 1 March to 6 April 2027",
     says={"name": "Students from designated developing countries",
           "amount": "The tuition fee is remitted for students with citizenship from one of the following countries during the full duration of their studies"},
     note=AT_NOTE + "6 April is for master's degrees that choose their students. Most of the others take applications from abroad from 31 May to 28 June, and most PhDs take them all year")
call("boku-waiver", AT_NAME, "BOKU University, Vienna", "https://boku.ac.at/en/studienservices/themen/studienbeitraege-foerderungen/hoehe-des-studienbeitrages",
     host=["AT"], levels=["master", "phd"], fields=["agriculture", "natural_sciences", "engineering"], category="fee_waiver", how="automatic", covers=["tuition"], off=100, pays="no tuition", opens="2027-03-01",
     who=("between", "irrespective of any tuition fee waivers.", "Non-degree programme students"), also=["https://boku.ac.at/en/studienservices/themen/zulassung"],
     closes="from March 1 to May 31st for admission in the winter semester", year=2027,
     says={"name": "waiver of tuition fees", "amount": "A permanent waiver of tuition fees is granted to degree programme students who are citizens of one of the least developed countries"},
     note=AT_NOTE + "It teaches farming, forests, water, food and the environment. Check that your master's is taught in English")
call("innsbruck-waiver", AT_NAME, "University of Innsbruck", "https://www.uibk.ac.at/en/admission-department/admission/tuition-fee-and-financial-support/",
     host=["AT"], levels=["master", "phd"], category="fee_waiver", how="automatic", covers=["tuition"], off=100, pays="no tuition", varies=True, closes=None,
     who=("between", "Least Developing countries »", "Students, who are enrolled in a joint study programme"),
     says={"name": "Degree students from developing countries", "amount": "Degree students from developing countries are automatically exempted from paying tuition fees by the system"},
     note=AT_NOTE + "The dates for autumn 2027 aren't out. For autumn 2026 people from outside Europe could apply from 1 April to 15 May")
# flanders: students from the poorest countries pay what europeans do, where everyone else from outside europe pays far more
GENT = "https://www.ugent.be/student/en/administration/tuition/tuition-fee-master-programme-not-advanced-and-masters-programme-in-teaching.htm/tuitionmasterteacher20272028.htm"
# the countries in the first two columns of the oecd's list, less those that have left the least developed ones since
LEAST = "AF AO BF BI KH CF TD KM CD DJ ER ET GM GN GW HT KI LS LR MG MW ML MR MZ MM NE RW SN SL SB SO SS SD TZ TL TG TV UG YE ZM KP SY".split()
call("vub-european-fee", "European tuition fee for students from developing countries", "Vrije Universiteit Brussel", "https://www.vub.be/sites/default/files/2026-12/2026_Studiegeld_tarieven_NEER_2728_ENG.pdf",
     host=["BE"], levels=["master"], category="tuition_discount", how="automatic", covers=["tuition"], off=70, who=LEAST, pays="€1,229.70 a year, what Europeans pay",
     course="biomedical engineering, photonics, optics, marine science, oceanography, aquatic science, limnology",
     only="the master's degrees in biomedical engineering, photonics engineering, and marine and lacustrine science",
     also=["https://www.vub.be/en/studying-vub/apply-and-enrol-vub/admission-requirements-and-deadlines/when-can-you-apply"], closes="apply before 1 April 2027 (last day: 31 March)",
     says={"name": "Tuition Fee under EEA Rate", "amount": "fixed amount € 317,70 + € 15,20 per ECTS = € 1229,70", "eligibility": "Students from countries listed in the 2 left columns of the OECD/DAC list"},
     note="Nothing to win: a place is enough. You'd still pay your own living costs. Everyone else from outside Europe pays about €5,300 a year or more")
call("ghent-european-fee", "European tuition fee for students from developing countries", "Ghent University", GENT, host=["BE"], levels=["master"], category="tuition_discount", how="automatic",
     covers=["tuition"], off=90, pays="€1,229.70 a year instead of €12,557.70", year=2027, closes="Students who need a visa Students who don’t need a visa Start up online application October - March October - May Submit application Before 1 APRIL",
     who=("between", "(per capita GNI < $1005 in 2010)", "$"),
     also=["https://www.ugent.be/student/nl/administratie/studiegeld/oeso-dac/list-of-developing-countries-from-2027-28.pdf", "https://www.ugent.be/prospect/en/administration/application/application-degree/deadlines.htm"],
     says={"name": "Tuition Fee for EEA-students and non-EEA-students who pay the same tuition fee as EEA-students", "amount": "€ 317.70 fixed amount + € 15.20 per credit. For 60 credits: € 1229.70",
           "eligibility": "Student from OESO/DAC recognised developing country (lowest 2 categories)",
           "full fee": "For all new enrolments in the AY 2027-2028 € 317.70 fixed amount + € 103.20 per credit + € 100.80 per credit For 60 credits: € 12557.70"},
     note="Nothing to win: a place is enough. You'd still pay your own living costs. Your whole application, with your degree already verified, has to be in before 1 April. Some master's degrees close earlier, so check yours")
KUL_SCI = "https://www.kuleuven.be/scholarships/year/2027-2028/science-fee-waiver"
call("kuleuven-science-waiver", "Faculty of Science Fee Waiver", "KU Leuven", KUL_SCI, host=["BE"], levels=["master"], fields=["natural_sciences"], category="tuition_discount", how="automatic",
     covers=["tuition"], closes=None, who=("between", "Procedure 1 applies to the following nationalities", "Procedure 2 for the following countries"),
     says={"name": "The Faculty of Science Fee Waiver", "amount": "will pay EUR 5.368,6 in the 2027-2028 academic year",
           "eligibility": "There is no selection procedure. Students who are accepted onto an eligible programme and are eligible for this waiver based on their nationality will automatically receive the waiver"},
     note="You'd pay €5,368.60 for the year and not the full fee, for the whole master's. A place on one of its science master's degrees is enough")
call("kuleuven-science-waiver-register", "Faculty of Science Fee Waiver", "KU Leuven", KUL_SCI, host=["BE"], levels=["master"], fields=["natural_sciences"], category="tuition_discount",
     covers=["tuition"], closes="Procedure 2 : 1 March 2027", who=("between", "Procedure 2 for the following countries", "Academic requirements"),
     says={"name": "The Faculty of Science Fee Waiver", "amount": "will pay EUR 5.368,6 in the 2027-2028 academic year"},
     note="You'd pay €5,368.60 for the year and not the full fee, for the whole master's. Register on the faculty's form by 1 March, with proof that you've applied for the master's")
NTU = "https://www.ntu.edu.sg/admissions/graduate/"
call("ntu-research-scholarship", "NTU Research Scholarship", "Nanyang Technological University, Singapore", NTU + "financialmatters/scholarships/rss",
     host=["SG"], levels=["master", "phd"], also=[NTU + "radmissionguide"], fields=["engineering", "ict", "natural_sciences", "business_law"], full=True,
     amount=(2900, 3000, "SGD", "per_month"), covers=["tuition", "stipend"], only="degrees by research, with a thesis", at="Nanyang Technological University",
     closes="August (Semester 1) 1 October 31 January", year=("31 January", 2027),
     says={"name": "The NTU Research Scholarship is awarded to outstanding graduate students for research",
           "amount": "In addition to the monthly stipend, the award also covers the annual tuition fee",
           "eligibility": "You are eligible for this scholarship if you are a local or international student seeking admission as a full-time candidate pursuing a Graduate Research programme at NTU"},
     note="Ask for it inside your application for the place. S$3,000 a month for a PhD, S$2,900 for a master's by research, and nothing to pay back in work. Citizens of the countries it lists, Ethiopia, Uganda and Tanzania among them, "
          "who have always lived there don't pay the S$50 application fee. Arts, social sciences, communication, medicine and international studies have closed for this year")
call("uiii-scholarship", "UIII Scholarship for master's students", "Universitas Islam Internasional Indonesia (UIII)", "https://admissions.uiii.ac.id/home/en",
     host=["ID"], levels=["master"], fields=["social_sciences", "business_law", "arts_humanities", "ict"], age=35, opens="2027-04-22", covers=["tuition"],
     closes="22 – 29 Apr 2027 Scholarship Application Period", place="31 Mar 2027 Admissions Deadline",
     says={"name": "UIII Scholarship", "eligibility": "This scholarship is intended for Indonesian and International students pursuing Master's program offered at UIII"},
     note="Only for people without a master's degree yet. Its guide, on the same page, says what it pays. Applying for the place costs 50 US dollars and needs TOEFL iBT 80 or IELTS 6.0, unless you studied in English")
QU = "https://www.qu.edu.qa/en-us/"
QU_HOW = "Apply for the place by that day at Qatar University's admissions portal: the department then puts forward the ones it admits, after an interview. You study full-time and can't hold a job. "
call("qatar-university-masters", "Full Scholarship Package for master's students at Qatar University", "Qatar University", QU + "newsroom/newsdetails/33938",
     host=["QA"], levels=["master"], fields=["health", "ict", "natural_sciences", "engineering"], full=True, amount=(10000, 10000, "QAR", "per_month"), covers=["tuition", "stipend", "housing", "travel", "insurance"],
     course="public health, nutrition, biomedical sciences, pharmacy, computing, computer science, materials science",
     closes="The application period for the Fall 2027 semester runs until Sunday, 28 February 2027",
     says={"name": "The Full Scholarship Package combines a full tuition waiver with a monthly financial stipend",
           "amount": "International students receiving the Full Scholarship Package also benefit from a monthly housing allowance of QAR 4,000, in addition to airfare and healthcare",
           "eligibility": "international students are eligible to apply for the Full Scholarship Package only"},
     note=QU_HOW + "QAR 6,000 a month and QAR 4,000 for housing. Only for six master's: public health, nutrition, biomedical sciences, pharmacy, computing, and materials science")
call("qatar-university-phd", "Full Scholarship Package for PhD students at Qatar University", "Qatar University", QU + "newsroom/newsdetails/33938",
     host=["QA"], levels=["phd"], fields=["health", "ict", "natural_sciences", "engineering"], full=True, amount=(14000, 14000, "QAR", "per_month"), covers=["tuition", "stipend", "housing", "travel", "insurance"],
     course="health sciences, public health, biology, environmental science, computer science, computer engineering, electrical engineering, civil engineering",
     closes="The application period for the Fall 2027 semester runs until Sunday, 28 February 2027",
     says={"name": "The Full Scholarship Package combines a full tuition waiver with a monthly financial stipend",
           "amount": "PhD level: QAR 20,000 for Qatari students. QAR 10,000 for non-Qatari students residing in the State of Qatar. QAR 10,000 for international students",
           "eligibility": "international students are eligible to apply for the Full Scholarship Package only"},
     note=QU_HOW + "QAR 10,000 a month and QAR 4,000 for housing. Only for PhDs in health sciences, biological and environmental sciences, computer science, and computer, electrical or civil engineering")
call("kfupm-undergraduate", "Scholarship Program for Undergraduate Students at KFUPM", "King Fahd University of Petroleum and Minerals", "https://ses.kfupm.edu.sa/scholarships",
     host=["SA"], levels=["bachelor"], fields=["engineering", "ict", "natural_sciences", "business_law"], category="tuition_discount", amount=(2000, 20000, "SAR", "per_year"), covers=["tuition"],
     closes="Application deadline: 30 June 2027",
     says={"name": "Scholarship Program for Undergraduate Students", "amount": "starting from 10% up to 100% of tuition fee",
           "eligibility": "This scholarship is for international students (inside or outside the Kingdom) who are admitted to KFUPM on a full-time basis"},
     note="The fee is SAR 20,000 a year, and the committee decides from your family's income and your marks. Apply for the place first: check on the university's admissions page when that closes")
call("kfupm-masters-discount", "Vision 2030 Destination KSA Discount for master's students at KFUPM", "King Fahd University of Petroleum and Minerals", "https://ms.kfupm.edu.sa/",
     host=["SA"], levels=["master"], fields=["engineering", "ict", "natural_sciences", "business_law"], category="tuition_discount", off=25, covers=["tuition"], how="automatic", opens="2027-01-03",
     closes="07 Feb 2027 Last Day for submitting Online Application and Uploading Documents",
     says={"name": "Vision 2030 Destination KSA Discount", "amount": "Vision 2030 Destination KSA Discount: 25% for international students",
           "eligibility": "Open to Saudi and International students of both genders"},
     note="For the project-based master's degrees. Registering in the early cycle takes another 25% off")
call("khalifa-bachelor", "Scholarships for international students: bachelor's", "Khalifa University", "https://www.ku.ac.ae/scholarships-undergraduate", host=["AE"], levels=["bachelor"],
     also=["https://www.ku.ac.ae/undergraduate-admissions"], fields=["engineering", "ict", "natural_sciences"], category="fee_waiver", how="automatic", covers=["tuition"],
     closes="Applications will be accepted until 1 February 2027",
     says={"name": "Scholarships for International Students", "amount": "Tier I Full coverage of tuition fees. Textbooks provided by the University. Tier II Partial waiver of 75% of tuition fees",
           "eligibility": "The scholarship supports UAE National and International students pursuing a Bachelor’s degree at Khalifa University"},
     note="There are five levels, from the whole fee down to textbooks only, and few places. You need IELTS 6.0 or TOEFL 79, and to have finished school in the last two years")
call("khalifa-phd", "PhD scholarships at Khalifa University", "Khalifa University",
     "https://www.ku.ac.ae/scholarships-graduate", host=["AE"], levels=["phd"], off=100, covers=["tuition", "stipend", "housing", "insurance", "travel"], also=["https://ku.ac.ae/postgraduate-admissions"], fields=["engineering", "ict", "natural_sciences", "health"],
     closes="Postgraduate Admissions for Fall 2027 are now open for PhD programs only. Applications will be accepted until 1 February 2027",
     says={"name": "PhD Scholarships", "amount": "Full or partial tuition fee coverage Monthly stipend",
           "eligibility": "SCHOLARSHIPS FOR UAE NATIONAL AND INTERNATIONAL STUDENTS"},
     note="Say in your PhD application that you'd like to be considered for a scholarship")

# ---------- Asia ----------
call("taiwan-icdf", "TaiwanICDF International Higher Education Scholarship", "International Cooperation and Development Fund (TaiwanICDF)",
     "https://www.icdf.org.tw/wSite/np?ctNode=31562&CtUnit=364&BaseDSD=7&mp=2", host=["TW"], levels=["master", "phd"], kind="government",
     also=["https://www.icdf.org.tw/wSite/DownloadFile?type=attach&file=f1798450197955.pdf&realname=2027+TaiwanICDF+Scholarship+Application+Guidebook_v3.pdf"],
     who=("between", "52 countries across 7 regions", r"Note: \*"), fields=["agriculture", "business_law", "engineering", "health", "ict", "natural_sciences", "social_sciences"], full=True,
     covers=["tuition", "stipend", "housing", "insurance", "travel"], opens="2026-12-01", closes="scholarship applications open from December 1, 2026 to March 15, 2027",
     says={"name": "TaiwanICDF International Higher Education Scholarship Program", "amount": "offers full scholarships to outstanding students from partner countries",
           "eligibility": "Be a national of an eligible partner country"},
     note="You also apply to the university itself, and some of them close earlier: the first on 28 January 2027")
call("brunei-government", "Government of Brunei Darussalam Scholarship to Foreign Students", "Government of Brunei Darussalam",
     "https://www.mfa.gov.bn/scholarships/applications", host=["BN"], levels=["bachelor", "master"], kind="government", also=["https://www.mfa.gov.bn/scholarships/applications#app"],
     opens="2026-12-15", closes="Applications close 15 February 2027",
     says={"name": "Government of Brunei Darussalam Scholarship to Foreign Students",
           "eligibility": "Applicants must be 25 years of age or below for Undergraduate and Diploma programmes, and 35 years of age or below for Postgraduate Master's Degree programmes"},
     note="Up to 25 years old for a bachelor's or diploma, up to 35 for a master's, on 1 July 2027. Not for people who have already studied in Brunei")
call("iccr-africa-maitri", "India-Africa Maitri Scholarship (ICCR)", "Indian Council for Cultural Relations (ICCR), Government of India", "https://www.eoiaddisababa.gov.in/content/ICCR_Scholarship_Announcement.pdf", also=["https://www.hciaccra.gov.in/listview/MTA1Mw"],
     host=["IN"], levels=["bachelor", "master", "phd"], who="africa", kind="government", fields=["engineering", "ict", "natural_sciences", "social_sciences", "arts_humanities", "education", "business_law", "agriculture"], full=True, covers=["tuition", "stipend", "housing", "travel"], closes=None, varies=True, apply_url="http://a2ascholarships.iccr.gov.in",
     says={"name": "India-Africa Maitri Scholarship Scheme", "amount": "Return economy class airfare Full tuition fees Monthly living allowance Accommodation in campus hostels", "eligibility": "India- Africa Maitri Scholarship Scheme for African countries"},
     age=35, note="Ethiopia had 130 places in 2026-27, in engineering, IT, business and arts, and Ghana 70. That round was open from 27 February to 15 April 2026; the dates for 2027-28 aren't out yet. No medicine, law or five-year joint degrees. For a PhD you can be up to 40")
call("kaist-bachelor", "KAIST Scholarship for international undergraduates", "Korea Advanced Institute of Science and Technology (KAIST)",
     "https://admission.kaist.ac.kr/intl-undergraduate/support/scholarships/kaist", host=["KR"], levels=["bachelor"], also=["https://admission.kaist.ac.kr/intl-undergraduate/application/ApplicationGuide/ApplicationTimeline"],
     fields=["engineering", "ict", "natural_sciences"], full=True, covers=["tuition", "stipend", "insurance"], amount=(350000, 350000, "KRW", "per_month"), opens="2026-11-10",
     closes="November 10, 2026 ~ January 14, 2027, 6:00 PM (KST)",
     says={"name": "KAIST Scholarships", "amount": "Full tuition fee: tuition exemption for 8 semesters Living expenses: 350,000 KRW per month", "eligibility": "We offer KAIST Scholarships to admitted students"},
     note="There's no separate form: choose the KAIST Scholarship inside the application. Your recommendation letter can follow until 21 January")
call("apu-tuition-reduction", "APU Tuition Reduction Scholarship", "Ritsumeikan Asia Pacific University",
     "https://s3-ap-northeast-1.amazonaws.com/apumate-doc/international/ApplicationHandbook_UG_ENG_27_5_revised_linked%20%281%29.pdf", host=["JP"], levels=["bachelor"],
     apply_url="https://admissions.apu.ac.jp/en/costs/", fields=["business_law", "social_sciences"], category="fee_waiver", covers=["tuition"], closes="GFA5 January 21, 2027 March 3, 2027",
     says={"name": "APU Tuition Reduction Scholarship", "amount": "A tuition reduction of 100%, 80%, 65%, 50%, or 30%", "eligibility": "Apply for admission as an international applicant"},
     note="Ask for it inside your application, with an essay and a letter of recommendation. There's an earlier round until 20 January, and applying early gives you a better chance. The courses are taught in English")
call("hku-entrance", "Entrance scholarships for undergraduates", "The University of Hong Kong", "https://admissions.hku.hk/sites/default/files/2026-09/HKU_General_Information_NJ_2027.pdf",
     host=["HK"], levels=["bachelor"], category="fee_waiver", how="automatic", covers=["tuition", "housing", "living"], closes="Applicants may still submit an application until August 25, 2027",
     apply_url="https://admissions.hku.hk/",
     says={"name": "Entrance Scholarship", "amount": "The entrance scholarship for top-ranking students may go up to a value equivalent to a full tuition fee waiver plus an accommodation scholarship and a living allowance per year",
           "eligibility": "All applicants will be considered for entrance scholarships. Separate application is not required"},
     note="It goes to the strongest school results. Places fill as offers go out, so apply now, not in August")
HKBU = "https://admissions.hkbu.edu.hk/"
call("hkbu-overseas", "Admission Scholarship Scheme for Overseas Applicants", "Hong Kong Baptist University", HKBU + "fees-and-scholarships.html",
     host=["HK"], levels=["bachelor"], category="fee_waiver", how="automatic", covers=["tuition", "living"], off=100, amount=(None, 292500, "HKD", "per_year"),
     also=[HKBU + "content/ito/en/_jcr_content.ssocheck.json?pathPdf=%2Fcontent%2Fdam%2Fao-assets%2Fdocument%2Fdownload-area%2Finternational-qualifications.pdf"],
     closes="17 Nov 1 Feb 2 2 Feb 31 May", year=("1 Feb", 2027),
     says={"name": "Admission Scholarship Scheme for Overseas Applicants", "amount": "Full Scholarship (100% tuition HKD240,000 + living subsidies HKD52,500)",
           "eligibility": "These scholarships* are available to non-local applicants at the time of entrance into HKBU. No separate application is required"},
     note="There are three sizes: everything above, the whole tuition fee, or half. They go to the strongest school results. After 1 February the university still takes applications until 31 May, for the places that are left")
call("eduhk-non-local", "Entrance Scholarship for Non-local Students", "The Education University of Hong Kong", "https://www.apply.eduhk.hk/ug/scholarships",
     host=["HK"], levels=["bachelor"], category="fee_waiver", covers=["tuition", "living"], off=100, amount=(105000, 270000, "HKD", "per_year"), also=["https://www.apply.eduhk.hk/ug/nonlocal_dates"],
     closes="7 May 2027 Late Round Application Deadline",
     says={"name": "EdUHK Entrance Scholarship for Non-local Students", "amount": "Full Scholarship: $270,000 p.a. (renewable) Tuition Scholarship: $210,000 p.a. (renewable) Half-tuition Scholarship: $105,000 p.a. (renewable)"},
     note="The main round closes on 6 January. The late round, until 7 May, fills the places that are left as applications arrive")
call("lingnan-non-local", "Non-local Student Scholarships", "Lingnan University, Hong Kong", "https://www.ln.edu.hk/admissions/ug/your-future-begins-now-apply/fees-and-scholarships",
     host=["HK"], levels=["bachelor"], category="fee_waiver", how="automatic", covers=["tuition", "housing", "living"], off=100,
     also=["https://www.ln.edu.hk/admissions/ug/apply-now/overseas-and-mainland-applicants-holding-international-qualifications"], closes="28 February 2027 Main Round Deadline",
     says={"name": "Lingnan University Non-local Student Scholarships", "amount": "Full Scholarship (covering tuition, hostel, and partial academic and living expenses) Full-tuition Scholarship Half-tuition Scholarship",
           "eligibility": "Applicants of the University's UGC-funded first-year programme will be considered automatically for the following scholarships"},
     note="A last round for students from abroad closes on 30 June, for the places that are left")
call("hkust-admissions", "University Admissions Scholarship", "The Hong Kong University of Science and Technology", "https://join.hkust.edu.hk/university-admissions-scholarship-for-other-qualifications-holders",
     host=["HK"], levels=["bachelor"], category="fee_waiver", how="automatic", covers=["tuition", "living"], off=100,
     also=["https://join.hkust.edu.hk/admissions/international-qualifications", "https://join.hkust.edu.hk/global-learners-scholarship"],
     closes="June 30 Year 2027 Description Title Application Closes", year=("June 30", 2027),
     says={"name": "University Admissions Scholarship for Other Qualifications Holders",
           "amount": "The largest amount of scholarship funding is equivalent to the full tuition fee plus an allowance of HKD65,000 per academic year",
           "eligibility": "All undergraduate program applicants from underrepresented nationalities are automatically considered"},
     note="Its Global Learners Scholarship pays the whole tuition fee for people from countries with few students there. Applications are read as they arrive, so apply now, not in June")
call("cuhk-admission", "Admission scholarships for undergraduates", "The Chinese University of Hong Kong", "https://admission.cuhk.edu.hk/fees-financing-your-studies/scholarships/admission-scholarships-for-undergraduates-only/",
     host=["HK"], levels=["bachelor"], category="fee_waiver", how="automatic", covers=["tuition", "living"], off=100,
     also=["https://admission.cuhk.edu.hk/application/overseas-other-qualifications-non-local-international-team/important-dates/"], closes="7 Jan 2027 Application Deadline for Regular Round",
     says={"name": "Admission Scholarships", "amount": "The value of each Admission Scholarship ranges from HK$5,000 to a full-tuition coverage",
           "eligibility": "There is no need for the students to apply for these scholarships"},
     note="Some also pay an allowance of up to HK$66,000 a year. They go to the strongest school results")
call("kaist-graduate", "KAIST Scholarship for international graduate students", "Korea Advanced Institute of Science and Technology (KAIST)",
     "https://admission.kaist.ac.kr/intl-graduate/FinancialSupport/Scholarship", host=["KR"], levels=["master", "phd"], also=["https://admission.kaist.ac.kr/wz/api/board/44/2279/download/0"],
     fields=["engineering", "ict", "natural_sciences", "business_law"], full=True, covers=["tuition", "stipend", "insurance"], opens="2027-01-07", closes="Online Application January 7 – February 5, 2027",
     says={"name": "KAIST Scholarship", "amount": "The KAIST Scholarship covers full tuition fees and provides stipends, benefiting 94% of our international student body",
           "eligibility": "Open to international applicants for KAIST graduate programs"},
     note="Choose the KAIST Scholarship as your way of paying inside the application: there's no separate form")

# taiwan's universities waive the fee for the foreign students they want most, asked for inside the course application
call("nthu-bachelor", "NTHU International Student Scholarship for undergraduates", "National Tsing Hua University",
     "https://oga.site.nthu.edu.tw/var/file/524/1524/img/4520/ApplicationGuidelinesforFall2027(UG).pdf", host=["TW"], levels=["bachelor"], category="fee_waiver", covers=["tuition", "stipend"],
     apply_url="https://apply.nthu.edu.tw/", closes="The deadline to apply is January 25", year=2027,
     says={"name": "NTHU International Student Scholarship for Fall 2027 Prospective Students",
           "amount": "Provides full subsidies covering tuition, miscellaneous fees and Full Scholarship 獎學金種類 credit fees, and includes a monthly living allowance NTD 5000",
           "eligibility": "An individual of foreign nationality, who has never held Republic of China"},
     note="There are two kinds: the whole fee with a small monthly allowance, or the whole fee alone. It's for up to four years, one year at a time. The form closes at 15:00 Taiwan time, and everyone uploads a bank statement showing 4,000 US dollars or proof of a scholarship they already have")
call("nthu-graduate", "NTHU International Student Scholarship for master's and PhD students", "National Tsing Hua University",
     "https://oga.site.nthu.edu.tw/var/file/524/1524/img/4339/320629346.pdf", host=["TW"], levels=["master", "phd"], category="fee_waiver", covers=["tuition", "stipend"],
     also=["https://apply.nthu.edu.tw/en/article/215-admission"], apply_url="https://apply.nthu.edu.tw/en/article/215-admission", opens="2026-12-15", closes="Application Deadline: 3:00 p.m., February 25, 2027",
     says={"name": "National Tsing Hua University International Students Scholarship Regulations", "amount": "Provides full subsidies covering tuition, miscellaneous fees and credit fees, and includes a monthly living allowance as follows",
           "eligibility": "New international students applying for admission to NTHU"},
     note="Ask for it inside the course application. The monthly allowance is small: 5,000 Taiwan dollars for a master's and at least 10,000 for a PhD, and some students get the fee waiver alone. It lasts up to two years for a master's and five for a PhD")
call("ncku-elite-phd", "NCKU Elite Doctoral Scholarship", "National Cheng Kung University", "https://oia.ncku.edu.tw/p/404-1032-229890.php?Lang=en",
     host=["TW"], levels=["phd"], category="fee_waiver", how="automatic", covers=["tuition", "stipend"], also=["https://oia.ncku.edu.tw/p/404-1032-229817.php?Lang=en"], opens="2026-12-11", closes="Application Deadline March 3, 2027",
     says={"name": "NCKU Elite Doctoral Scholarship", "amount": "Full waiver of tuition and miscellaneous fees (including basic credit fees), along with a monthly stipend of up to NT$25,000",
           "eligibility": "Eligibility: Full-time PhD students in years 1-4 of their program"},
     note="There's no form: the department puts names forward from the PhD applications. Write to a professor there first")
call("ncku-distinguished", "NCKU Distinguished International Student Scholarship", "National Cheng Kung University", "https://oia.ncku.edu.tw/p/404-1032-229890.php?Lang=en",
     host=["TW"], levels=["bachelor", "master"], category="fee_waiver", how="automatic", covers=["tuition"], also=["https://oia.ncku.edu.tw/p/404-1032-229817.php?Lang=en"], opens="2026-12-11", closes="Application Deadline March 3, 2027",
     says={"name": "NCKU Distinguished International Student Scholarship", "amount": "Waiver of tuition and miscellaneous fees (including basic credit fees)",
           "eligibility": "Newly admitted undergraduate, master's, and Ph.D. students"},
     note="There's no form: every new application is considered. Undergraduates get the tuition waived. Some colleges add a monthly allowance, and master's applicants are interviewed")
call("nsysu-outstanding", "NSYSU Scholarships for Outstanding International Students", "National Sun Yat-sen University", "https://oia.nsysu.edu.tw/p/412-1308-20573.php?Lang=en",
     host=["TW"], levels=["master", "phd"], category="fee_waiver", covers=["tuition", "stipend"], opens="2027-01-15", closes="Fall entry: January 15–March 15", year=2027,
     says={"name": "NSYSU Scholarships for Outstanding International Students", "amount": "A tuition and fees waiver. A monthly stipend of TWD 15,000",
           "eligibility": "Select “Yes” for the scholarship option in the online degree application system"},
     note="A PhD gets the monthly stipend too, for up to three years, and needs a professor there to agree first. A master's gets the fee waiver for up to two years")
call("ntut-graduate", "NTUT International Graduate Student Scholarship", "National Taipei University of Technology", "https://oia.ntut.edu.tw/p/412-1032-13793.php?Lang=en",
     host=["TW"], levels=["master", "phd"], category="fee_waiver", covers=["tuition", "stipend"], also=["https://oia.ntut.edu.tw/p/412-1032-13828.php?Lang=en"], opens="2026-12-01", closes="Application period: Dec. 1, 2026 to Mar. 10, 2027",
     says={"name": "NTUT International Graduate Student Scholarship", "amount": "1st year — Full tuition waiver + NT$6,000 monthly stipend",
           "eligibility": "Tuition waiver and stipend for outstanding international and overseas Chinese master’s students"},
     note="Ask for it inside the course application. That's the master's amount; a PhD gets the whole fee and NT$12,000 a month for up to four years")
call("ntut-president-award", "NTUT President Award for new international undergraduates", "National Taipei University of Technology", "https://oia.ntut.edu.tw/p/412-1032-13793.php?Lang=en",
     host=["TW"], levels=["bachelor"], category="fee_waiver", covers=["tuition", "stipend"], also=["https://oia.ntut.edu.tw/p/412-1032-13828.php?Lang=en"], opens="2026-12-01", closes="Application period: Dec. 1, 2026 to Mar. 10, 2027",
     says={"name": "NTUT International Undergraduate Student Scholarship: President Award", "amount": "1 year — Full tuition waiver + Monthly stipend NT$8,000 or NT$15,000",
           "eligibility": "For outstanding new international freshmen selected by departments/colleges"},
     note="It's for the first year. Ask for it inside the course application")
call("nycu-new-students", "NYCU International Student Scholarship", "National Yang Ming Chiao Tung University",
     "https://mse.nycu.edu.tw/wp-content/uploads/2024/01/NYCU_ScholarshipRegulationlatest-version.pdf", host=["TW"], levels=["bachelor", "master", "phd"], category="fee_waiver", covers=["tuition", "stipend"],
     also=["https://oia.nycu.edu.tw/oia/en/app/artwebsite/view?module=artwebsite&id=785&serno=07d9ede2-e896-4efe-a671-2b86dbc2a0d8",
           "https://oia.nycu.edu.tw/oia/en/app/data/view?id=792&module=nycu0012&serno=0f046f83-4147-4ec7-8921-bbaccd8c678f"],
     apply_url="https://oia.nycu.edu.tw/oia/en/app/data/view?id=792&module=nycu0012&serno=0f046f83-4147-4ec7-8921-bbaccd8c678f", opens="2026-12-20", closes="Online application system deadline: AM 11:59, March 15, 2027",
     says={"name": "NYCU International Student Scholarship", "amount": "full waiving of tuition and credit fees",
           "eligibility": "New students with outstanding grades who have not received scholarships or grants from the Taiwan government"},
     note="Ask for it inside the course application. Each department decides who gets the fee waived, a monthly allowance, or both")
call("ntu-on-admission", "NTU Scholarship for International Degree Students", "National Taiwan University", "https://isss.ntu.edu.tw/finances/scholarships/",
     host=["TW"], levels=["bachelor", "master", "phd"], category="fee_waiver", covers=["tuition", "stipend"], also=["https://admissions.ntu.edu.tw/apply/degree-students/international-students/"],
     apply_url="https://admissions.ntu.edu.tw/apply/degree-students/international-students/", opens="2026-12-01", closes="Open Application Period: December 1, 2026 (11AM) – January 28, 2027 (4PM)", amount=(8000, 8000, "TWD", "per_month"),
     says={"name": "NTU Scholarship for International Degree Student", "amount": "Tuition waiver and monthly stipend of NT 8,000 Note: Tuition fees of up to NTD 100,000 will be waived",
           "eligibility": "If you are interested in applying to NTU and for the NTU Scholarship, please refer to: Overseas Student Admissions"},
     note="Ask for it inside the course application. It takes up to NT$100,000 off the fee, not the credit fees, for up to four years, or two for a master's")

# the chinese government's scholarship, asked for through a university (type B). it pays the same everywhere: tuition, a room,
# insurance and an allowance of 3,000 yuan a month for a master's, 3,500 for a doctorate. each university has its own closing date
def china(ref, uni, url, closes, amount, *, name="Chinese Government Scholarship", opens=None, fields=("any",), eligibility=None, note="", also=(), age=None):
    call(f"csc-{ref}", f"Chinese Government Scholarship at {uni}", "China Scholarship Council", url, host=["CN"], levels=["master", "phd"], kind="government", at=uni, full=True, covers=["tuition", "stipend", "housing", "insurance"],
         also=also, amount=(3000, 3500, "CNY", "per_month"), opens=opens, closes=closes, fields=fields, age=age, says={"name": name, "amount": amount, **({"eligibility": eligibility} if eligibility else {})},
         note="You apply to the university and on the Chinese government's own site, by the same day. A master's needs a bachelor's, usually before you're 35, and a doctorate a master's before 40. "
              "Some degrees are taught in English; the ones in Chinese ask for an HSK certificate" + (f". {note}" if note else ""))


UCAS = "https://english.ucas.ac.cn/index.php/admission/international-students/financial-aid/"
call("csc-ucas", "Chinese Government Scholarship at the University of Chinese Academy of Sciences", "China Scholarship Council", UCAS + "6824-call-for-2027-chinese-government-scholarship-for-international-students-to-study-at-ucas",
     host=["CN"], levels=["master", "phd"], kind="government", at="University of Chinese Academy of Sciences", full=True, covers=["tuition", "stipend", "housing", "insurance"], amount=(3500, 5000, "CNY", "per_month"),
     fields=["natural_sciences", "engineering", "ict", "agriculture", "health"], closes="APPLICATION DEADLINE February 28 th , 2027",
     says={"name": "Call for 2027 Chinese Government Scholarship for International Students", "amount": "Successful PhD applicants will receive a monthly stipend of RMB 5,000", "eligibility": "Applicants must be non-Chinese citizens holding a valid passport"},
     note="A master's pays RMB 3,500 a month. You apply on the university's own site and on the Chinese government's, with the same information, by the same day")
call("cas-anso", "CAS-ANSO Scholarship", "Chinese Academy of Sciences and ANSO", "https://www.anso.org.cn/programmes/talent/scholarship/", host=["CN"], levels=["master", "phd"], kind="government",
     at="University of Chinese Academy of Sciences", also=[UCAS + "6825-cas-anso-scholarship-2027-call-for-applications-to-study-at-ucas"], full=True, covers=["tuition", "stipend", "insurance", "travel"],
     amount=(3000, 7000, "CNY", "per_month"), fields=["natural_sciences", "engineering", "ict", "agriculture", "health"], opens="2026-11-17", age=35,
     closes="Deadline for Applicants and Referees: 28th February 2027",
     says={"name": "CAS-ANSO Scholarship", "amount": "Monthly stipend: 6,000 or 7,000 CNY/month", "eligibility": "Applicants must be non-Chinese citizens holding a valid passport"},
     note="A master's pays 3,000 a month and you have to be born in 1997 or later; for a PhD, 1992 or later. Choose this university or the University of Science and Technology of China, never both. "
          "In the PhD form you can also ask for the TWAS and UNESCO places for developing countries")
ALLOWANCE = "Master's students: CNY 3,000 per month; Doctoral students: CNY 3,500 per month"
china("beihang", "Beihang University", "https://is.buaa.edu.cn/en/info/1416/3091.htm", "The third batch: January 22, 2027", "The scholarship covers: 1. Tuition fees 2. Free university dormitory or accommodation subsidy 3. Stipend 4. Comprehensive medical insurance",
      name="TYPE B", opens="2026-11-01", fields=["engineering", "ict", "natural_sciences", "business_law"])
china("minzu", "Minzu University of China", "https://cie.muc.edu.cn/info/1111/13839.htm", "Application Time From now on to January 31, 2027", ALLOWANCE, name="Eligibility", fields=["social_sciences", "arts_humanities", "business_law", "natural_sciences", "ict"],
      eligibility="be a citizen of a country other than the People’s Republic of China, and be in good health")
china("shanghai-ocean", "Shanghai Ocean University", "https://ieo.shou.edu.cn/2026/1019/c18223a356309/page.htm", "Applicable Deadline: February 1st, 2027", "Tuition, double room accommodation, living stipend, and comprehensive medical insurance",
      name="Scholarship Coverage", fields=["agriculture", "natural_sciences", "engineering"], eligibility="Non-Chinese citizen in good health, holding personal passport", note="Here the limits are 30 for a master's and 35 for a doctorate. It's strong in fisheries, marine science and food science")
china("dalian", "Dalian University of Technology", "https://sie.dlut.edu.cn/English/Scholarship1/CSC_Scholarship/Chinese_University_Program.htm", "From November 1, 2026 to February 15, 2027", "Master Degree Students: 3,000 CNY/month",
      name="Chinese Government Scholarship-High Level Postgraduate Program", opens="2026-11-01", fields=["engineering", "ict", "natural_sciences", "business_law"], eligibility="Applicants must be non-Chinese citizens in good health")
china("xiamen", "Xiamen University", "https://admissions.xmu.edu.cn/info/1038/1863.htm", "Application Period Dec. 1, 2026 to Feb. 20, 2027", ALLOWANCE, name="University Programs of Chinese Government Scholarship", opens="2026-12-01")
china("swufe", "Southwestern University of Finance and Economics", "https://international.swufe.edu.cn/info/1131/1635.htm", "November 1, 2026 ~ February 20, 2027 (Beijing Time)", "Tuition, accommodation, living allowance and comprehensive medical insurance",
      name="Scholarship Coverage", opens="2026-11-01", fields=["business_law", "social_sciences"], eligibility="Be non-Chinese citizens with valid passport")
china("sufe", "Shanghai University of Finance and Economics", "https://intlstu.sufe.edu.cn/2d/f8/c12474a208376/page.htm", "December 1, 2026 – February 28, 2027",
      "Full tuition waiver and on-campus accommodation, a monthly living allowance (CNY 3,000 for master's students, CNY 3,500 for doctoral students) and comprehensive medical insurance",
      name="Chinese Government Scholarship - University Program (Type B)", opens="2026-12-01", fields=["business_law", "social_sciences"], eligibility="Non-Chinese citizens in good physical and mental health")
china("geosciences-wuhan", "China University of Geosciences, Wuhan", "https://eniec.cug.edu.cn/Scholarships/Chinese_Government_Scholarships/High_Level_Postgraduate_Program.htm", "October 16th, 2026 – February 28th, 2027",
      "1. Tuition: Fully Waived. 2. Accommodation: Fully Waived (on-campus).", name="High-Level Postgraduate Program", opens="2026-10-16", fields=["natural_sciences", "engineering", "ict", "business_law"],
      note="There's no application fee, and all its doctorates and ten or so of its master's are in English")
china("ustb", "University of Science and Technology Beijing", "https://iscen.ustb.edu.cn/Scholarships/5ed63217f45546b486b0d5a422e8dae9.htm", "November 1, 2026 – March 10, 2027",
      "Tuition fees, accommodation fees, living allowance (CNY 3,000/month for master’s students; CNY 3,500/month for doctoral students), and medical insurance", name="Independent Enrollment Program (Type B)", opens="2026-11-01",
      fields=["engineering", "ict", "natural_sciences", "business_law"], eligibility="Applicants must be non-Chinese citizens and in good health")

# ---------- Leiden, Ghent and London: smaller awards for a named course or group of countries ----------
call("leiden-childrens-rights-2", "Children's Rights Scholarship 2", "Leiden University", "https://www.universiteitleiden.nl/en/scholarships/law/childrens-rights-scholarship-2", host=["NL"],
     levels=["master"], who=["ET", "KE", "MW", "UG"], fields=["business_law"], full=True, amount=(50543, 50543, "EUR", "total"), covers=["tuition", "travel", "living"], closes="Deadline 1 February 2027",
     only="the master of laws in international children's rights", course="law, laws, legal studies, human rights",
     says={"name": "Children’s Rights Scholarship 2", "amount": "The scholarship covers the full costs of participation (tuition, travel, living expenses and accommodation costs)",
           "eligibility": "be a national of Ethiopia, Kenya, Uganda or Malawi"}, note="Needs a law degree, two motivation letters, a two-minute video, and a €100 application fee that can't be waived")
call("ghent-global-south-phd", "Doctoral Scholarships for Candidates from the Global South", "Ghent University (Special Research Fund)", "https://www.ugent.be/en/research/funding/bof/dos", host=["BE"], levels=["phd"],
     also=["https://www.ugent.be/nl/onderzoek/financiering/bof/dos/countrylist.pdf"], who=("between", "Country list of the Global South", "$"), without=["KR"], at="Ghent University", closes="Application deadline: 9 February 2027",
     covers=["stipend", "travel"],
     says={"name": "Doctoral Scholarships for Candidates from the Global South", "amount": "grants annually 15 PhD “sandwich” scholarships to promising PhD students from Global South countries",
           "eligibility": "Candidates need to come from - and have the nationality of – one of the selected Global South countries"},
     note="Half the PhD is in Ghent and half at a university at home, which pays for its own half. You need a supervisor at both")
call("soas-camhra", "CAMHRA Master's Scholarships", "SOAS University of London", "https://www.soas.ac.uk/study/student-life/finance/scholarships/camhra-masters-scholarships", host=["GB"], levels=["master"],
     fields=["social_sciences", "health"], category="fee_waiver", off=100, covers=["tuition"], closes="on 26 March 2027", only="two master's in anthropology, on mental health", course="anthropology, mental health, psychology, sociology",
     says={"name": "CAMHRA Masters Scholarships", "amount": "Each full-time scholarship covers 2027/28 tuition fees in full", "eligibility": "We welcome applications from all over the world and from all corners of society"},
     note="Three of the places are for overseas students. It pays your tuition in full, not your living costs, and needs its own form as well as the course application")
for _code, _who in (("IN", "India"), ("PK", "Pakistan"), ("NG", "Nigeria")):
    call(f"newcastle-future-leaders-{_code.lower()}", f"Newcastle University {_who} Future Leaders Scholarship", "Newcastle University", "https://www.ncl.ac.uk/study/global-scholarships/", host=["GB"], levels=["master"],
         who=[_code], category="tuition_discount", amount=(10000, 10000, "GBP", "total"), covers=["tuition"], closes="pay their tuition fee deposit in full by 31 July 2027", how="automatic",
         says={"name": f"Newcastle University {_who} Future Leaders", "amount": "Award amount: £10,000 tuition fee awards",
               "eligibility": f"Eligible candidates will automatically be awarded a Newcastle University {_who} Future Leaders Scholarship as part of their programme application"},
         note="There's no form: apply for the master's, then accept your offer and pay the deposit in time")
call("soas-masters-international", "SOAS Master's Scholarships: International", "SOAS University of London", "https://www.soas.ac.uk/study/student-life/finance/scholarships/soas-masters-scholarships-international",
     host=["GB"], levels=["master"], fields=["social_sciences", "arts_humanities", "business_law"], amount=(8000, 8000, "GBP", "one_off"), covers=["tuition"], closes="Second round - 11 June 2027",
     says={"name": "SOAS Master’s Scholarships: International", "amount": "SOAS is offering over 150 scholarships valued at £8,000", "eligibility": "You must hold a minimum UK upper second-class (2:1) or international equivalent"},
     note="Get an offer first, then apply in the admissions portal. The first round closes in April: be ready by the 9th")
call("newcastle-vc-excellence", "Vice-Chancellor's Excellence Scholarships", "Newcastle University", "https://www.ncl.ac.uk/study/global-scholarships/", host=["GB"], levels=["master"],
     category="tuition_discount", covers=["tuition"], closes="Application closing date: 8th June 2027",
     says={"name": "Vice-Chancellor’s Excellence Scholarships", "amount": "Up to 50% off tuition fees", "eligibility": "Successful international and EU applicants can receive up to £10,000 or 50% tuition fee reduction"},
     note="Up to half your tuition. Apply for the course first, then ask for it in the same portal")

call("gates-cambridge-2027", "Gates Cambridge Scholarship", "Gates Cambridge Trust", "https://www.gatescambridge.org/apply/timeline/", host=["GB"], levels=["master", "phd"], kind="foundation", at="University of Cambridge",
     full=True, covers=["tuition", "stipend", "travel", "visa"], amount=(23152, 23152, "GBP", "per_year"), opens="2026-09-11",
     closes="usually either Tuesday 8th December 2026 or Wednesday 6th January 2027", also=["https://www.gatescambridge.org/programme/the-scholarship/", "https://www.gatescambridge.org/apply/eligibility/"],
     says={"name": "Gates Cambridge Scholarship", "amount": "A Gates Cambridge Scholarship covers the full cost of studying at Cambridge",
           "eligibility": "a citizen of any country outside the United Kingdom applying to pursue one of the following courses at the University of Cambridge"},
     note="You ask for it inside the course application. Courses with a funding deadline of 8 December are over: pick one whose page says 6 January, and have your references in by then",
     same=["flagship/gates-cambridge"])

# ---------- Erasmus Mundus joint masters: the date to apply WITH a scholarship ----------
# their own collector reads most of these. here are the ones whose page leaves out the year, writes the date in an unusual
# way, or puts several calls side by side
def erasmus(ref, url, closes, opens=None, year=None):
    call(f"erasmus-{ref}", ref, "European Union (Erasmus+)", url, host=[], levels=["master"], closes=closes, says={}, opens=opens, year=year, same=[f"erasmusmundus/{ref}"])


erasmus("amase", "https://www.eusmat.net/international-studies/master/amase/application/deadlines/", "LTU 15 January 2027 UPC, UdS, UL, MUL or UNIPD 15 February 2027")
erasmus("biopham", "https://www.master-biopham.eu/apply/apply", "Deadline for electronic submission: 1 February 2027")
erasmus("children-s-literature-media-and-cultural-entrepreneurship", "https://www.clmce-erasmusmundus.eu/", "Erasmus Mundus Scholarship deadline: 22nd January 2027")
erasmus("coordinated-humanitarian-response-health-and-displacement", "https://humanresponse.eu/applications1/", "Scholarship round of Applications end 7 January 2027")
erasmus("eesic", "https://eesic.eu/faq", "before the application deadline (18th January 2027)")
erasmus("egei", "https://www.master-egei.eu/how-to-apply/", "ONLY APPLICATIONS SUBMITTED BY FEBRUARY 28TH 2027 WILL BE CONSIDERED FOR THE SCHOLARSHIP")
erasmus("electric-vehicle-propulsion-control-plus", "https://master-epico.ec-nantes.fr/english-version/admission/deadlines", "applying for Erasmus+ EMJM and Consortium scholarships: 31 January 2027")
erasmus("erasmus-mundus-joint-master-s-programme-in-surface-electro-radiation-and-photo-chemistry", "https://master-serp.com/", "will be open from November 2nd, 2026, to February 12th, 2027")
erasmus("erasmus-mundus-master-of-science-in-imaging-and-light-in-extended-reality", "https://imlex.org/how-to-apply/", "Next application round is open from 2 December 2026 to 13 January 2027")
erasmus("european-master-in-sustainable-systems-engineering", "https://www.emsse.eu", "will run from November 15 2026 to February 15 2027")
erasmus("european-master-of-science-in-skin-health-and-care", "http://www.emotion-master.eu/", "Applications for E+ scholarships and Non fee-paying self-funded places are open until January 31st", year=2027)
erasmus("european-master-on-control-of-renewable-energy-systems", "https://master-eu-core.ec-nantes.fr/admission/students/deadlines", "applying for Erasmus+ EMJM and Consortium scholarships: 31 January 2027")
erasmus("europhotonics", "http://www.europhotonics.org/wordpress/", "The recruitment campaign for Intake 2027-2029 is opening soon - Nov 1st to Feb 4th", year=2027)
erasmus("fipdes", "https://www.fipdes.eu/?FIPDes-application-Calendar-Deadlines", "First round: OPEN online application: before January 25 th , 2027")
erasmus("ilspsd", "https://master-international-law-erasmusmundus.eu/", "with an EMJM Scholarship is open until 4 January 2027")
erasmus("international-master-in-quaternary-and-prehistory", "https://quaternaryprehistory.eu/admissions", "Deadline MARCH 2ND 2027")
erasmus("international-master-of-science-in-fire-safety-engineering", "https://imfse.be/deadlines", "Applying after 31 January is only possible for students who are able to come on a self-sponsored basis", year=2027)
erasmus("international-master-s-in-advanced-research-in-criminology", "https://internationalmastercriminology.eu/admission/", "EMJM applications between 1 February 2027 and 15 March 2027", opens="2027-02-01")
erasmus("lascala", "https://www.master-lascala.eu/", "Scholarship application deadline: February 17th, 2027")
erasmus("lawgid", "https://lawgid.ius.bg.ac.rs/2026/11/30/call-for-applications-now-open-second-edition-of-the-lawgid-erasmus-mundus-joint-master-programme-academic-year-2027-2028/", "Application period is from 1st of December 2026 until 15th of February 2027")
erasmus("maia", "https://maiamaster.org/admission/", "Erasmus+ scholarships Application deadline: 19 February", year=2027)
erasmus("maisi", "https://www.maisi-project.eu/", "Erasmus Mundus Scholarships: February 1st", year=2027)
erasmus("minder", "https://www.up.pt/minder/web/apply.html", "End date: 15 January 2027")
erasmus("mitra", "https://www.master-mitra.eu/en/", "will take place from Friday, October 16, 2026, to Sunday, January 17, 2027")
erasmus("msc-ef", "http://www.europeanforestry.eu", "The next call for student applications will be open 2 December 2026 – 13 January 2027")
erasmus("msc-in-smart-cities-and-communities", "https://www.smaccs.eu/admissions/deadlines/", "1 st February 2026 / 1 st February 2027")
erasmus("multiphase-systems-for-sustainable-engineering", "https://www.multiphase-master.eu/", "January 31, 2027 End of the applications")
erasmus("nucphys", "https://www.emm-nucphys.eu/", "The application period for 2027-2029 will be open till 15 th of January 2027")
erasmus("quanteem-plus", "https://www.quanteem.eu/registration/", "will open on January 25th, 2027 and will close on April, 4th, 2027", opens="2027-01-25")
erasmus("social-psychology-of-transformation-understanding-and-mastering-social-change", "https://spot-psychology.eu/apply", "Application period 6 October 2026 – 31 January 2027")
erasmus("ssi2", "https://ssi-master.eu/", "Application deadlines 10 January Scholarship and non-EU/EEA applicants", year=2027)
erasmus("strains", "https://www.master-strains.eu/how-to-apply/application-procedure", "Call closes on: February 3 rd , 2027")
erasmus("sustainable-information-technologies-for-societies-joint-masters", "https://aissprogram.eu/", "Applications 2 Dec 2026–2 Feb 2027")


# well-known awards whose round for autumn 2027 is over: the page's own words say so. to_sql.py marks them closed until
# the day given, so nobody is told to hurry for one that shut in october
CLOSED = [
    (["stipendiumhungaricum/nigeria"], "https://education.gov.ng/stipendium-hungaricum-scholarship-2027-2028-academic-year/", "THE DEADLINE FOR SUBMISSION OF THE ABOVE LISTED DOCUMENTS IS 28th December 2026", "2027-10-01"),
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
    # Erasmus Mundus joint masters that are full, or take only students who pay for themselves, for autumn 2027
    (["erasmusmundus/emmir"], "https://www.emmir.org/applications", "The deadline for scholarship applications has now passed", "2027-10-01"),
    (["erasmusmundus/noha"], "https://www.nohanet.org/masters", "Deadlines: December 15th for Erasmus Mundus Grant Applications", "2027-10-01"),
    (["erasmusmundus/quantum-research-master-level-education-network"], "http://www.master-quarmen.eu/", "Please note that no Erasmus Mundus scholarships will be available for that cohort", "2027-10-01"),
    (["erasmusmundus/education-in-museums-and-heritage"], "https://www.gla.ac.uk/postgraduate/erasmusmundus/edumah/howtoapply/", "The 2027–2029 Edition is offered on a self-funded basis only", "2027-10-01"),
    (["erasmusmundus/emjm-in-global-forestry"], "https://globalforestry.eu/", "Our Global Forestry MSc program will reopen for applications after 2027", "2028-01-01"),
    (["erasmusmundus/master-of-applied-cybersecurity"], "http://cybermacs.eu/", "tuition fees are currently under discussion and have not yet been finalized", "2027-06-01"),
    (["erasmusmundus/functional-advanced-materials-engineering-with-artificial-intelligence-for-sustainability"], "https://www.fame-master.eu/admissions/apply-to-be-master-student/", "BRIDGING COHORT 2027-2029 – SELF-FUNDED EDITION", "2027-10-01"),
    (["erasmusmundus/master-program-in-advanced-materials-innovative-recycling-amir-em"], "https://www.amir-em-master.com/", "it is for EIT scholarship, not erasmus mundus", "2027-10-01"),
    (["erasmusmundus/erasmus-mundus-master-impact-entrepreneurship"], "https://www.emmie.uliege.be/cms/c_7950389/en/emmie", "Applications are currently closed. EMMIE is being redesigned", "2027-06-01"),
    (["erasmusmundus/erasmus-mundus-joint-master-in-sustainable-mineral-and-metal-processing-engineering"], "https://www.master-promise.eu/apply-online/",
     "The fifth intake (to start in September 2026) has been cancelled", "2027-10-01"),
    (["erasmusmundus/emcl-25"], "https://www.emcl.eu/", "Application for the intake 2027-2029 is closed", "2027-10-01"),
    (["erasmusmundus/research-and-innovation-in-higher-education"], "https://www.marihe.eu/how-to-apply/", "application period for intake 2027 is closed", "2027-10-01"),
    (["erasmusmundus/hydrogen-systems-and-enabling-technologies"], "https://www.hysetmaster.polito.it/", "application period closed on 15th November", "2027-10-01"),
    (["erasmusmundus/tfmasa"], "https://tfmasa.com/key-dates-admission/", "Close: 1st December 2026", "2027-09-01"),
    (["erasmusmundus/theatre-spaces"], "https://www.theatre-spaces.eu/", "Applications for the 2027 intake are now closed", "2027-11-01"),
    (["erasmusmundus/international-master-on-wine-tourism-transitions-and-innovations"], "http://www.wintour-master.eu/en/apply/", "10 November to 17 December 2026 (23:59h CET) 1 st call for applications", "2027-10-01"),
    (["erasmusmundus/erasmus-mundus-masters-program-in-public-policy"], "https://www.mundusmapp.org/admissions-calendar/",
     "December 1, 2026, 23:59 Central European Time (CET) Application deadline for applicants who wish to be considered for financial aid", "2027-10-01"),
    (["erasmusmundus/coastal-hazards-risks-climate-change-impacts-and-adaptation"], "https://www.coasthazar.eu", "Full Erasmus Mundus scholarships are not available for the 2027–2029 edition", "2027-10-01"),
    (["erasmusmundus/erasmus-mundus-joint-master-in-archaeological-materials-science"], "http://www.erasmusmundus-archmat.eu/", "The call will be open for self-paying students", "2027-10-01"),
    (["erasmusmundus/international-masters-in-environmental-technology-and-engineering-consolidation-phase"], "https://www.imete.eu/", "Please note that no scholarships are available", "2027-10-01"),
    (["erasmusmundus/islands-and-sustainability"], "https://islandsmaster.eu/", "no Erasmus Mundus scholarships will be available for the 2027/28 academic year", "2027-10-01"),
    (["erasmusmundus/jemaro"], "https://jemaro.ec-nantes.fr/english-version/admission/deadlines", "Applications for the 2027 intake (self-funded) are open", "2027-10-01"),
    (["erasmusmundus/medfor"], "https://www.medfor.eu/content/how-apply", "applications for the MEDfOR programme are now closed", "2027-10-01"),
    (["erasmusmundus/public-sector-innovation-and-egovernance"], "https://pioneer-master.eu/faqs/", "the PIONEER programme no longer awards Erasmus Mundus scholarships", "2028-10-01"),
    (["erasmusmundus/sustainability-in-agriculture-food-production-and-food-technology-in-the-danube-region-danube-agrifood-master"], "http://www.agrifoodmaster.eu/",
     "for this new intake no Erasmus Mundus Scholarships are available", "2027-10-01"),
    (["erasmusmundus/tropimundo"], "https://www.tropimundo.eu/", "from self-funded applicants only from all countries will be open until the deadline of 30 April 2027", "2027-10-01"),
]


def words_of(f, url):
    if url.endswith("#app"):  # a page drawn by its own script (Brunei's foreign ministry): the words are in the script it loads
        at = url[:-4]
        script = re.search(r'<script[^>]+type="module"[^>]+src="([^"]+)"', f.get(at))
        parts = f.get(urljoin(at, script.group(1))).split("`") if script else []
        return clean(" ".join(parts[1::2] + parts[::2])) or ""  # its strings sit between backticks; one inside another shifts the pairs
    if ".pdf" in url.lower() or "/download/" in url:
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


MONTH = r"(?:January|February|March|April|May|June|July|August|September|October|November|December)"


def dates_in(words, year=None):
    """every full date in a sentence, however the page writes it: "31 st March 2027", "Jan. 15, 2027", "FEBRUARY 28TH 2027",
    "15th of January 2027", "April, 4th, 2027", "2 Feb 2027". year: the one meant when the sentence gives only a day and a month.
    a date all in numbers is read day first, as everywhere but north america (convert() refuses one from there)."""
    w = re.sub(r"\u00ad", "", words)
    w = re.sub(r"\b(\d{1,2})/(\d{1,2})/(20\d\d)\b", lambda m: f"{int(m.group(1))} {list(SHORT.values())[int(m.group(2)) - 1]} {m.group(3)}" if 1 <= int(m.group(2)) <= 12 else m.group(0), w)
    w = re.sub(r"(\d)\s*(?:st|nd|rd|th)\b\s*(?=,)|(\d)\s*(?:st|nd|rd|th)\b", lambda m: m.group(1) or m.group(2), w, flags=re.I)
    w = re.sub(r"\b(Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\b\.?", lambda m: SHORT[m.group(1)[:3].title()], w, flags=re.I)
    w = re.sub(rf"(\d) of ({MONTH})", r"\1 \2", w, flags=re.I)
    w = re.sub(r"(\d) +,", r"\1,", w)  # "March 15 , 2027"
    w = re.sub(rf"\b({MONTH}), (?=\d)", r"\1 ", w, flags=re.I)
    if year:
        day_first = re.search(rf"\d {MONTH}\b", w, re.I)
        w = re.sub(rf"\b(\d{{1,2}} {MONTH})\b(?!,? \d{{4}})", rf"\1 {year}", w, flags=re.I) if day_first else re.sub(rf"\b({MONTH} \d{{1,2}})\b(?!,? \d{{4}})", rf"\1, {year}", w, flags=re.I)
    found = [d for d in (parse_date(m.group(0).replace(",", "")) for m in re.finditer(DATE, w, re.I)) if d]
    return found[-1:] if year and found and found[0] > found[-1] else found  # "Nov 1st to Feb 4th": the year is the closing day's


# "before 1 April" means the last day is 31 March, unless a time of day follows ("before 15 January, 23:59")
BEFORE = re.compile(r"\bbefore (?:the )?(?:\d{1,2}(?:st|nd|rd|th)? [a-z]+|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* \d{1,2}(?: ?(?:st|nd|rd|th))?)\b(?:[ ,]+20\d\d)?(?![ ,]*(?:at )?\d{1,2}(?:[:.]\d\d| ?[ap]m))", re.I)


def eve(sentence, day):
    said = [d for m in BEFORE.finditer(sentence) for d in dates_in(m.group(0), day[:4])]
    return (date.fromisoformat(day) - timedelta(days=1)).isoformat() if day in said else day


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
        named = [n for n in named if n not in c["without"]]
    # in a table with the day it opens beside the day it closes, year says which of them is meant: ("January 15", 2027)
    day, year = c["year"] if isinstance(c["year"], tuple) else (c["closes"], c["year"])
    closing = None
    if {"US", "CA"} & set(c["host"]) and re.search(r"\d/\d{1,2}/20\d\d", " ".join(x for x in (c["closes"], c["place"]) if x)):
        return None, ["a date in numbers on a north american page: it could be the month first"]
    if c["closes"]:
        found = dates_in(day, year) if day in c["closes"] else []
        if not found:
            return None, ["no closing date in the quoted sentence"]
        closing = eve(c["closes"], max(found))
        if closing < TODAY.isoformat():
            return None, [f"closed on {closing}"]
    by = None
    if c["place"]:
        found = dates_in(c["place"], year)
        if not found:
            return None, ["no date to apply for the place by in the quoted sentence"]
        by = eve(c["place"], max(found))
        if closing and by > closing:
            return None, [f"the place closes on {by}, after the scholarship does ({closing})"]
    lo, hi, cur, per = c["amount"] or (None, None, None, None)
    said = " ".join(c["says"].values())
    if c["pays"] and (gone := [n for n in re.findall(r"\d[\d.,]*\d", c["pays"]) if re.sub(r"[.,]", "", n) not in re.sub(r"[.,]", "", said)]):
        return None, [f"what it leaves to pay isn't in its quotes: {gone}"]
    evidence = {k: v for k, v in {**c["says"], "deadline": c["closes"], "place": c["place"]}.items() if v}
    r = record(
        SOURCE, c["ref"], name=c["name"], url=c["url"], apply_url=c["apply_url"], source_url=c["url"], sponsor=c["sponsor"], provider_type=c["kind"], institution=c["at"],
        provider_country=(c["host"] or [None])[0], host_countries=c["host"], levels=c["levels"], fields=c["fields"], nationalities=named or [],
        nationalities_excluded=c["without"], domestic_only=False, intl_eligible=True, category=c["category"], full_funding=c["full"],
        amount_min=lo, amount_max=hi, currency=cur, amount_period=per, amount_note=c["says"].get("amount"), covers=c["covers"],
        opens_on=c["opens"], deadline=closing, deadlines=[{"date": closing, "label": c["closes"]}] if closing else [], rolling=not closing and not c["varies"],
        requirements={k: v for k, v in {"only_for": c["only"], "age_max": c["age"], "personal": c["personal"], "course": c["course"], "place_by": by}.items() if v},
        application_mode=c["how"], description=c["note"], eligibility=c["says"].get("eligibility"), language="en",
        details={"open_call": True, **({"good_to_know": c["note"]} if c["note"] else {}), **({"taught_in": c["taught"]} if c["taught"] else {}), **({"percent_off": c["off"]} if c["off"] else {}), **({"pays": c["pays"]} if c["pays"] else {})}, evidence=evidence, review_state="reviewed")
    return r, check(r, text)


# what an award's own page adds to a record from a list that only names it. to_sql.py puts these on where the list left them empty
FILLS = ("category", "full_funding", "amount_min", "amount_max", "currency", "amount_period", "amount_usd", "amount_note", "covers", "eligibility", "nationalities_excluded",
         "application_mode", "description", "requirements", "details")


def filling(c, r):
    if not (c["says"].get("amount") or c["says"].get("eligibility") or c["note"] or c["place"]):
        return {}
    out = {k: r[k] for k in FILLS if r.get(k) not in (None, "", [], {})}
    out["evidence"] = {k: v for k, v in r["evidence"].items() if k in ("amount", "eligibility", "place")}
    return {"fill": out}


def main():
    f = Fetcher(delay=1.2)
    records, rejected, dates = [], [], {}
    # a page that doesn't answer today keeps what it said last time, while that's still ahead: only a page that answers can
    # take an award away. (a page whose words have changed is rejected as before)
    today, path = TODAY.isoformat(), os.path.join(DATA, "dates.json")
    last = {r["source_ref"]: r for r in read(SOURCE)} if all(map(os.path.exists, source_files(SOURCE))) else {}
    before = json.load(open(path, encoding="utf-8")) if os.path.exists(path) else {}
    for c in CALLS:
        try:
            text = " ".join(words_of(f, u) for u in [c["url"], *c["also"]])
        except (Blocked, HTTPError) as e:
            dated = {w: before[w] for w in c["same"] if before.get(w, {}).get("page") == c["url"] and last_day(before[w]) >= today}
            old = last.get(c["ref"])
            if dated:
                dates.update(dated)
            elif old and (old.get("deadline") or today) >= today:
                records.append(old)
            else:
                rejected.append({"source_ref": c["ref"], "name": c["name"], "problems": [f"page: {e}"]})
                continue
            print("kept from last time:", c["ref"], e)
            continue
        r, bad = convert(c, text)
        if bad:
            rejected.append({"source_ref": c["ref"], "name": c["name"], "problems": bad})
        elif c["same"]:  # another source holds the award: only the dates are news
            for where in c["same"]:
                dates[where] = {"opens_on": r["opens_on"], "deadline": r["deadline"], "words": c["closes"], "page": c["url"], "checked": TODAY.isoformat(), **filling(c, r)}
        else:
            records.append(r)
    try:
        shut = today <= CSS[2] and on_page(CSS[1], words_of(f, CSS[0]))
    except (Blocked, HTTPError):
        shut = today <= CSS[2]  # its page doesn't answer: nothing says the form is back
    aid = {c["ref"]: c["aid"] for c in CALLS if c["aid"]}
    for r in records:
        if r["source_ref"] in aid:
            said = f"{CSS[3]}. {aid[r['source_ref']]}"
            r["details"] = {k: v for k, v in r["details"].items() if k != "heads_up"} | ({"heads_up": {"text": said + ".", "until": CSS[2]}} if shut else {})
            r["description"] = ". ".join(x for x in ((r.get("description") or "").replace(f". {said}", "").replace(said, ""), said if shut else "") if x) or None
    for refs, url, words, until in CLOSED:
        try:
            said = on_page(words, words_of(f, url))
        except (Blocked, HTTPError) as e:
            said = all(before.get(w, {}).get("words") == words for w in refs)
            print("closed calls:", e, "(kept from last time)" if said else "")
        if said and until > today:
            for where in refs:
                dates[where] = {"closed": True, "until": until, "words": words, "page": url, "checked": TODAY.isoformat()}
        else:
            print("closed calls: not marked,", refs[0])
    with open(path, "w", encoding="utf-8") as out:
        json.dump(dates, out, ensure_ascii=False, indent=1, sort_keys=True)
        out.write("\n")
    return write(SOURCE, META, records, rejected), rejected


if __name__ == "__main__":
    main()
