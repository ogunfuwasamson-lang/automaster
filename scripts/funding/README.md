# The funding catalog: runbook

Scholarships, grants, bursaries, fellowships, assistantships, funded PhDs, tuition discounts, fee and deposit waivers,
loans and apprenticeships, collected from official sources into `funding_opportunities` (migration 0042) so the agents
can match every student to enough funding to cover their studies. Founder's brief (4 Dec 2026): at least 200,000
opportunities, every fact verified, all countries possible, domestic-only awards kept and labelled, loans included;
Claude builds and runs the collection in sessions; the app's agent rechecks every record each quarter.

## How a record is made and verified

- **Official sources only**: government databases, national agencies, universities' own award pages, lenders' own
  pages. Never aggregator sites that copy them.
- **Polite**: every collector obeys robots.txt (wildcards included; `common.Robots`), waits between requests to a host
  (`Fetcher`, 1.2–1.5 s), identifies itself plainly (`scholarship-research-crawler/0.1`), and never pretends to be a
  browser. A site that blocks us (403, 412) is left alone.
- **Exact words**: each record keeps `evidence`, the page's own words for its name, amount, deadline and eligibility.
  `common.check(record, page_text)` rejects a record whose quote isn't on the page it was read from; rejects go to
  `data/funding/rejected/<source>.json`. The checks also cover URLs, dates (full dates only, never a guessed year),
  amounts, currencies and emails.
