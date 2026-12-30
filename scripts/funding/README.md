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
- **Reviews**: Claude's own checks go in `data/funding/reviews/<source>.jsonl`, one JSON line each:
  `{"source_ref", "reviewer": "claude:YYYY-MM-DD", "outcome": "ok|fixed|rejected|needs_review", "fields": {...corrected values},
  "notes", "created_at"}`. The loader applies a fix over the collected field every time it loads.

## Sites that refuse automated requests (founder, 5 Dec 2026: "find other ways to get the information")

A block is never worked around: no disguised user agent, no bot-protection bypass, no switched-off certificate checks.
The same information is taken from other official channels instead, and each record says where it came from:

| Refused | Other official way | Status |
|---|---|---|
| study-uk.britishcouncil.org (GREAT Scholarships) | each university's own GREAT page (`great`, in `src_official_pages.py`) | 25 universities; add more pages as search finds them |
| campuschina.org, csc.edu.cn (Chinese Government Scholarship) | each Chinese embassy's own notice (`cgs`, same file) | US, Indonesia so far; add embassies (African ones first) |
| dfat.gov.au (Australia Awards) | the program's Africa site, australiaawardsafrica.org (`australiaawardsafrica`) | masters and short courses |
| ox.ac.uk (Clarendon), also refused to the web reader | Oxford's own pages as a search engine indexes them, checked by hand and recorded as a review | Clarendon reviewed 5 Dec 2026 |
| unimelb.edu.au, monash.edu, otago.ac.nz | Study Australia covers Melbourne's and Monash's awards for international students; Universities NZ's national scholarships (`universitiesnz`) | partly covered |
| study.anu.edu.au | its robots.txt disallows query addresses, which its sitemaps and finder pages use: ANU's awards come from Study Australia | covered for international students |
| stipendienlotse.de | its certificate has expired: not read until it's fixed (certificate checks are never switched off) | waiting |
| BA Jobsuche (German apprenticeships) | the IHK apprenticeship market (`ihk`); the Handwerkskammern' Lehrstellen-Radar next (its search needs a postcode) | collecting |
| grants.at | its search service needs a session token: ask OeAD for the data, or read it only through the public pages | waiting |

Unreachable from this session's network: deutschlandstipendium.de and bmftr.bund.de (connections dropped), so the Deutschlandstipendium (about 300 universities, €300 a month, open to international students) waits for another route.

## Files

| Path | What |
|---|---|
| `common.py` | fetcher, robots, text, countries, money, dates, levels and fields, award types, requirements, the record and its checks, the writer |
| `countries.json` | ISO 3166 countries with names, variants and demonyms |
| `regions.json` | which countries each region an award names holds (Africa, ASEAN, the EU…) |
| `changed.py` | names the sources that would load differently from another checkout, so a push loads only those |
| `src_<source>.py` | one collector per source (below) |
| `review.py` | Claude's hand checks: `sample` prints records to check, `add` records a review |
| `academicworks_find.py` | finds universities' AcademicWorks portals from the official registries; writes `academicworks_portals.json` |
| `to_sql.py` | builds idempotent SQL from the data files (upsert on source and source_ref, so ids survive reloads) |
| `../../data/funding/<source>.jsonl.gz` | the collected records, one JSON line each, sorted and reproducible |
| `../../data/funding/sources.json` | the manifest: per source, when it was collected, counts by status, checksum |
| `../../data/funding/dates.json` | what an award's own page adds to a record whose source leaves it out: this year's date, what it pays, the day the place has to be applied for first, and the rounds that are over, with the official page and its words (written by `src_open_calls.py`, applied by `to_sql.py`: only blanks are filled, a date while it's ahead, "closed" until the day given) |
| `../../.github/workflows/load-funding.yml` | loads the files into Supabase, after migration 0042. A push loads the sources that differ from the last push whose load worked, the small ones first, and one that fails doesn't stop the others. By hand (Actions > Load funding catalog) it loads the ones named, or all of them |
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
| `erasmusmundus` | EACEA's Erasmus Mundus catalogue, plus each programme's own site | 200 | reads each programme's front page and up to five of its own pages about applying and scholarships: the closing date for applying with a scholarship (dates for paying students, answers and events are left out), and `full_funding` only where its own site says the scholarship covers the costs and pays an allowance |
| `opencalls` | open calls found with a web search, each read on the funder's or university's own page (`src_open_calls.py`) | 283 | each quote and closing date is confirmed on the live page at every run; a call whose page has changed is rejected, not kept, and one whose page doesn't answer keeps last time's record while its date is ahead. Awards another source already holds get this year's dates and amounts through `data/funding/dates.json` (`same=`) instead of a second record. `place=` is the page's sentence with the last day to apply for the course itself, when that comes before the scholarship's own closing date (Sweden's 15 January): a student reads it first, and the award stops being offered once it has passed, unless they've already chosen that university. A date all in numbers is read day first and refused on a North American page, where it could mean either. "Before 1 April" is stored as 31 March. `pays=` marks a lower fee that comes with the passport and a place, with nothing to win ("no tuition" at Austria's universities for the countries on its list): it says what's left to pay, and every figure in it has to be in a quote. `aid=` says what a student does about a US college whose aid form, the CSS Profile, is switched off (`CSS`, December 2026): it goes out with the award only while the College Board's own page says so. Its `CLOSED` list marks well-known awards whose round is over, and Erasmus Mundus degrees that take only paying students this year, from the page's own words, until the next one may open. `only=` keeps what an award is limited to when it isn't a whole subject ("programmes with a thesis"), which a student reads as "It's only for ...", `course=` the subjects of an award for one course or department (it's offered only to someone whose own subject is among them), and `age=` its age limit |
| `chevening` | chevening.org: country pages, partner awards, fellowships | 299 | one record per country (each runs its own competition), each with its page's status |
| `fulbright` | foreign.fulbrightonline.org country pages | 230 | each country's Foreign Student Program office and website, plus its FLTA program |
| `swissexcellence` | SERI's A-Z country list (PDF) and scholarship page | 396 | one record per country and type (research fellowship, PhD, arts), with deadline, embassy contact, CHF 2,450 a month, age limit 35 |
| `csc` | the Commonwealth Scholarship Commission's scheme pages | 5 | Master's, PhD (least developed countries), Shared, Fellowships, Startup: eligible countries named on each page, stipend £1,712 a month (£2,000 in London) |
| `australiaawardsafrica` | australiaawardsafrica.org (DFAT's own site refuses automated requests) | 2 | masters scholarships (next round opens 1 Feb 2027) and short courses, for African candidates |
| `great` | UK universities' own GREAT Scholarships pages | 27 | £10,000 to £15,000 awards; each university's countries and deadline. A page that also names other countries (the whole scheme's, last year's) is listed with the exact words naming its own; without them its record says `needs_review` and isn't offered |
| `cgs` | Chinese embassies' own notices of the Chinese Government Scholarship | 2 | the embassy's deadline and route for its country |
| `universitiesnz` | Universities New Zealand's national scholarships | 22 | mostly for New Zealand citizens and residents (labelled domestic); robots.txt's 10-second delay kept |
| `jasso` | JASSO's pamphlet "Scholarship for International Students in Japan" (PDF tables) | 122 | local governments' and private foundations' scholarships: amount, levels, designated countries, schools and fields, contacts |
| `prodigy` | Prodigy Finance's school pages | ~715 | loans for international students, one per school division: starting rate, representative example, supported courses |
| `ihk` | the IHK apprenticeship market (German chambers) | ~217,000 | Ausbildung offers (and dual study) from its public list pages; the click-counter links are never fetched |
| `stipendiumhungaricum` | Stipendium Hungaricum's partner pages | 103 | one per sending partner: its national authority, official website and study options; named officials' personal addresses left out |
| `labonnealternance` | La bonne alternance (French government) offers sitemap | ~1,840 | apprenticeships (alternance) in France, from each offer page's structured data |
| `ukuniversities` | UK universities' own scholarship lists (one parser each) | 38 | Leeds so far (fee status, value, status); add Glasgow, Bristol, Sheffield next |
| `educanada` | EduCanada's data file (Government of Canada) | 34 | 20 open to non-Canadians; Canadians-only ones labelled domestic |
| `studyinsweden` | Study in Sweden's scholarships data (Swedish Institute) | 60 | university, Swedish Institute and other scholarships, with eligible countries |
| `flagship` | the site's own profiles (`src/content/scholarships.ts`), checked on the live official pages | 19 | every amount, full date and name in a profile is looked for on its official page; 11 confirmed, 8 `needs_review` with the facts not found listed in `details.unconfirmed` (several are on deeper pages: add those pages next). One held back only for its dates is shown as soon as an open call has read them on its own page (`dates_settled` in `to_sql.py`): Gates Cambridge is |

## The quarterly recheck (production)

`src/agents/funding.ts`, scheduled daily at 05:00 UTC by `api/worker`:

1. `funding.sweep` rolls statuses over by date (open to closed after the deadline, upcoming to open) and queues the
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

## In production (12 Dec 2026)

`funding_opportunities` holds 318,911 records from 23 sources: 5,771 marked open to international students, 8,296
domestic-only (the rest don't say), 2,420 tied to a programme in the checked library, 274 waiting in the review queue
and 35 reviewed by hand. Lookups by `intl_eligible` and slug, by `program_id`, and the review queue's count each have
a partial index (`0052_funding_lookup_indexes.sql`, built concurrently on 12 Dec after they hit the 8 s timeout).

## Where the runs stand (7 Dec 2026)

- `academicworks`: done. 291 portals with public awards (17 more are demonstration or retired sites), 93,641 awards,
  87,110 of them read from their own page in full. Later runs read only what's new or changed. `--combine` rebuilds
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
   Finland, JASSO's list of private foundations (Japan), New Zealand universities' databases.
4. Universities' own award databases beyond AcademicWorks: Canadian award search pages (UBC, Toronto, Waterloo,
   McGill, Alberta, ...), Australian universities' domestic scholarships, UK universities' funding searches.
5. Funded PhDs and research grants: EURAXESS job offers through its sitemap (its robots.txt disallows query URLs).
6. Loans: lenders' own lists of supported schools (MPOWER, Prodigy Finance) as one record per lender and school;
   government loans by country.
7. Apprenticeships: UK Find an Apprenticeship API (needs an API key from the developer portal, requested through the
   secure credential form, never pasted in chat); Switzerland's LENA; the US registered apprenticeship data. Germany's
   job agency (BA Jobsuche) was not collected: the tool used in the 4 Dec session refused the request as unauthorised
   access; it needs the founder's decision (official access, or an explicit permission).
8. Public pages: built (7 Dec 2026) for awards open to international students (`src/app/funding`, the founder's choice); they fill in once the catalog is loaded. Widen to more records as the international labels improve.

## Matching (built 5 Dec 2026)

`lib/funding-catalog.ts` (the rules, tested) and `lib/funding-match.ts` (the queries): `agents/recon.ts` puts the
catalog's best matches on a student's funding list before it searches the web, and searches less when the catalog
found plenty. The hard rules: who may apply (nationality lists and exclusions, domestic-only unless home is a
destination), the level, the destinations, still open, not closed to new applicants; a university's own awards only for
universities on the student's list. The score: full funding, money or a share of the tuition by its size, an award meant
for their country, their field, an open deadline.

A university's award is matched by who its own words say it's for: `to_sql.py` (`mark_people`) reads the countries out
of "you must be a citizen of…" when the source's field for them is empty or names only some, and marks awards for
students who are already there. Some open awards never go on a list by themselves, though a search still finds them:
those for students who are already there, loans, stays that aren't a degree, awards for a group the profile doesn't
record (from the award's name, or `requirements.personal` when the name doesn't show it), awards from schools and training colleges, and small sums paid once. One that's only for some programmes is offered
and says so. When fewer than two awards where the student wants to study pay for everything, two that do somewhere else
are kept in view, and say where they are.