- **Labelled, not dropped**: `domestic_only` (only the provider country's own students or residents), `intl_eligible`
  (true, false, or null when the page doesn't say, or says both), `review_state` (`auto_verified`, `needs_review` when
  the source looks stale, `reviewed` once Claude has checked it by hand). A sentence that shuts international students
  out ("international students are not eligible", "not open to students on a study permit") makes an award domestic,
  even though it names them; "not eligible for federal aid" is about other money and doesn't count (`common.intl_in`).
- **For one organisation's people**: an award only for a company's employees and their families, a union's or credit
  union's members, or one team's players is kept and labelled `details.restricted_to` with the page's own line. The
  matcher never offers it (`lib/funding-catalog`), since Ivyward can't know who a student's parents work for.
- **Reviews**: Claude's own checks go in `data/funding/reviews/<source>.jsonl`, one JSON line each:
  `{"source_ref", "reviewer": "claude:YYYY-MM-DD", "outcome": "ok|fixed|rejected|needs_review", "fields": {...corrected values},
  "notes", "created_at"}`. The loader applies a fix over the collected field every time it loads.

## Sites that refuse automated requests (founder, 5 Dec 2026: "find other ways to get the information")

A block is never worked around: no disguised user agent, no bot-protection bypass, no switched-off certificate checks.
The same information is taken from other official channels instead, and each record says where it came from:

| Refused | Other official way | Status |
|---|---|---|
| study-uk.britishcouncil.org (GREAT Scholarships) | each university's own GREAT page (`great`, in `src_official_pages.py`) | 6 universities; add more pages as search finds them |
| campuschina.org, csc.edu.cn (Chinese Government Scholarship) | each Chinese embassy's own notice (`cgs`, same file) | US, Indonesia so far; add embassies (African ones first) |
| dfat.gov.au (Australia Awards) | the program's Africa site, australiaawardsafrica.org (`australiaawardsafrica`) | masters and short courses |
| ox.ac.uk (Clarendon), also refused to the web reader | Oxford's own pages as a search engine indexes them, checked by hand and recorded as a review | Clarendon reviewed 5 Dec 2026 |
| unimelb.edu.au, monash.edu, otago.ac.nz | Study Australia covers Melbourne's and Monash's awards for international students; Universities NZ's national scholarships (`universitiesnz`) | partly covered |
| study.anu.edu.au | its robots.txt disallows query addresses, which its sitemaps and finder pages use: ANU's awards come from Study Australia | covered for international students |
| stipendienlotse.de | its certificate has expired: not read until it's fixed (certificate checks are never switched off) | waiting |
| BA Jobsuche (German apprenticeships) | the IHK apprenticeship market (`ihk`); the Handwerkskammern' Lehrstellen-Radar next (its search needs a postcode) | collecting |
| grants.at | its search service needs a session token: ask OeAD for the data, or read it only through the public pages | waiting |
| euraxess.ec.europa.eu (EURAXESS jobs and funding) | its firewall answers 403 "Disallowed by robots.txt" to every listing page after the first, although robots.txt allows `/jobs/search?page=` and `/funding/search?page=` (8 Dec 2026) | not collected; ask EURAXESS for its partners' data feed |
| awardexplorer.utoronto.ca (Toronto's Award Explorer) | its report service answers 403 to the search form | not collected |
| students.ubc.ca (UBC's award search) | refuses even robots.txt (403); UBC's calendar no longer lists individual awards | not collected |
| oas.org (OAS scholarships and its partnerships programme) | refuses even robots.txt (403, 9 Dec 2026) | not collected; the partner universities' own pages are the other way |
| cambridgetrust.org (Cambridge Trust scholarships) | answers 403 to this crawler (9 Dec 2026) | not collected |
| www.ualberta.ca (University of Alberta) | refuses even robots.txt (403, 9 Dec 2026) | not collected |
| le.ac.uk (University of Leicester) | refuses even robots.txt (403, 9 Dec 2026) | not collected |
| www.ucl.ac.uk/scholarships (UCL's scholarships finder) | answers 403 to this crawler, although robots.txt lists its sitemap (9 Dec 2026) | not collected |
| app.smarterselect.com (SmarterSelect programmes) | robots.txt disallows everything for all crawlers (9 Dec 2026) | not collected; its client organisations' own pages are the other way |

Unreachable from this session's network: deutschlandstipendium.de and bmftr.bund.de (connections dropped), so the Deutschlandstipendium (about 300 universities, €300 a month, open to international students) waits for another route. studyinkorea.go.kr (the Global Korea Scholarship) also dropped every connection (9 Dec 2026): try again from another network.

## Files

| Path | What |
|---|---|
| `common.py` | fetcher, robots, text, countries, money (with income limits kept out of amounts: `without_thresholds`; French-style "2 000 $" read by `french_amounts`), dates, levels and fields, award types, requirements, who an award is limited to from its own words (`group_limit`, `nationalities_in`), the record and its checks, the writer |
| `countries.json` | ISO 3166 countries with names, variants and demonyms |
| `src_<source>.py` | one collector per source (below) |
| `review.py` | Claude's hand checks: `sample` prints records to check, `add` records a review |
| `academicworks_find.py` | finds universities' AcademicWorks portals from the official registries (each institution's own label of its web address: `web.uri.edu` gives `uri`; community colleges, which IPEDS records as "at least 2, but less than 4 academic years", are included); writes `academicworks_portals.json`. Portals whose address differs from the institution's (foundations, alumni associations, system campuses) are added from a web search with `registry: web_search` |
| `to_sql.py` | builds idempotent SQL from the data files (upsert on source and source_ref, so ids survive reloads) |
| `../../data/funding/<source>.jsonl.gz` | the collected records, one JSON line each, sorted and reproducible |
| `../../data/funding/sources.json` | the manifest: per source, when it was collected, counts by status, checksum |
| `../../.github/workflows/load-funding.yml` | loads the files into Supabase (Actions > Load funding catalog), after migration 0042 |
| `../../src/agents/funding.ts`, `../../src/lib/funding-check.ts` | the quarterly recheck (below) |

Run a collector with its cache outside the repo, e.g. `FUNDING_CACHE=/tmp/funding-cache python3 -I scripts/funding/src_daad.py`.
Each collector rewrites its data file and its manifest line; re-running is safe.

## Sources

| Key | Source | Records | Notes |
|---|---|---|---|
| `studyaustralia` | Study Australia scholarship search (Australian Government) | 1,169 | every listing for international students, from the structured data each page carries |
| `daad` | DAAD scholarship databases (Germany) | 254 | 146 programmes for coming to Germany (English), 108 for going abroad from Germany (German, domestic-only); per-country deadlines from the database's deadlines file |
| `campusfrance` | CampusBourses (Campus France) | 379 | the catalogue's own data service; "Apply before" is its deadline; programmes whose last call closed over a year ago are `needs_review` |
| `academicworks` | universities' AcademicWorks portals (US, Canada), including each portal's list of outside scholarships (`--external`, kept once with every portal that lists it) | growing | incremental: an award read in full is reused while its listing line is unchanged; portals found by `academicworks_find.py` |
| `uq` | The University of Queensland's own scholarship pages | 402 | domestic and international; Study Australia leaves UQ to this source |
| `erasmusmundus` | EACEA's Erasmus Mundus catalogue, plus each programme's own site | 195 | deadlines and contacts where the programme's home page states them |
| `chevening` | chevening.org: country pages, partner awards, fellowships | 299 | one record per country (each runs its own competition), each with its page's status |
| `fulbright` | foreign.fulbrightonline.org country pages | 230 | each country's Foreign Student Program office and website, plus its FLTA program |
| `swissexcellence` | SERI's A-Z country list (PDF) and scholarship page | 396 | one record per country and type (research fellowship, PhD, arts), with deadline, embassy contact, CHF 2,450 a month, age limit 35 |
| `csc` | the Commonwealth Scholarship Commission's scheme pages | 5 | Master's, PhD (least developed countries), Shared, Fellowships, Startup: eligible countries named on each page, stipend £1,712 a month (£2,000 in London) |
| `australiaawardsafrica` | australiaawardsafrica.org (DFAT's own site refuses automated requests) | 2 | masters scholarships (next round opens 1 Feb 2027) and short courses, for African candidates |
| `great` | UK universities' own GREAT Scholarships pages | 6 | £10,000 awards; each university's countries and deadline |
| `cgs` | Chinese embassies' own notices of the Chinese Government Scholarship | 2 | the embassy's deadline and route for its country |
| `universitiesnz` | Universities New Zealand's national scholarships | 22 | mostly for New Zealand citizens and residents (labelled domestic); robots.txt's 10-second delay kept |
| `jasso` | JASSO's pamphlet "Scholarship for International Students in Japan" (PDF tables) | 122 | local governments' and private foundations' scholarships: amount, levels, designated countries, schools and fields, contacts |
| `prodigy` | Prodigy Finance's school pages | ~715 | loans for international students, one per school division: starting rate, representative example, supported courses |
| `ihk` | the IHK apprenticeship market (German chambers) | ~217,000 | Ausbildung offers (and dual study) from its public list pages; the click-counter links are never fetched |
| `stipendiumhungaricum` | Stipendium Hungaricum's partner pages | 103 | one per sending partner: its national authority, official website and study options; named officials' personal addresses left out |
| `labonnealternance` | La bonne alternance (French government) offers sitemap | ~1,840 | apprenticeships (alternance) in France, from each offer page's structured data |
| `ukuniversities` | UK universities' own scholarship lists (one parser each) | 55 | Leeds (38: fee status, value, status) and Sheffield (15: each international award's own page, its value, whether it's automatic, the countries it's for and the date to accept an offer by; 7 are only for students from one school network or pathway provider, labelled `details.restricted_to`) and Bristol (2: Think Big undergraduate and postgraduate, as its scholarships page values them; its other awards are in a search that needs JavaScript) |
| `educanada` | EduCanada's data file (Government of Canada) | 34 | 20 open to non-Canadians; Canadians-only ones labelled domestic |
| `studyinsweden` | Study in Sweden's scholarships data (Swedish Institute) | 60 | university, Swedish Institute and other scholarships, with eligible countries |
| `scholarshipamerica` | Scholarship America's programme pages (scholarshipamerica.org/scholarship/...) | 430 | the scholarships it runs for companies, foundations and community funds: status, deadline, amount, kinds of school, states, eligibility, the programme's support mailbox; 100 are for one organisation's people (`details.restricted_to`). Most are between yearly cycles (359 closed, 71 open on 8 Dec 2026); the recheck reopens them |
| `mastercard` | the Mastercard Foundation Scholars Program's partner list (the data file its own "Where to apply" page loads) and each partner's page | 30 | one per partner university, since each runs its own admissions: open or closed, levels, country, the partner's website; for young Africans, what it covers quoted from the programme page. Four partner pages name only a city, so their country is left blank |
| `vliruos` | VLIR-UOS ICP Connect scholarships (Flemish development cooperation): each programme's page, the country list and the scholarships page | 20 | full scholarships (tuition, travel, insurance, living costs) for English-taught bachelor's and master's programmes in Flanders, for nationals and residents of 25 countries (16 in Africa); each programme's window or "not available for scholarship" this call; age limits quoted |
| `worldbank` | the Joint Japan/World Bank Graduate Scholarship Program's participating programmes, eligible countries and programme page | 43 | one per participating master's programme (the scholarship is only for students admitted to one), for nationals of 87 developing countries; tuition, stipend, airfare, insurance; both 2027 application windows in `deadlines`. The list names universities, not countries: each host country is the university's location (`details.host_country_from`) |
| `studyinnl` | Study in NL (Nuffic): the NL Scholarship page and the MENA Scholarship Programme's country pages | 44 | NL Scholarship (€5,000 in the first year, non-EEA students) once per participating institution, with its own scholarship page; MSP once per country (11), short courses for professionals |
| `ares` | ARES International Training Scholarships (Wallonia-Brussels Federation): the current call's page | 10 | a specialised bachelor's, eight specialised master's and a continuing education course in Belgium, for permanent residents working in 32 partner countries (21 in Africa); travel, allowance, insurance, and tuition and visa costs for degrees. Built from the call page, which states every fact; a programme's own page adds its institution when ARES answers (it often drops connections through this network) |
| `turkiye` | Türkiye Scholarships (Türkiye Bursları, YTB): the full-time and short-term programme pages | 6 | associate, bachelor's and graduate scholarships (stipend in lira, tuition, a year of Turkish, accommodation, insurance, flights; one window, 10 January to 20 February), and the success, research and KATİP programmes |
| `edinburgh` | The University of Edinburgh's funding pages for international students (registryservices.ed.ac.uk): the hubs by region, college, doctoral study, online learning and undergraduate study, and each award's page | 30 | value, what it covers, the next deadline or "the deadline has now passed", level from the award's own name, and the countries named in its eligibility (Glenmore: 66 listed; Beit: Malawi, Zambia, Zimbabwe; Nyerere: Tanzania). Surgery Online is for nationals of low- and lower-middle-income countries and tells applicants to check the World Bank's yearly listing, so its countries come from the World Bank's country API on the day of the run (`details.country_list_from`). The Desmond Tutu award (church members) and the Asylum Seeker Scholarship (asylum-seeker fee status) are labelled `details.restricted_to`. Chevening, Commonwealth and GREAT pages are left to their own sources |
| `manchester` | The University of Manchester: the Global Futures Scholarships on each country's page (linked from the scheme's page), the Equity and Merit Scholarships and the Humanitarian Scholarships | 15 | 13 Global Futures awards (£12,000 a year for undergraduates, £12,000 or £19,000 for master's, as a tuition discount), each kept once with every country page it's on (`details.country_pages`): its countries (by domicile), rounds and deadlines, excluded courses and the self-funded rule. Egypt's page lists Mauritius for the African master's award and five other pages don't, so both lists are kept in `details.countries_differ` and Mauritius is included. Equity and Merit: master's for Ethiopia, Malawi, Rwanda, Tanzania, Uganda and Zimbabwe (tuition, airfares, living costs, visa; closed for 2027). Humanitarian: two undergraduate places for people displaced by conflict (`details.restricted_to`), nationals of four visa-brake countries excluded. GREAT and Chevening awards on the same pages are left to their sources; the Women in STEM link was a dead page (9 Dec 2026) |
| `mcgill` | McGill University's Undergraduate Scholarships and Awards calendar: the yearly PDF linked from the calendar's page (read from the page each run, since its name changes with each revision) | 2,099 | every undergraduate award with its terms and value (678 state an amount in CAD), and where it sits in the calendar (`details.stage`): 134 entrance awards (no individual applications: students are considered through McGill's entrance scholarship application, the `apply_url`), 1,125 for current students by faculty (`details.faculty`), 752 financial assistance (bursaries and loans), 73 athletic and 15 activity awards. Varsity-team awards are labelled `details.restricted_to`; cross-references and the bare list of old restricted funds are skipped. Robots asks for 5 s between requests |
| `southampton` | The University of Southampton's award pages (every one its sitemaps list) | 44 | each page's key facts (funding type, total value, application deadline, who it's for), what you get, eligibility, its eligible countries and how to apply: 13 country awards (the 75th Anniversary scholarships for Nigeria, Ghana, India, China and eight more), faculty Global Talent awards, PhD and UK-student awards. An award open to every country is kept as open to all, less the countries its list leaves out (`nationalities_excluded`: the global 75th Anniversary award skips the twelve countries with their own); "No deadline" is a rolling award; nine pages in the older layout are read from their opening paragraph and dates; awards for forced migrants or by heritage are labelled `details.restricted_to`. Partner schemes (Chevening, Commonwealth, Fulbright, GREAT and others) are left to their sources |
| `sussex` | The University of Sussex's scholarship database: the undergraduate, Masters and PhD browse pages (followed to the last page) and each award's page | 62 | what you get, type of award, who funds it, who is and isn't eligible, the number of awards, the deadline and how to apply: nine Sussex country scholarships for Masters students (India, Nigeria, Bangladesh, Egypt, Nepal, Pakistan, Sri Lanka, Türkiye, Vietnam), the Global Flourishing awards for 11 to 14 countries, Chancellor's International Scholarships, and 25 funded PhDs. Names keep the intake year, since the same award has a page per intake. The Stuart Hall Foundation studentships (Black UK residents) are labelled `details.restricted_to` |
| `york` | The University of York's funding pages: undergraduate international scholarships, taught postgraduate funding for international and UK students, research funding, and each award's page | 42 | each page's key points (funding, academic year, who it's open to, level, number available) and its eligibility: the York International and Global Impact scholarships with their country lists, achievement and Equal Access awards (sanctuary seekers, labelled restricted), UK bursaries, and outside awards York lists for its students (CSC, BAföG, Lånekassen, COLFUTURO, John Monash, Saïd Foundation, Tan Kah Kee and others) under their own sponsor. An amount is kept only when the page names its currency ("$U120,000" and bare "$12,000" are left as notes). The funding hubs themselves are skipped |
| `western` | Western University's award search: the page it opens on (every award in one table) and its list of outside awards | 2,169 | 2,054 Western awards (undergraduate, professional and continuing studies; graduate awards are in a separate database) with their terms, value ("2 at $3,100": the amount each and `details.places`), yearly deadline (the next date it falls on, with `details.deadline_rule`), criteria tags (`details.criteria`) and how to apply: 327 for entering students, 374 for Ontario residents or Canadians only (`domestic_only`; OSOTF awards need Ontario residency), 42 for international students only. Awards for athletes, women, Indigenous or Black students, staff families and similar are labelled `details.restricted_to`. Plus 115 outside awards Western lists (value, field, deadline and the organisation's own page as `apply_url`) |
| `queens` | Queen's University's financial aid pages (registrar): the award lists for future and current undergraduates, with and without an application, by faculty, for athletes, exchange and Bader College students, international students, and graduate and professional students | 1,769 | each award's terms as written (value where stated: 132 do), the list it's on (`details.list`), whether it's need-based or renewable, and its stage (372 entrance, 992 in-course, graduate and professional). Law and medicine awards have no level (a JD or MD is a professional degree). Awards for Indigenous, Black or racialized students, women, student-athletes or staff families are labelled `details.restricted_to` (only where the terms say the award is *for* them, not where they're preferred). 138 cross-listed entries are read on the list that holds their terms. Robots asks for 10 s between requests |
| `guelph` | The University of Guelph's undergraduate, diploma and graduate award searches: their A-to-Z browse pages (each award also has its own `?id=` page, used as its address) | 1,747 | value and number of awards (1,599 state an amount), when it's awarded, how to apply (505 need no application), the next date of its yearly deadline, citizenship (Canadian, PR or protected person, or not: 545 are for Canadians and PRs only, 1,107 are open to international students too) and who it's for. Awards for women, Indigenous, Black or racialized students, or team members are labelled `details.restricted_to` (not where a group is only preferred) |
| `uvic` | The University of Victoria's undergraduate scholarship, graduate award and bursary searches (webfilters.uvic.ca): the rows each search page loads from its own data address (`/api/<search>`), one request each | 2,040 | each award's name and terms (its own uvic.ca page is the address), dates (an application window gives `opens_on` and the deadline; "June 1 or October 15" gives both in `deadlines`; each is the next yearly date), value and number, department, whether it needs an application or is renewable, and its student focus: international-student awards are marked open to international students, and athletics, gender-based, Indigenous, refugee, disability and visible-minority awards are labelled `details.restricted_to`. Graduate awards carry their levels; bursaries for graduate programmes are labelled master's/PhD |
| `unb` | The University of New Brunswick's academic calendars: the undergraduate calendar's awards table, the graduate awards list (the rows its page loads from `_resources/php/load_awards.php`) and each award's own page | 1,904 | field, value, number, duration, conditions and donor (or awarding agency). Undergraduate awards are bachelor's, graduate ones master's/PhD (narrowed by their conditions); prizes are `prize` and count as awarded on standing unless they mention an application; campus (Fredericton, Saint John). Awards limited to a place (a county, a town, a province, one high school), a group, a team or members' families are labelled `details.restricted_to` (a preference isn't) |
| `sydney` | The University of Sydney's scholarship pages (`/scholarships/a/` to `/e/` in the corporate sitemap) | 1,059 | each page's highlights table (value, who it's for and at what level, open and close dates, day first or written out), its kind (coursework or research), how to apply (its apply link), benefits and who's eligible. "Domestic students" or "International students" in the highlights sets who can apply; Aboriginal and Torres Strait Islander awards are domestic and `restricted_to`; a page whose dates have passed is `closed` |
| `standrews` | The University of St Andrews' scholarships catalogue (`/study/scholarships/scholarships-catalogue/<category>/<award>/`), at robots.txt's 10-second delay | 154 | application dates, value and duration, and the application restrictions: study level, subjects or schools, domicile for fee status ("Overseas" opens it to international students; only home categories make it domestic), prospective or current students, geographical criteria (as `nationalities`), assessment (financial need sets `need_based`). Awards run by an outside body (its website as the contact) have that body as sponsor |
| `auckland` | The University of Auckland's find-a-scholarship pages (every one in the sitemap) | 722 | the facts each page carries in its `data-scholarship-*` attributes: application status, applicable study, opening and closing dates (often two rounds a year, both in `deadlines`), tenure, purpose, number on offer, frequency and value (NZD), with the regulations PDF. Who it's for comes from the page's words (international students, New Zealand citizens and residents); Māori and Pacific awards are `restricted_to` |
| `massey` | Massey University's scholarship pages (`/study/scholarships-and-awards/<award>/`) | 384 | the overview (status, value, duration, number, type of study, application open and closing dates, eligibility restrictions), the intro and the sections (what you'll be studying, eligibility criteria, application checklist, selection). Restrictions about who the student is (Māori, Pacific, refugee, women and the like) are `restricted_to` |
| `waikato` | The University of Waikato's find-a-scholarship pages, at robots.txt's 10-second delay | 118 | whether it's accepting applications, the closing date, value, study levels, subject areas, description and eligibility, and the regulations PDF |
| `surrey` | The University of Surrey's scholarship, bursary and studentship pages (`/fees-and-funding/scholarships-and-bursaries/...` and `/studentships/...`) | 72 | the key information table (study level, which students, what it's based on, amount; "off tuition fees" is a `tuition_discount`) or a studentship's facts (stipend: its largest yearly figure; application deadline), eligibility criteria and how to apply ("no need to apply" is automatic). Care-leaver, asylum-seeker and widening-participation awards are `restricted_to` |
| `memorial` | Memorial University of Newfoundland's scholarship pages (every page `www.mun.ca/scholarships/site-map/` lists; Memorial has no sitemap.xml) | 1,158 | faculty, school and campus pages list each award as a heading and its terms; every content block is read (one page holds 123 awards, one block each), an award listed on two pages is kept once (the international page marks it open to international students), single-award pages (Schulich Leader, SHAD, Harrison McCain) are one award each, and the international entrance page's list is the scholarships international entrants are automatically considered for. Value where the terms state one ("valued at $1,000"), else the endowment note; places (Newfoundland and Labrador high schools, regions), Indigenous students and women labelled `restricted_to`; Doctor of Medicine and PharmD aren't read as PhDs |
| `imperial` | Imperial College London's scholarships search (`/study/fees-and-funding/scholarships-search/<award>.php` in the sitemap) | 225 | each page's "Scholarship overview" facts (degree level, value, number of awards, academic year, tuition fee status, deadline with its Open/Closed word, departments) and its eligibility and application sections. An award with pages for several academic years is kept once, from its latest year (109 earlier-year pages folded in, listed in `details.other_years`). "Home" fee status alone is domestic; awards for women, Black or disabled students, refugees or care leavers are labelled `restricted_to` from their own words (not where the group is one of several ways to qualify), and nationality limits ("students from Palestine, Syria, Lebanon and Jordan", "German students") go in `nationalities`; funded PhD projects are `studentship` |
| `qmul` | Queen Mary University of London's scholarships (`/scholarships/items/<award>.html` in the sitemap) | 75 | each page's "About the award" facts (level, course, country or region, value, number of awards, deadline) and its "More information". The site publishes most awards twice ("x" and "x-1"): one is kept (75 duplicates folded in). A list of countries under Country/Region becomes `nationalities` (Women in STEM: Bangladesh, India, Nepal, Pakistan, Sri Lanka); "Home" or "United Kingdom" is domestic, "All" or "Overseas" open to international students; household-income limits aren't read as the value. Robots asks for 1 s between requests |
| `sherbrooke` | The Université de Sherbrooke's répertoire des bourses (`/admission/couts-et-aide-financiere/bourses-et-aide-financiere/repertoire-des-bourses/details/<reference>` in the sitemap; French) | 73 | each award's summary (reference, donor, deadline, value written "2000$", where it can be held, levels: 1er, 2e and 3e cycle are bachelor's, master's and PhD), objective, criteria and conditions. Canadian citizenship or permanent residence alone is domestic; a valid Canadian study permit among the criteria opens it to international students. The faculty list becomes subject fields; awards for Indigenous students (Premières Nations, Inuit, Métis) are labelled `restricted_to`. The sitemap lists 77 of the directory's pages; its search isn't read |
| `brunel` | Brunel University of London's scholarships, discounts and PhD studentships (`/scholarships/<award>` and `/research/research-degrees/phd-studentships/<project>` in the sitemap) | 65 | a scholarship's summary block (open or closed, level, value, automatic or not), its award details (value, how many, application process) and eligibility; a studentship's side panel (who it's available to; the deadline, written month/day/year) with its eligibility and how to apply, and the stipend where stated. A studentship is one funded project, so the 202 whose deadline passed more than a year before the run are left out (rejected as old). EU applicants count as international (they pay overseas fees) |
| `cranfield` | Cranfield University's funding opportunities (`/funding/funding-opportunities/<award>` in the sitemap) | 99 | each page's "At a glance" box and text: company-sponsored MSc bursaries, scholarships, PhD studentships and loans, with value, level, who it's for and deadline; 6 addresses that now redirect to the funding search are withdrawn awards and left out; country-limited awards carry `nationalities` |
| `flinders` | Flinders University's scholarships (`/scholarships/<award>` and the international Vice-Chancellor's pages in the sitemap) | 303 | each page's overview table (opening and closing dates written day-month-year, value, duration, enrolment status, student type, level) and its description, benefits and eligibility. 67 PhD project scholarships that closed over a year before the run are left out; Aboriginal and Torres Strait Islander awards are domestic and labelled `restricted_to`; a permanent humanitarian visa is one way to be a domestic student, not a limit. Robots asks for 1 s (60 s only for one search engine) |
| `goldsmiths` | Goldsmiths, University of London's scholarships, bursaries and fee waivers (`/fees-funding/scholarships/` and school award pages) | 52 | each award's value, eligibility and how to apply; a school's list of programme awards, application forms and FAQ pages are left out |
| `hull` | The University of Hull's scholarships and awards (the undergraduate, taught and research lists in the sitemap) | 25 | what you get, who's eligible and how to apply; an award with a page per study level is kept once (6 folded in) |
| `hw` | Heriot-Watt University's scholarships, bursaries and discounts for its UK, Dubai and Malaysia campuses | 49 | each page's facts (level, fee status, value, number, opening and closing dates, school, campus); the campus sets the host country (AE for Dubai, MY for Malaysia) |
| `napier` | Edinburgh Napier University's bursary and scholarship pages | 38 | value, who it's for and the countries named (country awards carry `nationalities`) |
| `plymouth` | The University of Plymouth's funding pages: scholarships, bursaries, support funds and PhD studentships | 36 | single-award pages only; guides are left out |
| `scu` | Southern Cross University's scholarships (`/scholarships/<award>` in the sitemap) | 64 | each page's quick facts (value, number available, course of study) and eligibility; Indigenous and regional awards labelled `restricted_to` |
| `shu` | Sheffield Hallam University's scholarships, bursaries and doctoral funding | 27 | calls whose dates are all from past years (2018 to 2021) are left out |
| `stir` | The University of Stirling's scholarships (`/scholarships/...` in the sitemap) | 61 | each page's key facts (level, fee status, your country or region, value, number, deadline); a country list becomes `nationalities` |
| `swinburne` | Swinburne University of Technology's scholarships (`/courses/scholarships/<award>`) | 72 | eligible citizenship, level of study, study area and benefit amount; Aboriginal and Torres Strait Islander and refugee awards labelled `restricted_to` |
| `uea` | The University of East Anglia's scholarships (`/study/fees-and-funding/scholarships/<award>`) | 51 | each page's facts (funding type, value, applicant's nationality, course, start date, number available); 29 pages that say the award isn't currently available are left out |
| `unisq` | The University of Southern Queensland's scholarships (`/scholarships/<award>`) | 80 | value, eligibility and dates; place limits (council areas, regional students) are labelled `restricted_to` |
| `uow` | The University of Wollongong's research and coursework scholarships | 27 | research pages published twice ("x" and "x-1") are kept once; index, FAQ and guide pages and pages about another government's scheme are left out |
| `uts` | The University of Technology Sydney's scholarships search (`/scholarships-search/<award>`) | 175 | each award's status, value, open and close dates and subjects |
| `westernsydney` | Western Sydney University's scholarships (`/scholarships/all-scholarships/` and the international pages) | 154 | the site's own scholarship-type tags (Indigenous, humanitarian, rural) give `restricted_to`; most awards are open on a yearly cycle without a stated date |
| `westminster` | The University of Westminster's scholarships and MPhil/PhD studentships | 13 | 22 studentship calls from 2019 and earlier are left out |
| `vu` | Victoria University's (Melbourne) scholarship pages (`/apply-to-study/scholarships/...`) | 57 | a page describes one award, or lists several in expandable sections (each section an award); guide sections ("How to apply", "Scholarship payments") are left out and an award on two pages is kept once |
| `lincoln` | The University of Lincoln's scholarships and bursaries (`/studywithus/scholarshipsandbursaries/<award>/`) | 25 | facts (level, fee status, mode of study, whether an application is needed) and sections; a country scholarship's name gives its country ("Nigeria Scholarship": NG) |
| `rmit` | RMIT University's scholarships (`/scholarships/coursework/`, `/research/` and `/international-scholarships/` in the sitemap) | 360 | the summary line (who it's for, what it's worth), the status line, value and duration, eligibility, and open and close dates; an equity list ("be from an RMIT priority group, including: ...") is one way in, not a limit; an award listed twice is kept once |
| `bradford` | The University of Bradford's scholarships (`/scholarships/<award>`) | 25 | facts (attendance, available for, entry year, study level, apply by) and text; an award has a page per entry year and the latest is kept (11 folded in); 45 pages the site marks no longer available are left out |
| `royalholloway` | Royal Holloway's scholarships and research funding (`/studying-here/fees-and-funding/scholarships/` and `/research-degrees/sources-of-funding/`) | 37 | summary (degree type, award type, fee status), the lead line (value), eligibility and how to apply; the sitemap's addresses redirect to the same address with a trailing slash, the one hop followed |
| `langara` | Langara College's (Vancouver) bursaries, scholarships and awards (every list page under `/financial-aid/all-bursaries-scholarships-awards/`) | 440 | each list gives an award as a paragraph opening with its name in bold, under its program's heading: the terms, need-based or not, the program; an award on two lists is kept once. Awards on the Indigenous-specific list are labelled `restricted_to`. Bursaries are applied for through the college's bursary application each term |
| `centennial` | Centennial College's (Toronto) scholarships and awards (every list page under `/financial-aid/scholarships/`) | 290 | each list's expandable sections: name, value, number of awards, selection term and terms; the academic scholarships need no application (the college selects from students' records), the application scholarships do. The sitemap's addresses redirect within the site (one hop followed); an award on two lists is kept once; FAQ sections are left out |
| `campusfrancecountries` | Campus France's country sites (www.<country>.campusfrance.org, the French embassies' study-in-France offices): scholarship pages in each site's sitemap, 19 countries | 98 | French government and co-funded programmes (Eiffel, Charpak, MOPGA, FORSA and the schools' awards each office relays): one record per programme per country, its latest edition, open to that country's students (`nationalities`) unless the page says it is open to everyone; a page listing several programmes under headings gives one record each. Pages in English or French (translations in other languages are left out, the programme being kept from the English or French page); India's two addresses are one site, read once; results, events and guides are left out, and so are calls whose title names 2024 or earlier with a deadline before mid-2025 (old calls) |
| `frenchuniversities` | French universities' and grandes écoles' own scholarship pages: Sciences Po, HEC Paris, PSL, EDHEC, Paris-Saclay, Université Paris Cité, the Sorbonne foundation and IP Paris (one parser each) | 122 | a page listing several programmes gives one record per programme; English and French; percentage tuition discounts carry no amount. Sciences Po is read at its 10 s crawl-delay. Other organisations' awards relayed on these pages (government, CROUS, Erasmus+, loans) are left to their own sources. École polytechnique answered 403 and SKEMA serves a bot challenge (both left alone); ESCP and CentraleSupélec have no scholarship pages |
| `rug` | The University of Groningen's scholarship database (`/education/scholarships/<award>`) | 70 | external scholarships, fellowships and grants listed for study at Groningen, with level, countries of origin (a list becomes `nationalities`; more than 100 countries counts as open to all) and provider; the sitemap's addresses redirect to `?lang=en` on the same site (one hop followed); most pages give no dated deadline |
| `aalto` | Aalto University's grants and awards (`/en/grants-and-awards/<item>`) | 57 | scholarships, research grants and travel grants for Aalto students and researchers, including foundation calls the pages pass on; English pages only (46 calls published only in Finnish or Swedish are left out); a fund's total allocation isn't read as the award; many calls are past |
| `uwe` | UWE Bristol's scholarships and bursaries (`/courses/funding/scholarships-and-bursaries/<award>`) | 28 | international, postgraduate, alumni and widening-participation awards; percentage fee discounts carry no amount; Chevening, Commonwealth and GREAT pages are left to their own sources |
| `sutd` | The Singapore University of Technology and Design's study and bursary awards (`/financial-aid/study-bursary-awards/<award>/`) | 62 | each award's academic years, eligibility (nationality: "All nationalities" is open to international students, a first criterion of Singapore citizenship or permanent residence is domestic), benefits and terms; all are need-based bursaries or study grants for SUTD undergraduates |
| `bocconi` | Università Bocconi's funding programmes (`/en/current-students/funding/...` in the sitemap) | 42 | full and partial tuition waivers, the ISU Bocconi scholarship, merit, excellence, women's, AI and sport awards, mobility grants, the 200-hours work-study programme and loans, for bachelor's and master's separately; of the section's 229 pages, the parts of a programme (rules, documents, deadlines, results) are left out and each programme's latest academic year is kept |
| `luiss` | LUISS Guido Carli's calls (`/en/university/bandi/...`) | 18 | calls for students' scholarships, waivers, prizes and mobility funding; staff hiring, teaching and research calls (102) are left out, and so are calls more than a year past their deadline |
| `utwente` | The University of Twente's University Foundation scholarships and awards | 8 | scholarships and funds students apply for; past-winner, jury and criteria sub-pages are left out |
| `cccu` | Canterbury Christ Church University's scholarships and bursaries | 26 | the university's own awards; government schemes it only describes are left out |
| `londonmet` | London Metropolitan University's scholarships (`/applying/funding-your-studies/scholarships/`) | 14 | regional and alumni scholarships and discounts; an archive of past applications and partner schemes are left out |
| `solent` | Solent University's scholarships and bursaries | 17 | bursaries for care leavers, estranged students and parents, and welcome scholarships, with value and dates |
| `uel` | The University of East London's scholarships and bursaries | 13 | the university's postgraduate, alumni and dean's scholarships and bursaries; index pages and partner schemes are left out |
| `bathspa` | Bath Spa University's scholarships and bursaries | 27 | bursaries, support funds, prizes and international scholarships; an opening that names home students makes an award domestic; the "additional funding sources" pages (US and Canadian loans, veterans' benefits) and the closed pandemic funds are left out |
| `torrens` | Torrens University Australia's scholarships | 18 | each page's fact cards (value, study level, faculty, applications close, duration) and eligibility; the domestic list's awards are domestic, First Nations awards labelled `restricted_to` |
| `tru` | Thompson Rivers University's awards (`/awards/...` and the TRU World scholarships pages) | 52 | awards listed on its pages, one record each; policy, FAQ, committee and loan-guide pages are left out |
| `bcit` | BCIT's awards, scholarships and bursaries pages | 7 | the institute's own award pages; past-recipient lists and other organisations' awards are left out |
| `canterbury` | The University of Canterbury's scholarship pages (`/study/getting-started/scholarships/...` in the sitemap) | 348 | list pages (undergraduate, postgraduate, incoming first-year and doctoral scholarships by subject; equity lists) give each award as a card with its purpose, value and closing date (a yearly date such as "31 March" becomes the next one); prestigious and external awards (Rhodes, Sims Empire, Fulbright) have a page each. An award on several lists is kept once, with the lists noted; an equity list doesn't make an award restricted (it also lists awards its group can apply for among others): only the award's own words do. UC's full database is a search form on CommunityForce and isn't read |
| `carleton` | Carleton University's Awards Database (`/awards/awards/scholarships/awards-db/`: every undergraduate award on one page) | 1,068 | bursaries, scholarships, departmental, athletic, entrance, Indigenous and disability awards; each row's terms, type, programs and whether it needs an application (the page shows these when a row is opened); values where the terms state one (166); departmental awards are by nomination |
| `lbs` | London Business School's Search for funding (`/masters-degrees/financial-aid/search-for-funding/<award>`) | 176 | read from the data each page carries (its Next.js page data): provider and whether LBS or an outside body, value, who it is open to, programmes, the nationalities it is limited to (137 for named countries), and how to apply (automatic consideration, LBS form or the provider's site) |
| `jbs` | Cambridge Judge Business School's scholarships and loans (`/scholarships-loans/<award>/`) | 82 | each page's labelled facts (type of funding, programme, provider, value, number of awards, deadline) and its eligibility; outside awards with their own source here (Chevening, Commonwealth, Marshall, Fulbright, Prodigy Finance) are left to it; a share of the fee ("30% of the tuition fee") carries no amount |
| `ustboniface` | The Université de Saint-Boniface's bourses (`/bourses/<bourse>`, in French) | 110 | each page's fields (type, automatic or by application, value, college or university level, fields of study) and criteria; medals (no value) are left out |
| `ets` | École de technologie supérieure's (ÉTS, Montréal) scholarships (`/en/ets/bourses/<award>`) | 42 | graduate awards: each page's legal status (citizen, permanent resident, international: 32 open to international students), study programs, deadline, amount and eligibility; Quebec's fee exemptions for international students counted as tuition discounts |
| `ccnb` | The Collège communautaire du Nouveau-Brunswick's bourses (`/bourses/<bourse>/`, in French) | 75 | each page's amount ("5 bourses de 700$"), deadline and criteria; the college's own and outside awards it relays |
| `flagship` | the site's own profiles (`src/content/scholarships.ts`), checked on the live official pages | 19 | every amount, full date and name in a profile is looked for on its official page; 11 confirmed, 8 `needs_review` with the facts not found listed in `details.unconfirmed` (several are on deeper pages: add those pages next) |

## The quarterly recheck (production)

`src/agents/funding.ts`, scheduled daily at 05:00 UTC by `api/worker`:

1. `funding.sweep` rolls statuses over by date (open to closed after the deadline, upcoming to open; a record that lists
   a later date in `deadlines`, such as a second application window, moves on to it instead of closing) and queues the
   records due a look (`next_check_at`: a quarter after the last check, or the day after a sooner deadline), up to
   `FUNDING_RECHECKS_PER_DAY` (2,500), spread over the day.
2. `funding.recheck` reads the record's source page (robots.txt, its own user agent `ivyward-funding-check`):
   - unchanged text (hash) or every quote still on the page: done, no model used;
   - changed: Haiku 5.5 (`cheap` tier) reads the amount, the next deadline and whether it's still offered, with quotes;
     only changes whose quotes are on the page are kept;
   - a change to money, dates or an ending on a big award (over $20,000 a year, or full funding) goes to Opus 5.5
     (`expert` tier), whose reading wins;
   - a page gone twice running (404/410) ends the record (`discontinued`); four failed reads flag it `needs_review`.
   Every change is logged in `funding_reviews` (reviewer `agent:funding`).

Its allowance is its own (`lib/budget`): `FUNDING_DAILY_USD` (default $3) and `FUNDING_MONTHLY_USD` (default $60).

Not every source is rechecked record by record. A whole board whose offers move between list pages (`ihk`), and lists
read from PDFs, which the agent can't read (`jasso`, `swissexcellence`), carry `"refresh": "collector"` in their
manifest line: the loader gives their records no check date, the agent never opens a board's click counter, and the
quarterly refresh below collects them again instead. If a refresh fails for four months, the sweep takes their records
out of the matches (`needs_review`) until a good one comes in.

## The quarterly refresh (production)

`.github/workflows/refresh-funding.yml`, at 02:41 UTC on 3 January, April, July and October (or by hand: Actions >
Refresh funding catalog). Every source except `academicworks` and `flagship` is collected again, so new awards come in
and what a source no longer lists is marked ended:

- the IHK board in three parts one after another (`src_ihk.py --pages 1-4000 --partial …`, then 4001-8000, then
  8001-), about two hours each, merged with `--merge` only when the parts cover the board from page 1 to its end;
- the other collectors side by side, each packed with `refresh.py pack` and put back with `refresh.py unpack`;
- then loaded with the same SQL as below. Nothing is committed: the database keeps the newer copy (the files stay an
  artifact for 90 days). About 600 to 800 runner minutes a quarter.

## Loading

1. Run `supabase/migrations/0042_funding_catalog.sql` in the Supabase SQL editor (once).
2. Actions > Load funding catalog > Run workflow (or push to main touching `data/funding`). Needs the
   `SUPABASE_DB_URL` secret, as for the registries. A source's records no longer in its file are marked `discontinued`.

Each source's SQL (`to_sql.py`) is guarded: it loads nothing when the database already holds a newer collection of
that source (a refresh loaded it), or when the file has under 60% of the records loaded last time, which is more often
a changed site than ended awards (`force` in either workflow, or `psql -v force=1`, loads it anyway). Staff verdicts
from the console's review queue (Funding catalog > Review queue: looks right, fix, reject; saved as `funding_reviews`
with reviewer `staff:<id>`) are put back after every load, so a reload never undoes them.

## Where the runs stand (19 Dec 2026)

- 351,534 records from 100 sources: 217,687 apprenticeships from the two boards (`ihk`, `labonnealternance`) and 133,847
  scholarships, grants, fellowships and loans. 19 Dec added `carleton` (1,068), `lbs` (176), `jbs` (82), `ustboniface` (110), `ets` (42), `ccnb` (75) and 14,028 awards from 64 more AcademicWorks portals (Indiana, Alberta, Rhode Island,
  Harvard Business School, Los Rios, Texas Exes, MUSC, Queens College, Texas State, Red Deer Polytechnic, Olds College, Fanshawe, Lansing and others), `bocconi` (42), `luiss` (18), `utwente` (8), `cccu` (26), `londonmet` (14), `solent` (17), `uel` (13), `bathspa` (27), `torrens` (18), `tru` (52), `bcit` (7). 16 Dec added `campusfrancecountries` (98), `frenchuniversities` (122), `rug` (70), `aalto` (57), `uwe` (28), `sutd` (62), `langara` (440), `centennial` (290), `cranfield` (99), `flinders` (303), `goldsmiths` (52), `hull` (25), `hw` (49), `napier` (38), `plymouth` (36), `scu` (64), `shu` (27), `stir` (61), `swinburne` (72), `uea` (51), `unisq` (80), `uow` (27), `uts` (175), `westernsydney` (154), `westminster` (13), `vu` (57), `lincoln` (25), `rmit` (360), `bradford` (25), `royalholloway` (37). 13 Dec added `imperial` (225), `qmul` (75), `sherbrooke` (73), `brunel` (65). 12 Dec added `canterbury` (348), `memorial` (1,158), `unb` (1,904), `sydney` (1,059), `standrews` (154), `auckland` (722), `massey` (384), `waikato` (118), `surrey` (72). 8 Dec added `scholarshipamerica` (430) and `mastercard` (30); 9 Dec added
  `vliruos` (20), `worldbank` (43), `studyinnl` (44), `turkiye` (6), `ares` (10), `edinburgh` (30), `manchester` (15),
  `mcgill` (2,099), `southampton` (44), `sussex` (62), `york` (42), `western` (2,169), `queens` (1,769), `guelph` (1,747), `uvic` (2,040), and Sheffield's (15) and Bristol's (2) awards in `ukuniversities`.

- `academicworks`: 346 portals with public awards (19 Dec: 64 more found, by web search, the fixed finder and Canadian college names), 107,669 awards,
  about 88,600 of them read from their own page in full. Later runs read only what's new or changed. `--combine` rebuilds
  the data file and relabels every award with the current rules, without fetching anything.
- `ihk`: about 10,874 list pages at 1.5 s each (4 to 5 hours); re-running reads cached pages instantly in the same
  session, and saves every 500 pages.
- Blocked or unreachable, with what was done instead: see the table above.

## Next sessions (in order)

1. AcademicWorks is collected (portals found, awards read in full): check a sample by hand and record reviews.
2. Government programmes by country of origin and destination: Chevening (and its partner awards), Commonwealth
   Scholarships, Fulbright (each country's programme), Swiss Government Excellence (per country), MEXT, GKS, Stipendium
   Hungaricum, Türkiye Bursları, Erasmus Mundus joint masters (each programme's scholarships), EduCanada's list (54),
   Nigeria's federal and bilateral awards (BEA, PTDF).
3. National databases: Stipendienlotse (Germany), grants.at (Austria), Study in NL, Study in Sweden/Norway/Denmark/
   Finland, JASSO's list of private foundations (Japan). Study in NL's own pages hold about 15 awards (the NL Scholarship
   and the MENA Scholarship Programme by country): add them to `src_official_pages.py`; its scholarship finder is a
   search robots.txt disallows. Stipendienlotse's certificate fails verification from this network (12 Dec 2026; not
   bypassed). grants.at's sitemap lists only its help pages: its grants come from a separate search service
   (ajs.scholarships.at, behind a web application firewall), with no plain page per grant.
4. Universities' own award databases beyond AcademicWorks (a sitemap probe of each university first: robots.txt, then
   the award pages its sitemaps list, fetching only what robots.txt allows).
   - Canada: collected McGill's calendar (`mcgill`), Western's award search (`western`), Queen's award lists (`queens`),
     Guelph's (`guelph`) and UVic's (`uvic`) award searches, UNB's two calendars (`unb`), Memorial's pages (`memorial`), Sherbrooke's répertoire des bourses (`sherbrooke`,
     in French), two colleges' award lists: Langara (`langara`) and Centennial (`centennial`), Thompson Rivers (`tru`), BCIT (`bcit`) and Carleton's
     Awards Database (`carleton`, every undergraduate award on one page). Also collected (19 Dec): the Université de Saint-Boniface's bourses (`ustboniface`), ÉTS's scholarships (`ets`) and CCNB's bourses (`ccnb`). UPEI's
     pages are award-cycle notices and a search page (not collected); York's sitemap lists no award pages. Also probed (16 Dec): Humber, George
     Brown and Red River refuse even robots.txt (403); KPU's paged sitemaps are disallowed; Sheridan, NAIT, Seneca, Fanshawe, St. Clair
     and Mohawk list mostly news and stories; BCIT lists 11 pages (not yet read). SFU, Manitoba and
     Saskatchewan are in AcademicWorks. Not collectable: Toronto refused; UBC's search refuses robots; Waterloo's
     Awards Directory lives inside its PeopleSoft student system; Alberta and Brock refuse even robots.txt (403);
     McMaster's calendar asks for 120 seconds between requests; Dalhousie lists none of its entrance awards; uOttawa's
     sitemap has no award pages; Calgary's and Windsor's award searches
     return awards only for a submitted form; Laurier's sitemaps list no award directory (awards sit on programme
     pages); Acadia describes its awards in general terms (one emailed application each fall); Concordia's award pages
     are spread across departments and news. Toronto Metropolitan has no sitemap.xml. Memorial (`memorial`) is read from its
     scholarships site map page.
   - UK: collected Leeds, Sheffield, Bristol (`ukuniversities`), Edinburgh, Manchester, Southampton, Sussex, York, St
     Andrews' catalogue (`standrews`, at its 10-second delay), Surrey (`surrey`), Imperial's scholarships search (`imperial`), London Business School's funding search (`lbs`), Cambridge Judge's scholarships and loans (`jbs`), Queen Mary's
     award pages (`qmul`), Brunel's scholarships and current PhD studentships (`brunel`), and Cranfield, UEA, Bradford, Goldsmiths,
     Edinburgh Napier, Stirling, Heriot-Watt, Hull, Plymouth, Royal Holloway, Sheffield Hallam, Westminster and Lincoln (one source each);
     19 Dec: Canterbury Christ Church, London Met, Solent, UEL and Bath Spa. Worcester's fund pages are stories about named recipients, not
     award descriptions (not collected); Northampton, Brighton, St Mary's, Chichester, Sunderland, UWL and Edge Hill list news.
     UWE's 31 award pages are downloaded but not yet read. Also not collectable (16 Dec probe): City, Dundee, Ulster, Nottingham
     Trent, Leeds Beckett, Hertfordshire and Glasgow Caledonian refuse even robots.txt (403); Essex's certificate fails; Portsmouth's,
     Kingston's, Bournemouth's, Bedfordshire's and Aston's sitemaps refuse (403); LJMU's and Birkbeck's are disallowed by robots.txt;
     Aberystwyth, Keele, Teesside, Huddersfield and Abertay have no sitemap.xml; Salford, Birmingham City, Derby, De Montfort and
     Swansea list news, not award pages. Ireland: UL's paged sitemaps are disallowed by robots.txt, Maynooth's refuses (403), and
     UCC, DCU and TU Dublin list no award pages. Not collectable: Glasgow (a search
     robots.txt disallows), the Cambridge Trust and UCL (refuse this crawler), Birmingham and Nottingham (lists are
     searches), King's College London (`/study-at-kings/` disallowed), Warwick (no award pages), Exeter (a submitted
     query only), Loughborough and Reading (addresses moved), Bath (award pages are news and guides); Leicester, Oxford,
     Durham, Cardiff and Queen's Belfast refuse even robots.txt (403); Aberdeen, Strathclyde, Liverpool and Newcastle list
     no award pages in a sitemap. Next: UEA (mostly PDFs), Kent (17 studentships), Lancaster (help-portal pages).
   - Australia: collected Sydney (`sydney`), UQ (`uq`), RMIT (`rmit`), UTS (`uts`), Western Sydney (`westernsydney`), Flinders
     (`flinders`), Southern Cross (`scu`), UniSQ (`unisq`), Swinburne (`swinburne`), Wollongong (`uow`), Victoria University (`vu`)
     and Torrens (`torrens`). Sunshine Coast, Canberra, Notre Dame and Curtin list few award pages.
     Also refusing even robots.txt (403): Tasmania, New England, Newcastle, La Trobe, James Cook, Griffith, Edith Cowan, Charles
     Sturt and Federation; ACU's and CQU's sitemaps refuse (403); Adelaide's sitemaps list no scholarship pages; Study Australia (`studyaustralia`) covers international
     listings. Not collectable: ANU's robots.txt disallows every address with a query string (`/*?*`), which covers its
     paged sitemaps and its listing beyond the first 10 of 412; Melbourne, Monash, Macquarie, QUT and Deakin refuse even
     robots.txt (403); UNSW's and UWA's sitemaps list no scholarship pages.
   - France: collected Campus France's catalogue (`campusfrance`), its country sites (`campusfrancecountries`) and eight universities'
     and schools' pages (`frenchuniversities`). Not collectable: INSEAD refuses even robots.txt (403); École polytechnique answered 403;
     SKEMA serves a bot challenge; Grenoble EM's and TBS's sitemaps refuse (403); Lille, Toulouse, Université de Lyon and Côte d'Azur have
     no sitemap.xml; the other universities probed (Strasbourg, Montpellier, Lyon 1, Nantes, Tours, Rennes, Aix-Marseille, Bordeaux,
     Lorraine, Paris 8) list news, not award pages. Apprenticeships: La bonne alternance's sitemap lists about 1,800 offers; its full
     offer search (`/api/job/v1/search`) answers 401 without an API key, which an account in its developer space
     (api.apprentissage.beta.gouv.fr, « Se connecter / S'inscrire ») issues. Not collected: no key yet (16 Dec).
   - England's apprenticeship vacancies: Find an apprenticeship has no robots.txt and no sitemap, so its vacancies are read only
     through the Display Advert API v2 (api.apprenticeships.education.gov.uk/vacancies/..., headers `Ocp-Apim-Subscription-Key`
     and `X-Version: 2`); a key comes from an account on developer.apprenticeships.education.gov.uk ("If you're working on your
     own"). Not collected: no key yet (16 Dec). Germany's Lehrstellen-Radar blocks AI crawlers by name in its robots.txt and is
     left alone.
   - Netherlands, Nordics, Asia: collected Groningen (`rug`), Aalto (`aalto`), SUTD (`sutd`) and Twente (`utwente`). The Singapore Institute of Technology serves a bot challenge (Imperva) instead of its ~450 award pages (left alone); Tsukuba lists ~1,580 yearly scholarship notices in Japanese (local governments and private foundations, mostly for residents; not yet read). Italy: Bocconi
     (`bocconi`) and LUISS (`luiss`); Politecnico di Milano, Padova, Bologna, Sapienza and Milan list few or no award pages. Erasmus
     Rotterdam, Tilburg, Radboud, VU Amsterdam, Eindhoven and Wageningen; Uppsala, Stockholm, Lund, KTH, Chalmers and Linköping; ETH, EPFL
     (research funding for staff), Zurich and Geneva; TUM, LMU, Heidelberg (its talent scholarship pages are scholars' profiles) and the
     Berlin universities; IE, ESADE, Navarra, Carlos III and Barcelona: news or a handful of pages, not collected. Utrecht's paged sitemaps are
     disallowed by robots.txt; Leiden, Amsterdam, Delft, Copenhagen, Oslo and NTNU list no award pages; Maastricht's paged sitemaps
     fail; KU Leuven didn't connect. City University of Hong Kong's award pages are honorary awards; HKUST and PolyU list news; CUHK,
     HKBU, Tokyo, Kyoto, Keio and Seoul National have no sitemap.xml; Waseda and Monash Malaysia refuse robots.txt (403).
   - Scholarship platforms: AwardSpring (`<school>.awardspring.com`, used by many US and Canadian colleges) disallows every crawler in
     its robots.txt (`User-agent: *` / `Disallow: /`) and is left alone; SmarterSelect does the same; Kaleidoscope is a JavaScript app with
     no sitemap. AcademicWorks is the platform that can be read (see `academicworks`).
   - National and state databases checked 16 Dec: Fundación Carolina's sitemap "catálogo" is its publications (its scholarships are on its
     application platform, not in the sitemap); Oregon's OSAC has no sitemap and theWashBoard.org redirects; Pakistan's HEC didn't connect;
     India's National Scholarship Portal has no robots.txt or sitemap.
   - South Africa, Middle East: Stellenbosch refuses robots.txt (403); Pretoria's and Johannesburg's sitemaps refuse; Wits and UKZN have
     no sitemap.xml; Cape Town, Rhodes, AUB, HBKU and Sharjah list no award pages.
   - New Zealand: collected Auckland (`auckland`), Massey (`massey`), Waikato (`waikato`, at its 10-second delay) and Canterbury (`canterbury`),
     with Universities New Zealand's national awards (`universitiesnz`). Not collectable: Otago and Victoria University of
     Wellington refuse even robots.txt (403). Canterbury's pages are collected (`canterbury`); its full database is a search form on
     CommunityForce (scholarshipscanterbury.communityforce.com: search results only after submitting the form; robots.txt there returns the
     login page), not read.
5. Funded PhDs and research grants: EURAXESS refuses listing pages after the first (see the table above).
6. More scholarship administrators like Scholarship America: SmarterSelect's robots.txt disallows all crawlers; Kaleidoscope's programme pages are
   built by script in the browser (no readable page). The Mastercard Foundation's other programmes (EleV, Young Africa
   Works) are not scholarships.
   Development-cooperation programmes still to add: TaiwanICDF's degree programmes (its list is in PDF guidebooks on
   an old site), ADB-Japan Scholarship institutions (its participating-institutions page has moved). The Pan
   African University's site is stale (its admissions page still shows the 2019/2020 call), so it waits. NAWA (Poland)
   has three programmes, but Banach's countries are only in a PDF and General Anders is for people of Polish origin.
   Switzerland's apprenticeship board (LENA on berufsberatung.ch) is a script-driven search with no plain pages.
7. Loans: lenders' own lists of supported schools (MPOWER, Prodigy Finance) as one record per lender and school;
   government loans by country.
8. Apprenticeships: UK Find an Apprenticeship API (needs an API key from the developer portal, requested through the
   secure credential form, never pasted in chat); Switzerland's LENA; the US registered apprenticeship data. Germany's
   job agency (BA Jobsuche) was not collected: the tool used in the 4 Dec session refused the request as unauthorised
   access; it needs the founder's decision (official access, or an explicit permission).
9. Public pages: built (7 Dec 2026) for awards open to international students (`src/app/funding`, the founder's choice); they fill in once the catalog is loaded. Widen to more records as the international labels improve.

## Matching (built 5 Dec 2026)

`lib/funding-catalog.ts` (the rules, tested) and `lib/funding-match.ts` (the queries): `agents/recon.ts` puts the
catalog's best matches on a student's funding list before it searches the web, and searches less when the catalog
found plenty. The hard rules: who may apply (nationality lists and exclusions, domestic-only unless home is a
destination), the level, the destinations, still open, not closed to new applicants; a university's own awards only for
universities on the student's list. The score: full funding, money, an award meant for their country, their field, an
open deadline.
