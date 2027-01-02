# Codebase map

Where things live in Ivyward, and which file to open for a given job. Start at the README for what the product does;
come here to find the code. Keep this file up to date when you add, move or retire a module: `tests/docs.test.ts` fails
when a file in `src/lib` or `src/agents` is missing here. Last brought up to date 23 Dec 2026 (the second December
audit's fixes, migrations to 0058).

## Top level

| Path | What it is |
|---|---|
| `src/app/` | Next.js 15 app router: public site, the signed-in app, the operator console and every API route |
| `src/agents/` | The agents: one file per agent, registered in `index.ts` as `"<agent>.<task>"` handlers |
| `src/lib/` | Shared logic: the portal runner, AI calls, billing, email, policy, data access |
| `src/components/` | React components, grouped by area |
| `src/content/` | Written library content (guides, university notes, glossary) |
| `src/middleware.ts` | Sign-in gate; lists the public paths |
| `supabase/migrations/` | Database schema, numbered (`0001_init.sql` to `0061`: 62 files, as 0013 was never used and 0043 and 0044 have two files each); `cron.sql` schedules the worker from `pg_cron` (a backup to Agent37's scheduler) |
| `supabase/functions/` | Edge functions that load the institution registries into `hed_institutions` (`import-hed`, `import-ipeds`, `import-ofs`) |
| `extension/` | The Chrome extension (built from source by `scripts/build-extension.mjs`, `npm run build:extension`) |
| `phone/` | The form engine for the phone apps (built by `scripts/build-phone.mjs`, `npm run build:phone`), and the made-up school people can watch it fill in (`phone/demo/`) |
| `deploy/agent37/` | Production deploy: `deploy.sh`, `Dockerfile`, `cron.mjs` (hits `/api/worker` every 60s), `front.mjs`, `start.sh`, `healthy.sh` (is a server up, and does it stay up), `clean-key.sh` and `try-key.sh` (a new Supabase key without what was pasted along with it, and does it work), `env.example` (every setting's name) |
| `deploy/cloudflare/` | `worker.js`: forwards tryivyward.com to the Agent37 instance with the visitor's domain and country |
| `.github/workflows/` | `ci.yml` (types, lint, tests on every push and pull request), `deploy-agent37.yml` (deploys once `ci.yml` has passed on `main`), `fetch-registries.yml`, `load-funding.yml` (the funding catalog into Supabase), `refresh-funding.yml` (its quarterly re-collection), `apply-seed.yml` (where ~500 schools' applications start), `facebook-video.yml` (posts one video to the Facebook Page), `watch.yml` (asks the website every fifteen minutes whether it's well, and opens an issue when it isn't) |
| `scripts/` | Extension build and packing, institution registry loaders (`hed/`), the funding catalog's collectors (`funding/`, runbook in its README), `apply-seed/`, `restore-check.sql` (a restored backup against the live database) |
| `data/funding/` | The collected funding records, one gzipped JSON-lines file per source, with the manifest, rejects and Claude's reviews |
| `evals/` | The agents' eval baseline (`baseline.json`); how to add a case is in its README |
| `tests/` | Vitest: unit tests plus browser end-to-end tests of the runner (`engine-e2e.test.ts`) |
| `docs/` | This map, `GMAIL_PUSH.md` (setting up Gmail push), `security/` (the November audit and what has changed since and the incident response plan) |
| `marketing/` | Social post scripts and copies (`social/`), the Facebook runbook and videos (`facebook/`) |

## Request flow

1. A page or API route under `src/app/` handles the request. Signed-in pages are in `src/app/(app)/`.
2. Work that takes time is queued as a job (`lib/queue.ts` → `jobs` table).
3. `deploy/agent37/cron.mjs` calls `/api/worker` every minute; `lib/jobs.ts` claims due jobs (5 a minute, the nearest
   closing date first: `0061_nearest_date_first.sql`) and runs the handler from `src/agents/index.ts`. When more are due, the worker starts up to `WORKER_FANOUT` extra drains
   (`/api/worker/drain`). Morning digests and reminders are `mail` jobs with their own drain
   (`/api/worker/drain?only=mail`, `lib/mail-batch.ts`): 100 a call, 3 sent at a time. No AI writes them, so they keep
   going while AI is paused; everything else waits. While the AI provider refuses calls (`aiDown()`), only
   work with no model in it is claimed from the general queue (`lib/free-work.ts`), ten a minute by the worker itself, and a
   job it refused goes back where it was, so nobody loses their place. The Monday reports are `report` jobs (`?only=report`): a model
   writes them, for people with an application in progress or here in the last 14 days (`lib/weekly-recipients.ts`).
   Gmail is read every 5
   minutes for applicants a school or sponsor may write to soon, hourly for the rest (`lib/inbox-cadence.ts`), or
   as mail arrives once Gmail push is set up (`lib/gmail-push.ts`, `docs/GMAIL_PUSH.md`).
4. Agents call the model through `lib/llm.ts` (metered into `agent_runs`, budget-checked by `lib/budget.ts`) and record
   what they did in `events` (`lib/events.ts`, append-only).
5. Every agent action passes `lib/guard.ts` → `lib/policy.ts` (the autonomy dial).
6. The worker's recurring passes (retention, learning, prices, the library, IndexNow, funding rechecks, the move, re-key,
   pay nudges, WhatsApp, the calendar ask, papers with no job, creator pay, the AI credit warning) each run once per period on the first
   call at or after their time, so a missed call doesn't skip a day (`lib/worker-schedule.ts`). The worker's routes
   answer only to `CRON_SECRET` (`lib/cron-auth.ts`), and `lib/kick.ts` starts the portal worker or an extra drain at
   the app's own address, never the request's host.

## Agents (`src/agents/`)

| File | Job |
|---|---|
| `index.ts` | Maps `"<agent>.<task>"` to handlers |
| `intake.ts` | Reads uploaded documents into the profile |
| `interviewer.ts` | The profile interview; asks the questions portals raised |
| `curator.ts` | Keeps one clean profile from many sources |
| `recon.ts` | Finds and researches programs, builds the shortlist, scholarships |
| `writer.ts` | Essays: the strategist (the school's own question first), a few questions to the applicant, the writer, the red team, and back to the writer or the applicant |
| `closer.ts` | The emails to referees (`reference_requests`, no model: `lib/referees.ts`); a letter asking for the fee to be waived, only where the school's own rules let somebody like them ask (`lib/fee-waiver.ts`); funding after admission |
| `runner.ts` | The cloud runner job: finds the portal, creates the account, fills, uploads, submits |
| `learning.ts` | Learns from edits and outcomes (per applicant and shared lessons) |
| `system.ts` | Smoke test and housekeeping tasks |
| `admission.ts` | Confirms an admission: looks for the school's email, or reads the letter the applicant uploads |
| `advisor.ts` | Advice on where to apply; asks about the US visa suspension |
| `library.ts` | Grows the program library: the day's searches, finding and checking programs |
| `whatsapp.ts` | WhatsApp work too slow for the webhook: replies, files sent in the chat, setup, templates, follow-ups, signing |
| `planner.ts` | After an admission: the offer's facts, the move plan (started on acceptance, refreshed daily), admit scholarships, drafts (decline, deferral, deposit waiver, letter of continued interest), packing list, proof of funds, career head start |
| `sponsor.ts` | Funding requests to an employer or former boss: who to ask, one draft per person, one follow-up |
| `visa.ts` | The visa track: where to apply, fees, documents, the form answered from the profile; reads a refusal or a grant |
| `travel.ts` | Flights, first nights, cars and the daily fare watch (Monid, booking-site links as the fallback); `buildTrip()` makes a Jinko payment link when the applicant chooses one |
| `city.ts` | The city guide and the weekly events picks (`rankForThem()` puts their field first) |
| `practice.ts` | Prepares a mock visa or admissions interview |
| `funding.ts` (matching: `lib/funding-catalog.ts`, `lib/funding-match.ts`, `lib/award-search.ts`) | One student's scholarships from the catalogue, with no model (`funding.awards`): `recon.scholarships` searches the web, and is paid for, only when that finds fewer than 12 they could win, at most once a month. The funding catalog's quarterly recheck (`funding.sweep` daily, `funding.recheck` per record): unchanged pages cost nothing, changed ones are re-read by Haiku, big changes checked by Opus; helpers in `lib/funding-check.ts`; allowance in `lib/budget` |

## After an admission (`0041_after_admission.sql`)

From the first decision to the first weeks in the new city. Everything here runs on its own (`lib/move-sweep.ts`
queues the planner each day), and every email, booking and offer reply waits for the applicant.

| File | Role |
|---|---|
| `lib/decision-watch.ts`, `lib/decision-watch-server.ts` | When a decision is likely, by level; asks "heard back?" at most every three weeks, by WhatsApp with taps or on the dashboard |
| `lib/acceptance.ts` | Accept, decline and undo an offer (`applications.accepted_at`, `accept_source`); `startMove()` queues the planner |
| `lib/offers.ts`, `lib/move-view.ts` | The offer comparison: net cost a year after aid (only once the tuition and the living costs are both known), reply dates, the funding gap (`fundingGap()`) |
| `lib/destinations.ts` | Per country: the school's visa document, official visa, work and fee pages, the money the visa asks to see for living costs (London and Quebec have their own), and a planning buffer for the visa's wait and processing time. `VISA_FACTS_CHECKED` is when they were last read |
| `lib/move-plan.ts` | The plan: four tracks (funding and fees, visa, travel and housing, settling in) worked back from the first day; who does each task, by when, what is late, each task's button (`cta`), and a status sentence. The visa runs on its own clock: the decision by the best time to book the flight, worked back by the published processing time and wait (`weeksOf()`), with a "tight" or "late" risk. Once they've applied, the decision is counted from that day (`days`), and when it's behind, the flight becomes a changeable fare. Money that has to sit in the account first (`held`, 28 days for the UK) is due before that, and applying waits for it. A task's `theirs` says the day is the school's own and not ours. Until the first day of class is known, everything is worked back from a usual one (`guessed`), and the page asks for it. Pure, tested, and rehearsed a day at a time with made-up students for eleven countries (`tests/move-rehearsal.test.ts`) |
| `lib/ahead.ts`, `lib/ahead-data.ts` | The same visa and money from the moment a student has picked a country, before any offer: when to start, counted back from when courses there usually begin, for the countries of their applications (or the ones on their list). Dates are only ever "early June", each official page is given once, and someone whose nationality gets no new US visa is told that instead. Shown under the road on `/journey` (`components/home/ahead.tsx`), linked from an application's details, one line on a quiet day at home, and `journey` in the apps. Gone once an admission is confirmed: the move plan has the school's own dates. Pure, tested |
| `lib/move-money.ts` | The Money tab: the first year's cost and who covers it, what's due when (deposit, housing, the visa's fees, the flight, tuition, living costs), proof of funds. Pure, tested |
| `lib/move-feed.ts` | "What your agents did": the move agents' events as plain lines with a time. Pure, tested |
| `lib/move-ui.ts` | The tab each track lives in, due-date labels, and where each of the four tracks stands, as the home page shows it (`trackTiles()`) |
| `lib/move-data.ts`, `lib/move-types.ts` | `loadMove()` reads everything the plan needs for one applicant |
| `lib/sponsors.ts` | Sponsor contacts (`sponsor_contacts`) and their status |
| `lib/monid.ts`, `lib/monid-agent.ts` | Monid (`MONID_API_KEY`): run a provider's endpoint, poll, inspect its input schema, cache. `callTool()` lets the model fill the input from the schema; bookings run in sensitive mode (no cache, no logged input, `scrubPersonal()` on the answer) |
| `lib/travel-links.ts` | Search links for flights, stays, cars and events when Monid is off |
| `lib/scam.ts`, `lib/scam-server.ts` | Scam signals; the manual check and the opt-in inbox pass (`profiles.scam_shield`) |
| `lib/journey-steps.ts` | The visa, fee, travel and arrival steps by country, with official links |
| `lib/move-sweep.ts` | Queues the daily pass (on the mail queue, so reminders keep going while the AI is paused) and the 45-day reminder to check the visa facts |
| `lib/practice.ts` | Mock interview turns (`practice_turns`) |
| `lib/move-calendar.ts` | The move's dates on the applicant's calendar (through `followups`): a deadline when the school gave the day, "Your plan" when the plan worked it out |
| `lib/whatsapp-after.ts` | The WhatsApp nudges after an admission (reply due, late step, fare drop, a sponsor replied) |
| `lib/drafts.ts`, `lib/markdown-safe.ts` | Draft helpers; model-written markdown rendered without raw HTML or unsafe links |
| `lib/move-switch-rules.ts`, `lib/move-switches.ts`, `app/admin/move-switches.tsx` | Operator switches to turn each part off |
| `app/(app)/move/page.tsx` | The Your move page. Before an offer is accepted: the offers side by side (`components/move/offer-compare.tsx`) and the plan for the one that costs least. After: the new city with the days to the first class, a ticket with the dates that matter (`ticket.tsx`), the question for the first day of class while nobody knows it (`start-day.tsx`), any school still waiting for an answer (`offer-line.tsx`), then tabs (`move-tabs.tsx`, synced to the address's hash so `/move#travel` links keep working): Overview (`this-week.tsx`, `agents-feed.tsx`, `road.tsx`), Money (`money.tsx`, `sponsors.tsx`), Visa, Travel (`travel.tsx`: Book on each flight asks (a) or (b)), Settling in, City; the scam check and the family link below (`tools.tsx`) |
| `app/(app)/practice/`, `components/move/practice-chat.tsx` | The mock interview |
| `app/p/[token]/page.tsx` | The page an applicant shares with family (`progress_links`): where they're going, the days left and the steps done; no emails, documents or amounts; not indexed |
| `app/api/move`, `app/api/sponsors`, `app/api/scam-check`, `app/api/practice`, `app/api/admin/move` | Their API routes |

The move's agents (planner, sponsor, visa, travel, city, practice, scam; `isMoveAgent()` in `lib/pricing.ts`) spend
from their own monthly allowance (`MOVE_MONTHLY_USD` in `lib/credit-rules.ts`, checked in `lib/budget.ts`), not the
applicant's credits. A sponsor's first email and a deposit waiver cost
a credit, like a funding request (`FUNDING_PURPOSES` in `lib/billing.ts`). Passport numbers and card details are never
stored: the booking form sends them straight to the provider.

## The portal runner (submitting applications)

The part most fixes touch. Read in this order:

| File | Role |
|---|---|
| `agents/runner.ts` | The job: opens the browser, builds the fill sheet, runs the engine, saves state, hands off to Chrome, records outcomes. Its parts: `lib/runner-state.ts` (what is saved between runs, runs a day, the note to staff), `lib/runner-mail.ts` (codes, verification and reset links, emailed logins), `lib/runner-deps.ts` (what the engine may ask the server for), `lib/runner-after.ts` (marked submitted, or handed to Chrome). Saves where each run stopped: `runner_state.debug` (labels, no values) and a screenshot at `documents/<user>/runner-debug/<application>.jpg` |
| `lib/cloud-engine.ts` | The brain: `runEngine()` takes a page at a time (login, sign-up, verification, form, captcha, payment, confirmation) and picks the next act; the `engine-*` files below do it. Sign-up (with an emailed code first, too), sign-in, password reset and change, navigator and screen-reading fallbacks, dead-end and bot-wall handling, the last check before Submit |
| `lib/engine-types.ts` | The engine's shapes: a page as read, what is remembered between pages, how a run can end |
| `lib/engine-words.ts` | What the words on a page mean: which kind of page, which button, what a refusal says. Pure, so a new rule starts here with a test |
| `lib/engine-acts.ts` | Reading the page in the browser and the single acts on it: look, find, click, type |
| `lib/engine-fill.ts` | Putting the answers on the page (text, lists, dates, tick boxes, files) and checking what it then shows. A form drawn again after an answer (PeopleSoft, .NET) is waited for, and its questions found again by name |
| `lib/engine-look.ts` | Steps chosen from a screenshot when the page can't be read as text, and the check before anything is submitted |
| `lib/engine-nav.ts` | Getting to the application: the way in, an emailed code, a forgotten password, what to do when stuck |
| `lib/runner-dom.ts` | Injected into every portal page: reads fields and buttons (including inside shadow DOM and Salesforce components), applies fills, picks options; says whether the page is a bot check waiting to be answered, a page to pay on, or a real "submitted" |
| `lib/engine-page.ts` | The small browser interface the engine uses (Playwright in the cloud, the extension in Chrome) |
| `lib/fillsheet.ts` | Every answer a portal may ask, built from the applicant's profile; label → key rules |
| `lib/visa-need.ts` | "Do you need a visa?": yes or no only when it's certain, by country code; otherwise the applicant is asked |
| `lib/runner-map.ts` | Maps a page's fields to fill-sheet keys (rules first, the model picks keys, never values) |
| `lib/runner.ts` | Model-backed field mapping and decisions for fields the rules don't cover |
| `lib/runner-guard.ts` | Stops a run that keeps failing on the same page; rechecks back off; after three runs in a day a run gets a smaller budget (`leanRun()`) |
| `lib/requeue.ts` | When a stopped application restarts by itself (profile change, Gmail connected, sweeps, left "running" with no job); "Pause all" takes waiting work out of the queue with a note on it, and "Resume" puts back exactly that, where it was in line |
| `lib/vault.ts` | Portal logins the agents create: generated passwords, encrypted, given only to the site they were made for |
| `lib/site-trust.ts`, `lib/school-sites.ts` | Whose site an address is (shared hosting, systems only schools can use), and which sites are this application's school's |
| `lib/verify-mail.ts` | Finds codes, links and emailed logins in a school's email; checks the email came from the portal |
| `lib/browser.ts`, `lib/live.ts`, `lib/live-rules.ts` | Cloud browsers and the live view, which closes at a payment page and never takes a card number |
| `lib/never-fill.ts`, `lib/net-guard.ts` | Fields never typed into; addresses the browser may never reach |
| `lib/portal-url.ts`, `lib/apply-crawl.ts` | Finding the real application site |
| `lib/portal-check.ts` | Is this link really where this applicant's application starts (not a look-alike page, not one meant for another level or local students) |
| `lib/portal-platforms.ts` | A short playbook per common application system, given to the navigator; account URLs per system |
| `lib/password-policy.ts` | A school's password rules, read from its sign-up page or error, so the generated password is accepted |
| `lib/profile-answers.ts`, `lib/question-filter.ts` | Whether the profile already answers a form's question before it goes to the applicant; questions never put to them (security answers, placeholders) |
| `lib/net-errors.ts` | The reason a site's server gave for refusing a save, when the page hides it |
| `lib/upload-limits.ts`, `lib/file-fit.ts`, `lib/doc-pdf.ts`, `lib/pdf.ts` | What an upload box takes; a document made to fit it (photo to JPG, Word to PDF); essays as text PDFs |
| `lib/labels.ts` | Label clean-up (bundled into the extension) |
| `lib/same-answer.ts` | Which choice on a school's list is the applicant's answer. The answer itself or nothing: Niger is never Nigeria. What isn't there goes to the agent, then to the applicant. It also turns down a look-alike the agent picks |
| `lib/country-codes.ts` | Every country by its codes, its names in about 24 languages and its people ("Nigerian"), and languages by name |
| `lib/portal-progress.ts` | What the applicant sees of a run: milestones (in words of their own for the phone apps) and one plain sentence |
| `lib/plain-note.ts` | The agents' notes in the app's words ("the school's site", not "the portal"), changed where a person reads them |
| `lib/stops.ts`, `lib/restart.ts` | Every way agent work stops, sorted by what restarts it; the operator's restart buttons (with a dry run) |
| `lib/chrome-first.ts`, `lib/extension-paired.ts` | Schools whose site only opens in the applicant's own Chrome: asked for before the cloud tries; whether their extension is connected |
| `lib/form-basics.ts`, `api/profile/basics` | The few details every form asks for first, collected before signing. Also how old someone must be (16) and what makes a birthday wrong |
| `lib/system-deadlines.ts` | Closing dates set by an application system (UCAS) rather than the university |
| `lib/school-memory.ts`, `lib/lessons.ts` | What the agents learned about each school and in general; a link or address one applicant brought is passed on only when it's the school's own |
| `app/api/runner/*` | Endpoints the Chrome extension calls (tasks, engine, map, check; `panel` for questions, run history, corrections, tab facts and status checks) |
| `extension/` | The Chrome extension that runs the same engine in the applicant's browser (see below) |
| `app/(app)/applications/[id]/run-history.tsx` | Portal history on the application page: pages filled (labels), pictures, status checks |

## Every portal's own style

Schools buy their forms from dozens of companies, so nothing here knows one school's page. A page is read the way a
person reads it; what the rules can't settle goes to the model, then to a numbered screenshot, then to one tap by the
applicant with the answer ready.

| File | Role |
|---|---|
| `lib/runner-controls.ts` | The part of the page reader that knows controls: finds what a person would take for a question and its answer box, whatever it's built from. Injected into the page as text, so no backticks and no `${` inside |
| `lib/engine-controls.ts` | Working the controls that aren't plain boxes: lists that open when pressed, boxes that search as you type, calendars, a date in three parts, phone numbers with a country beside them. Never leaves a wrong answer: one that didn't take is cleared and said |
| `lib/other-languages.ts` | What buttons and pages mean in about twenty languages, and where a site's English version is |
| `lib/dial-codes.ts` | Every country's calling code |
| `scripts/dom-helper.mjs` | Joins the page reader's parts into the one script the extension and the phone apps inject |

## The phone apps

The iPhone app has its own repository; what it reads and sends is in `docs/APP_API.md`. The server's side:

| File | Role |
|---|---|
| `app/api/app/v1/*` | The app's own routes: one answer per screen (GET), and the few things only an app sends (sign-in, alerts, purchases, a programme they found). Everything else it changes goes through the website's routes |
| `lib/bearer.ts`, `lib/supabase/server.ts` | The app sends the same Supabase session as `Authorization: Bearer`; only something shaped like a session token counts, never the extension's keys |
| `lib/app/` | The answers: `home.ts`, `applications.ts`, `explore.ts`, `inbox.ts`, `move.ts`, `you.ts`, `start.ts`; `decide.ts` (each question the agents ask, in words, and what it needs back); `http.ts` (reads, with an empty 304 when nothing changed), `write.ts`, `answers.ts` (what a form is filled from, in words), `agent-lines.ts` (what the agents are doing this minute), `looks.ts` (each school's landmark and colour), `connect.ts` (Gmail and Calendar from the app), `shared.ts` |
| `lib/app/contract.ts`, `scripts/app-models.mjs`, `tests/app-samples.ts` | The shape of every answer, written out as the app's own Swift types, and made-up answers the app's previews and tests run on. Change a view, run both, and the app won't build until it handles the change |
| `lib/phone.ts` | A form that needs the applicant's own device: the app on their phone by default, Chrome when they have no app, the site refuses phones, or they chose it (`ownBrowser()`) |
| `phone/src/` | The third home of the form engine: `phone-page.ts` (the page, driven through the app), `hands.ts` (the only code that runs in the school's page), `run.ts` (one run), `main.ts` (the calls between app and engine), `mask.ts` (private numbers never leave the phone) |
| `lib/push.ts`, `lib/push-rules.ts`, `lib/fcm.ts` | Alerts, and the card that follows a form (the Lock Screen on iPhone, the notification shade on Android), sent once a minute from the notices we already raise; which go, how they're worded and when they wait for the morning. Apple's way in is in `push.ts`, Google's in `fcm.ts`; an Android phone without Google's services asks `api/app/v1/alerts` itself |
| `lib/apple-keys.ts`, `lib/apple-account.ts`, `lib/apple-store.ts` | Signed notes to and from Apple; Sign in with Apple, given back when an account is deleted; credits and Pro bought in the app, refunds and renewals (`app/api/billing/apple`) |
| `lib/google-keys.ts`, `lib/google-store.ts` | Passes for Google's own services, from one service account; credits and Pro bought through Google Play: each purchase is looked up with Google before anything is granted, refunds and renewals come to `app/api/billing/google` |
| `lib/show-account.ts` | The account the stores' reviewers sign in with (`APP_REVIEW_EMAIL`): nothing it does reaches a real school |
| `lib/left-out.ts`, `lib/kept-away.ts` | Universities that asked us to keep our agents off their site (`LEFT_OUT_SITES`); the one check before any agent opens a school's site for an application, in the cloud, in the live browser, on a phone or in Chrome, and what the applicant is told instead |
| `lib/store-purchases.ts` | What both stores share: whose purchase it is, granting it once, taking it back on a refund |
| `lib/connected.ts` | What follows once Gmail or Calendar is connected, for the website and the app alike |
| `lib/app-store.ts`, `app/(app)/get-app/`, `app/api/public/android-app/` | Where the website offers the app first, once `APP_STORE_URL` or `PLAY_STORE_URL` is set; the note that lets our links open in the Android app (`/.well-known/assetlinks.json`, once `ANDROID_CERTS` is set) |
| `app/api/auth/email-code/route.ts` | Signing in with an emailed code; Apple's reviewer signs in with a password (`APP_REVIEW_EMAIL`) |
| `0059_phone_apps.sql` | Installs and their alert addresses, live cards, store purchases, Apple's sign-in keys, alert choices, the yes to AI reading their details |

## The Chrome extension (`extension/`)

| File | Role |
|---|---|
| `manifest.json` | MV3 manifest; its `version` is also what the site offers as the latest (`lib/extension.ts`) |
| `extension/src/background.ts` | The worker: picks up applications sent to Chrome (several at once, each in a background tab in the purple "Ivyward" tab group), runs the engine, and handles everything that waits for the applicant: page approval, the review before submit, bot checks, payment, password-manager sign-in, a step onto a site that isn't the portal. Also take over / hand back (learns corrections), weekly read-only status checks, reading facts from a tab |
| `extension/src/chrome-page.ts` | The engine's page interface for a Chrome tab; small pictures for the review (`captureSmall`) |
| `sidepanel.html`, `sidepanel.js` | The side panel: what's waiting for you, runs with Pause / Take over / Hand back / Stop, every answer by page, school questions, the queue, facts from a tab, settings |
| `popup.html`, `popup.js` | Toolbar popup: connect, queue, open the side panel, update notice |
| `bridge.js` | Lets tryivyward.com talk to the extension (pair, run now) |
| `dom-helper.js`, `background.js` | Built files (`npm run build:extension`): don't edit |

The engine hooks the extension uses: `onFilled` (each answer put in), `beforeNext` (hold before the next page),
`signInYourself` (the applicant signs in), and `canSubmit` (where the review happens).

## AI, cost and health

| File | Role |
|---|---|
| `lib/llm.ts` | Model calls with structured output, retries, cost recording, enum repair |
| `lib/research.ts` | Web research with Claude's search and fetch tools, in short requests: at most four looks each, and the next starts from the notes of the last, only for what's still missing |
| `lib/pricing.ts` | Per-token prices and `costOf()` |
| `lib/budget.ts` | Monthly AI allowance per user (`budgetFor()` is shared with the admin) |
| `lib/extension.ts` | The latest extension version and `olderThan()` for update notices |
| `lib/runs.ts` | Reads every `agent_runs` row (pages past Supabase's 1,000-row limit) |
| `lib/free-work.ts` | The jobs that go on while the AI is stopped, because they call no model |
| `lib/ai-health.ts` | Circuit breaker when the provider account fails; `ensureAiWorks()` test call before work resumes; `aiStatus()` is what the app tells people while it's down; `resting()` is the answer to someone asking the AI for something right then |
| `lib/answer-reports.ts` | "Report this answer", on the website and in the apps: the reasons, and how the operator's page reads them. `app/api/answers/report` keeps each one as an event |
| `lib/credit.ts` | How long a top-up of the AI account lasts, for the "running low" warning |
| `lib/model-evals.ts` | The model part of the evals (`/admin/evals`): the same questions through each model, with a score |
| `lib/worker-schedule.ts` (`workerAlive()`), `app/api/health` | For an outside monitor: 200 when the database answers and the every-minute worker is running, 503 when either isn't |
| `lib/caught.ts`, `lib/pass-failures.ts` | `counted()` does the same without the email for steps inside someone's work (payments, sending, signing, form filling). A scheduled pass in `api/worker` that fails is logged by name, counted per hour in `task_failures` (`0045_task_failures.sql`) and shown on Agents and system; the operator gets one email per pass a day |

## Email and calendar

| File | Role |
|---|---|
| `lib/gmail.ts` | The applicant's Gmail through Composio (connect, read, send); `GMAIL_READ=0` drops the read scope |
| `app/api/mail/*` | Gmail connect and callback |
| `lib/inbox.ts`, `lib/mail-text.ts` | Reads school emails and classifies them; an email as readable plain text |
| `lib/inbox-cadence.ts`, `lib/gmail-push.ts`, `lib/gmail-push-rules.ts` | How often each inbox is read; Gmail push (Pub/Sub) with polling as the fallback (`docs/GMAIL_PUSH.md`, `0044_gmail_push.sql`) |
| `lib/reply-notice.ts` | What the bell and the phone say when a school has written: who, never what. Pure, tested |
| `lib/doc-facts.ts` | What was read in a document, as short lines for its page: the degree, the average, the dates |
| `lib/followups.ts` | What a school email asks for: dates on the calendar, and forms the agents fill in once the applicant has said yes (`fill_form` in `approvals`). An email they paste or share while the agents can't read it is kept, and read by the `system.pasted` job as soon as they can (`readPasted`) |
| `lib/school-ask.ts` | What a school asked for in an email, while it still waits for the applicant: one rule for the website and the phone apps |
| `lib/mail-trust.ts` | Did this email come from who it says: shared mail services, and what Google confirmed about the sender |
| `lib/outbox.ts`, `lib/mime.ts` | Outgoing mail: the agents' drafts wait for the applicant's yes (one notice per application), then an undo window |
| `lib/mailer.ts`, `lib/ses.ts` | Ivyward's own email through up to four providers (Unosend, Resend, Brevo, SES), the next tried when one refuses |
| `lib/email-layout.ts`, `lib/digest.ts`, `lib/weekly.ts`, `lib/activity.ts`, `lib/email-journey.ts`, `lib/mail-batch.ts` | The morning digest and Monday email: layout, the activity lines, the journey strip, sending in batches. An event shows in the feed or the digest only if `LABELS` in `lib/activity.ts` has words for it; while the AI is down the digest says the agents are paused |
| `lib/notify.ts` | A notice to the applicant, once (keyed), with email only when asked for |
| `lib/names.ts` | What to call someone, and their given and family names, worked out from a full name written in any country's order; says nothing when it can't tell |
| `lib/alerts.ts`, `lib/redact.ts`, `lib/operator.ts` | The operator's alert emails (one per kind of failure an hour), with personal details taken out; where they go (`ADMIN_ALERT_EMAIL`, or the first staff account) |
| `lib/gcal.ts`, `lib/calendar.ts` | Calendar invites |
| `lib/calendar-sync.ts`, `lib/calendar-plan.ts` | Keeps a connected Google Calendar in step: deadlines and the dates schools emailed about, with reminders |

## Billing and plans

Everything is paid in credits: 25 welcome credits for every account; in Africa a pack (₦10,000 or the local
equivalent) gives 60 credits for 30 days; elsewhere Pro ($20 a month) gives 160 a month. An application uses 10, a check
or a funding request 1.

| File | Role |
|---|---|
| `lib/credit-prices.ts` | The price list in credits (pure; the pricing page, the app and the agents read it) |
| `lib/wallet.ts` | The credit ledger (`0034`): balance, grants, an application's credits set aside and spent, each charge tied to one thing so a retry can't charge twice |
| `lib/credit-rules.ts`, `lib/budget.ts` | Tiers (paid, staff, locked) and the monthly AI backstops; `gate()` before any model call |
| `lib/credit-policy.ts`, `lib/nudge-rules.ts`, `lib/nudge.ts` | Who gets AI credit first and how engaged free applicants are asked to pay; edited from the console (stored in `billing_settings`) |
| `lib/free-tier.ts`, `lib/drop.ts` | What a locked account gets with no model call; an unpaid shortlist spread over mornings (3 programmes a day) |
| `lib/plans.ts`, `lib/geo-pricing.ts`, `lib/fx.ts` | Plans and limits; price by country (`lib/home-page.ts` turns it into the homepage's cards); African pack prices from the monthly exchange rate |
| `lib/billing.ts`, `lib/bachs.ts`, `app/api/billing/*` | Payments through Bachs (naira, cedis, shillings, CFA francs, dollars): checkout, webhook, manage |
| `lib/limits.ts`, `lib/referrals.ts` | Checked before work is queued; invite credits |
| `app/(app)/credits`, `app/(app)/unlock` | The wallet page and the page that starts the agents |

## Profile and data

`lib/profile.ts` (the profile object), `lib/profile-store.ts` (safe concurrent updates), `lib/profile-chapters.ts`,
`lib/details-schema.ts`, `lib/portal-fields.ts`, `lib/portal-questions.ts`, `lib/doc-kinds.ts`, `lib/upload-client.ts`,
`lib/supabase/` (server, browser and admin clients), `lib/crypto.ts` (encryption at rest: v1, or v2 with a key per
job and the key named in each secret once `TOKEN_ENCRYPTION_V2=on`; changing the key with `TOKEN_ENCRYPTION_KEY_OLD`),
`lib/rekey.ts` (the daily re-key pass; it also saves each portal login's security answers, `0047_login_answers.sql`).

Questions and documents:

| File | Role |
|---|---|
| `lib/cards.ts`, `lib/card-answer.ts`, `lib/detail-answers.ts`, `lib/ask.ts` | Questions with a fixed form asked as cards (chat panel and profile) and saved straight to the profile with no AI call; the right control for each question |
| `lib/profile-questions.ts`, `api/profile/answers`, `components/profile/answer-line.tsx`, `lib/study-choices.ts` | The profile's own questions, answered by hand where they stand: one for every gap `lib/profile.ts` finds and for the lines beside them. No AI call, so a profile can be finished while the agents are paused; the phone apps ask the same ones (`questionsOf` in `lib/app/you.ts`); the degrees and start dates to pick from |
| `lib/sharpen.ts`, `lib/open-scholarships.ts` | "Sharpen your matches": the few facts that decide which programmes and scholarships fit; the big scholarships a citizenship opens. `passportHint` says what picking a popular place to study means before it's saved |
| `lib/level-check.ts` | Someone who asked for an undergraduate place but already holds a degree: what to ask them (in the best-matches email). It never changes the level for them |
| `lib/doc-checklist.ts`, `lib/doc-data.ts` | The documents one application needs, which the applicant has, and a way through for the rest; whether a paper has been read, is being read, or waits for the agents (`docState`) |
| `lib/readable-file.ts`, `lib/upload-client.ts` | Which files the agents can read, checked before and after upload |
| `lib/document-register.ts` | Routes an uploaded proof to the agent that reads it (a visa decision to the visa agent, the rest to the planner); once an hour, puts a paper that's waiting with no job to read it back in line (`sweepUnread`) |
| `lib/tailored-cv.ts`, `lib/cv-check.ts` | A CV for one programme from the applicant's own facts; every number and organisation in it must already be in them |

## Applications and writing

| File | Role |
|---|---|
| `lib/app-state.ts`, `lib/app-plan.ts` | The application statuses and allowed moves (the database trigger is the source of truth); one application's remaining steps and who does each |
| `lib/prepare.ts`, `lib/writing.ts`, `lib/levels.ts` | Starting an application (strategist, then drafts); word limits, clichés and holes in a draft; how admissions and funding work at each level |
| `lib/essay-questions.ts` | The rules for asking before an essay is written: which questions are worth sending, how long an essay waits, what a check means (true, and strong), taking a line out, and whose question the essay answers (this year's, last year's, or none published). Pure |
| `lib/essay-ask.ts` | Those questions kept, asked and answered: rows in `portal_questions` with the type `essay`, the draft that waits for them, three starter questions while the agents rest, and closing them once the application is signed |
| `lib/approve-packet.ts`, `lib/attest.ts` | Signing: the attestation over every piece as it stands (website or WhatsApp); refuses a closed round or missing basics |
| `lib/no-essays.ts` | A school that asks for nothing to be written: its application is handed over to sign once its plan is finished. Where the school's pages didn't settle it, the applicant looks first and says so. An hourly pass finds any still waiting |
| `lib/chance.ts`, `lib/chance-words.ts`, `lib/grades.ts`, `lib/selective.ts` | How realistic a programme is for one student: likely, possible or ambitious, with the reason in words, judged on grades, English, tests and money from the school's own rules (no model, worked out again each time). `grades.ts` reads a grade or a grade rule however it's written; `selective.ts` names the schools where meeting the rules isn't enough; `mix` and `balanceLine` keep a list balanced |
| `lib/page-read.ts`, `lib/page-facts.ts`, `lib/page-links.ts`, `lib/still-unknown.ts`, `lib/dates-read.ts` | A school's own pages, read again without a model: English scores, test rule, grades, the closing dates printed, each with its sentence (kept in `school_knowledge`, kind `page_read`). Every week for a programme on somebody's list that closes within 60 days, every month otherwise. A page that prints other dates than ours goes to `library.read_dates`, a small model call on just those lines. `TRUSTED` says whether the answers may fill what a programme's record is missing |
| `lib/school-notes.ts` | What's kept on a programme or an award is there for everybody, so it says what the school says. A sentence about one applicant is left out as the research is saved, read back and shown; how they stand goes on their own application |
| `lib/agent-scores.ts` | One score a week for each agent: of the work it did, how much came out as it should, beside the week before and the last 45 days. Counted from the log with no model; the operator reads it under Agents and system, Agent scores (`app/admin/scores-view.tsx`) |
| `lib/open-door.ts`, `lib/school-account.ts` | The account on a school's site, made by the applicant while their essays are written: when it's asked and under which name (UCAS, GradCAS or the school), the email and password they get, "I've made it", and the half-hourly pass that finds each school's form with no model (`runner.find_form`) |
| `lib/referees.ts`, `lib/referees-data.ts` | The people who write a student's references: how many to name (the school's own number, or what's usual until it's known), when that's asked, and the email that asks them. One email for each person, about every application that takes letters, from a fixed letter and no model; a new school joins the email that's still waiting to be read (`closer.reference_requests`). Nothing goes until the student has read it and pressed send |
| `lib/fee-waiver.ts` | Does a school's own rule give this person a way to have its fee waived: a letter, its own form or payment page, an event, by itself, or none. Decides whether a letter is written, the step on the application and the line under the fee |
| `lib/need-by.ts` | Which school needs an answer and by when: the line under every quick question, what Ivyward AI is told, and the order they're asked in |
| `lib/send-pack.ts`, `lib/sheet-file.ts` | An application sent by the applicant's own hand (`applications/[id]/send`): every answer in the order forms ask for it, from the same sheet the agents fill forms from; and its files, an essay as a PDF or a paper made small enough |
| `lib/signed.ts` | A signed application's essays don't change under the signature: editing one reopens it, and it's signed again |
| `lib/deadline.ts` | The only place that decides which of a programme's dates is the applicant's (open, closed, rolling, not out, unknown). `standing` says how far a date can be trusted before a message states it: the school's own page has it, or only another site does, and whether it's just a scholarship form's. Pure, tested |
| `lib/deadline-check.ts` | The same against the database: is this round closed now, the nightly re-dating (`redate`), reminders for signed applications not in yet (`signedDue`), moving to the next start, the applicant's own date |
| `lib/school-name.ts` | What people call a school ("UNC Chapel Hill", "LSE"), for the phone apps' headings and alerts, no two of a student's schools the same |
| `lib/programme-name.ts` | Programme and school names tidied, and placeholders ("Not stated") refused before they're saved |
| `lib/review-ready.ts`, `lib/instructions.ts` | "Ready for you" when the writers finish, with reminders; what the applicant told the agents about one application, kept as events |
| `lib/decisions.ts`, `lib/admission-rules.ts`, `lib/admission-state.ts` | Recording a school's decision; whether a letter or email backs an admission |
| `lib/decision-words.ts` | The buttons under each question the agents ask, the same on the website and in the app, and the address that opens one question |
| `lib/scholarships.ts`, `lib/scholarship-kind.ts` | Applying for a scholarship as an application whose programme is the award |
| `lib/match-round.ts` | Once a day, with no AI: a shortlist from the checked library for anyone still without one, and for everyone the funding catalog's awards they may apply for (`bestAwards` in `lib/funding-match.ts`: the open pool is read once and matched in memory). A new applicant gets theirs as setup ends (`awardsNow`). The list is mixed: at most four from one funder and five in one country until the rest have had their turn (`varied`). `eligible` in `lib/funding-catalog.ts` is what the record says, with the day the place itself has to be applied for (`placeBy`); `belongs` keeps off a list what only its name gives away (a refugees' fund, another country's award, one course's scholarship, a stay that isn't a degree). Where there's little in the places they chose, up to four that pay for everything elsewhere are added, and say so |
| `lib/best-rules.ts`, `lib/best-matches.ts` | One message about the two programmes and two scholarships to start with (one to compete for and one lower fee that comes with a place, when there is one: `paysOnly`): `mail.best_matches` (payload `campaign`; `dry` returns the picks and sends nothing; `team` for our own accounts only) sends the email, and `matches.sent` carries the picks to the WhatsApp sweep. Never to an address its owner hasn't confirmed, or twice for one campaign |
| `lib/fit.ts`, `lib/match-rules.ts`, `lib/matches.ts`, `lib/kickoff.ts` | Shortlist rules the model can't override, and its fit as a number somebody gave (`fitOf`: nothing, never 0, when it gave none); instant matches from the checked library (no model call); a new applicant's first shortlist jumps the queue |
| `lib/library-targets.ts` | Which searches grow the checked programme list most usefully (`agents/library`) |
| `lib/us-visa-suspension.ts`, `lib/us-hold.ts`, `lib/destination-advice.ts`, `lib/advice-server.ts` | The 2026 US student visa suspension by nationality and what the agents do about it; where an applicant's chances look better than the places they picked |
| `lib/first-submission.ts` | Time from sign-up to the first submission, step by step (the console's measure) |

## The applicant's home (dashboard and chat)

| File | Role |
|---|---|
| `lib/today.ts`, `lib/today-data.ts` | Today's task: the one small thing that moves the applicant closest to a submission (the dashboard leads with it, the morning email names it) |
| `lib/home-screen.ts` | What the home page shows at every stage: before the first application, while the agents search, under way, a quiet day, paused, resting on our side, offers, the move. It decides the one thing the page opens with, the list beside it, the schools as cards (what each one waits for, and how far along five steps it is), and the boxes under them: the agents at work, next dates, what's new. A fit is claimed only from a real score, a date only when a school's page confirms it, and nothing is asked twice. Pure, tested (`tests/home-screen.test.ts`) |
| `lib/home-data.ts` | Reads the facts for it, on top of `lib/app/home.ts` (the same answer the phone apps get) |
| `lib/look-art.ts` | The pictures: each school's landmark and colour, the scenes, the places to study in, the objects beside a task or an update (`thingFor`, `thingAt`), and the stretch of road an applicant is on. The files are in `public/site/home` and are the phone apps' own drawings |
| `lib/waiting.ts` | One list of what's waiting on the applicant, each with one button. `homeTurns()` is the website's, and the number beside Home in the menu is its length; `firstThing()` picks the one the apps open with |
| `lib/who-next.ts` | Whose turn it is on an application (you, the agents, the school), in one line |
| `lib/form-words.ts`, `lib/essay-marks.ts`, `lib/fit-words.ts` | The words on an application's own page: the heading once it's signed and what the applicant has to do on the form, the marks in an essay (what a fact stands behind, what a suggestion is about), how well a programme fits. Pure, tested (`tests/app-pages.test.ts`) |
| `lib/journey-map.ts`, `lib/journey-steps.ts` | The whole journey from profile to first day in school, as a map; the steps after an admission by destination |
| `lib/ask-cards.ts` | The cards under an answer from Ivyward AI in the apps: the applications it's about, or the letter that's waiting |
| `lib/assistant.ts`, `lib/chat-routing.ts` | Ivyward AI's view of the season and the actions it hands to the agents; which model a chat turn goes to |
| `app/(app)/dashboard`, `app/(app)/agents`, `app/(app)/journey` | Home; what the agents are doing now, what goes out soon, what they did in the last day, and the button that pauses them; the whole road from the profile to the first day |
| `components/home/` | Home's parts: the opening in the school's colour (`hero.tsx`), a school as a card (`card.tsx`) in a row that scrolls (`shelf.tsx`), the lists, the agents' box and the road (`parts.tsx`), what's answered on the page itself (`act.tsx`), the weekly report, the map on `/journey` |
| `components/chat/`, `app/(app)/interview/interview.tsx` | Ask Ivyward: the panel that opens from the header, and from the middle tab on a phone (`chat-dock.tsx`), the conversation, the quick questions answered with a tap (`quick-cards.tsx`), and a way to say an answer was wrong (`report-answer.tsx`) |
| `components/ui/` | What every signed-in page is made of: the picture a page opens with (`band.tsx`), its title, sections, empty and notice boxes (`page.tsx`), lists on soft grey (`soft.tsx`, `open-row.tsx`), what opens over a page (`sheet.tsx`), steps in order (`steps.tsx`), buttons, chips, fields and switches, and the shapes shown while a page loads (`skeleton.tsx`) |
| `app/(app)/layout.tsx`, `nav.tsx`, `shell.tsx` | The frame of every signed-in page: the menu with its numbers, the account menu (credits, profile, the agents, school logins, documents, settings), the updates (`components/notifications/bell.tsx`), and on a phone the tabs at the foot. On a page that opens with a picture the header lies over it (`globals.css`, `.app-page`) |
| `components/billing/after-paying.tsx` | What the credits page says after a payment, and that the agents are paused when they are |

## WhatsApp

| File | Role |
|---|---|
| `app/api/whatsapp/webhook/route.ts` | Meta's webhook: the verify check (GET) and every message to Ivyward's number (POST, signed with `WHATSAPP_APP_SECRET`) |
| `app/api/whatsapp/route.ts` | Settings and setup actions: turn on, link a number, Connect, `email_instead` |
| `lib/whatsapp.ts` | The Cloud API client (messages, templates); the number's and the account's ids are defaults here, the token and secrets come from the environment |
| `lib/whatsapp-server.ts` | Linking a number, every incoming message, Ivyward AI's replies, STOP; `whatsappState()` for setup and Settings |
| `lib/whatsapp-onboard.ts`, `lib/whatsapp-flow.ts` | Signing up and setting up in the chat: email code, setup questions as buttons and lists, CV, shortlist, starting an application |
| `lib/whatsapp-rules.ts`, `lib/whatsapp-after.ts` | When Ivyward messages first (one thing, at most one a day, never while they're on the site) and the message templates; the nudges after an admission |
| `lib/whatsapp-sign.ts` | A written application as a PDF with a Sign button that signs that text and no other (`packetMark()`) |
| `lib/setup-steps.ts` | Web setup's screens by number, and the countries where WhatsApp is blocked. The WhatsApp step can be skipped since 23 Dec 2026 |
| `components/whatsapp/link-whatsapp.tsx`, `app/onboarding/wizard.tsx` | Linking a number, and the setup's five screens: what they're applying for, where, the first matches with their papers, WhatsApp, Gmail and the calendar |
| `agents/whatsapp.ts` | Work too slow for the webhook |

## Telegram

| File | Role |
|---|---|
| `lib/telegram-flow.ts` | The bot's conversation: the three questions, their matches, the scholarships a passport opens. Pure |
| `lib/telegram.ts` | Sending and receiving, the row kept per chat (`telegram_people`), and `keepTelegram()`, which the worker runs every hour to point Telegram at the webhook |
| `app/api/telegram/webhook/route.ts` | Every message and tap, checked with the word Telegram sends back in a header |
| `0060_telegram_bot.sql` | `telegram_people`: one row per chat, read and written only by the server |

## Growth, creators and broadcasts

| File | Role |
|---|---|
| `lib/creators.ts`, `lib/creator-terms.ts`, `lib/creator-auth.ts`, `lib/payout-methods.ts` | The creator pilot: links (`/c/<code>`), visits, sign-ups and pay ($0.50 per onboarded student up to $100, $2 per first pack within 60 days, $5 at 25 students, 14-day hold, payouts from $5 in the creator's currency). Tables and the hourly pay pass in `0048`–`0051`; the database's `creator_pay_settings` is what actually prices each sign-up |
| `app/creator/`, `app/api/creator/*`, `app/creator-terms/` | The creator's dashboard (links, sign-ups, videos, payouts), its API and the terms |
| `app/ambassadors/` | The ambassador application form |
| `lib/broadcast.ts`, `lib/broadcast-format.ts`, `lib/broadcast-templates.ts`, `app/api/admin/broadcast` | The operator emailing groups of applicants (count, preview, test, send with the group's count as confirmation), with an opt-out list |
| `lib/deadline-alerts.ts`, `lib/alert-limits.ts`, `app/alerts/` | Monthly scholarship deadline alerts for visitors (double opt-in), with a cap on confirmation emails |
| `lib/share-school.ts`, `lib/share-data.ts`, `lib/share-card.tsx`, `app/s/[id]` | Sharing a programme with the sharer's invite code; the card WhatsApp shows under the link |
| `lib/auth-landing.ts`, `lib/visits.ts`, `components/visit-beacon.tsx` | Crediting the invite and channel on first sign-in; anonymous page visits (`0040_visits.sql`) |
| `components/growth/` | Invite card, alert sign-up, share row, the WhatsApp channel card, the embed code |

## Ivyward in AI assistants (MCP)

| File | Role |
|---|---|
| `app/mcp/route.ts` | The MCP server: streamable HTTP, stateless, no sign-in, JSON-RPC 2.0 over POST; nothing about the caller is stored |
| `lib/mcp-tools.ts` | The read-only tools (programmes, scholarships, deadlines, schools, student-visa steps), each answer linking the official page it was checked on |
| `app/ai/page.tsx` | Public setup page for ChatGPT, Claude's connectors and other clients |
| `public/.well-known/mcp-registry-auth` | Domain proof for the `com.tryivyward` namespace in the MCP registry (public key only) |
| `app/llms.txt`, `app/llms-full.txt` | The site described for AI tools |

## Security and privacy

| File | Role |
|---|---|
| `lib/public-paths.ts`, `src/middleware.ts` | The addresses anyone can open, matched by whole segments; everyone else goes to sign-in |
| `lib/staff.ts` | `requireStaff()`: the one check in front of every `api/admin` route |
| `lib/csp.ts`, `lib/theme-script.ts`, `app/api/csp-report` | The script policy on signed-in pages: reports only until `CSP_ENFORCE=1`; reports are counted on Agents and system as "Scripts the browser rule would block" |
| `lib/unsubscribe.ts`, `app/api/email/news`, `app/api/alerts/unsubscribe` | The stop links in emails: opening one asks, the button or a mail app's one-click request does it |
| `lib/file-copies.ts`, `lib/file-copy-plan.ts`, `scripts/restore-files.mjs` | The second copy of applicants' files: sent once an hour, dropped when a file is deleted (but never many at once), and put back after a loss |
| `deploy/cloudflare/worker.js` | In front of the site: public pages kept at Cloudflare for five minutes, no other site may frame Ivyward |
| `lib/rate-limit.ts`, `lib/link-limits.ts`, `lib/email-typo.ts` | Limits on public endpoints (writes, the matcher, `/mcp` lookups) and on sign-in links sent without Turnstile; a mistyped mail domain caught before the link goes nowhere |
| `lib/retention-rules.ts`, `lib/retention.ts` | How long non-account data is kept (visits 13 months, AI prompts and finished jobs 90 days, leftovers of the live browser a day), applied daily; the privacy page states the same |
| `lib/delete-account.ts` | Deleting an account: end Pro, stop the agents, revoke Gmail and Calendar, remove files, then the sign-in. `app/delete-account` is the public page that says what goes and what stays: change both together |
| `lib/key-age.ts` | Extension keys unused for 60 days stop working |
| `lib/paging.ts` | Reads past Supabase's 1,000-row limit, so no list silently stops at 1,000 |

## Public site, SEO and the school directory

| Path | Role |
|---|---|
| `app/page.tsx`, `app/pricing`, `app/about`… | Marketing pages; `lib/site.ts` holds the shared copy |
| `app/page.tsx` | The homepage: sections in `components/site/home.tsx`, the parts that answer a tap in `home-live.tsx` (search, paperwork list, scholarship calendar, the year in the phone app, WhatsApp questions, signing example, the last form). Prices and the cost answer follow the visitor's country (`lib/home-page.ts` over `lib/geo-pricing.ts`) |
| `app/how-it-works`, `app/after-admission`, `app/pricing`, `app/families` | The other pages in the same look: the chapters with the phone beside them (`components/site/how-live.tsx`), the dated move planner, parts of the move and offer comparison (`after-live.tsx`), the price receipt (`pricing-live.tsx`), the letter and message for families (`families-live.tsx`) |
| `app/countries/`, `lib/country-pages.ts` | Eight study destinations and a page for each: money to show, visa steps, work, staying on, scholarships and universities (facts from `lib/destinations.ts`) |
| `components/site/lists-live.tsx`, `components/site/shell.tsx` | The library lists in the same look (scholarships by month, guides by topic, universities, programmes closing next), the page frame, one scholarship's usual months (`OneCalendar`), and the photo credits (`content/campus-photos.ts`) |
| `components/library/library.tsx` | The frame of every other public page: the coloured band with the title (`Band`), the text with a helper card beside it (`Body`, `Helper`), the short answer, questions, sources, lists of links (`LinkList`), "Read next" and the closing band. `programme-page.tsx` has the programme table, `funding-list.tsx` the awards (both open with 24 entries and a button for the rest: `show-all.tsx`), `local.tsx` and `local-pages.tsx` the translated pages (prices there must match `lib/credit-prices.ts`: a test checks), `components/legal/legal-page.tsx` the privacy policy, terms and support |
| `app/site.css`, `components/site/bits.tsx` | The public site's look, all under the `.site` class, and its shared pieces (the phone, photos, questions, the closing band). The phone appears in at most four places on the whole site. Public pages (`.site.page`) are always light: `dark:` classes do nothing inside them |
| `lib/site-tools.ts`, `lib/site-content.ts`, `lib/start-email.ts` | The sums behind those tools (paperwork, usual scholarship windows, move planner, receipt), what they show from the library, and the email typed on the homepage, kept in the browser until the sign-in page picks it up |
| `public/site/` | The public site's photos, illustrations and app screens |
| `app/features/` | One page per thing the agents do (`lib/features.ts`), each with a coded demo (`components/landing/feature-demo.tsx`) |
| `components/landing/` | Shared public-site pieces: the header, phone menu and footer (`site-chrome.tsx`, `site-links.tsx`, `site-menu.tsx`, `site-nav.ts`, `social-icons.tsx`), the feature pages' tour views (`product-tour.tsx`) and the Gmail, Calendar and Chrome cards (`connect-demos.tsx`) |
| `app/guides`, `app/universities`, `app/scholarships`, `app/glossary`, `app/study-abroad` | The library (`src/content/`, `lib/markdown.ts`, `lib/library-md.ts`) |
| `app/schools/` | Public school directory, one page per institution (`lib/directory.ts`, `lib/institutions.ts`; what each says about applying from abroad, by country: `lib/directory-copy.ts`) |
| `app/programmes/` | Public programme lists by destination, field and kind, from the checked library (`lib/programme-pages.ts`, `lib/programme-data.ts`, public fields only), own sitemap |
| `lib/checked-dates.ts`, `content/checked-dates.json` | Closing dates read on the schools' own pages before the best-matches message of 31 December 2026: in that message they go before the library's row, and a course that has closed or can't be chosen stays out. A day no official page gives is said as likely, and one that's been read goes first. A reading counts for 45 days, and once its day has passed the course has closed |
| `lib/offline.ts` | Official sites that are closed for now (the DAAD's, after its cyberattack of 17 December 2026): their links are switched off with a line saying why, on every screen and both phones, and an award that can't be applied for stays out of the best-matches message. Ends by itself on 15 January 2027 |
| `lib/tuition.ts` | What a stored fee is, a year's or the whole programme's, and how it's said on every screen, list and message. `tuitionFree` knows Germany's public programmes that charge none, so they count as the cheapest and say so |
| `app/deadlines/[month]` | Every application deadline in one month, soonest first |
| `app/match/`, `lib/goal-parse.ts` | The public matcher: plain words ("a master's in finance, in Canada or the UK") to level, fields and regions |
| `app/tools/scholarship-finder`, `app/embed/scholarship-finder`, `lib/scholarship-countries.ts` | An eligibility screen over the scholarship profiles, and the same finder for other sites to embed |
| `lib/faq.ts`, `content/landing-faq.ts`, `lib/meta-text.ts`, `lib/country-title.ts`, `lib/local-seo.ts` | Questions answered first-sentence-first (landing page, FAQPage data, llms.txt); the landing answers behind Google and ChatGPT visits; meta descriptions inside Bing's 25–160 characters |
| `lib/og-card.tsx`, `lib/school-facts.ts` | Share pictures for library pages; US school figures from IPEDS, left out when the survey has none |
| `lib/chrome-store.ts` | The extension's Chrome Web Store listing (`CHROME_STORE_LIVE=0` brings back the manual download) |
| `app/funding/` | Public funding pages: every catalog award open to international students (`/funding/<award>`), by destination (`/funding/in/<country>`), deadlines by month, own sitemap (`lib/funding-public.ts` reads, `lib/funding-pages.ts` words) |
| `app/llms.txt`, `app/robots.ts`, `lib/sitemap-pages.ts`, `app/md/` | AI and search discovery; `lib/indexnow.ts` pings search engines |
| `app/es`, `app/fr`, `app/pt`, `app/ar` | Translated pages |

Wording on the public site: say "application form" (or "online application"), not "portal". "Portal" stays only where it is
the search term people type (llms.txt, structured data keywords) or a school's own name for its system.

## The signed-in app (`src/app/(app)/`)

Every page opens the same way: a school's own picture in its colour (an application, a programme, a scholarship, the move), or
a title with one object beside it, then lists on soft grey. The pieces are in `components/ui/`, the pictures in
`lib/look-art.ts`. Nothing to read is smaller than 14px (numbers on a badge and names under a tab aside), and every page is
made for light and dark.

`dashboard`, `applications` (and `[id]` with its essays, papers and the form, and `[id]/send` to send it by hand), `shortlist` (`[id]` is one programme,
`awards/[id]` one scholarship), `documents`, `profile`, `messages`, `logins`, `reports`, `credits`, `settings` (Gmail,
Chrome, controls), `connect-chrome`, `get-app`, `move` and `practice` (after an admission); `interview` opens the chat. The
cards a list and a page share are in `components/apps/`. The shortlist's Scholarships tab (`?view=scholarships`) lists
matched awards soonest deadline first, and lets the student mark each one (applying, applied, awarded with the amount,
not awarded, not for me: `lib/funding-status.ts`, `api/funding/[id]`). Setting up is `app/onboarding/`;
sign-in is `app/login/` and `app/auth/`.

## Operator console (`src/app/admin/`)

Redesigned 7 Dec 2026: six sections instead of twelve tabs (`sections.ts` holds the map, the home headline, the
quarterly refresh date and what a staff fix may change; tested in `tests/admin-sections.test.ts`).

| Section | Views | Files |
|---|---|---|
| Home | What's broken, what waits on the operator, health tiles, the period at a glance, where people stop, AI sign-ups, latest | `home-view.tsx` |
| People | Everyone, a person's page (journey, applications, funding matched, stopped-on-our-side, message, credits, account), Growth (with setup screen by screen: `lib/setup-funnel.ts`, recorded by `api/onboarding/seen`), Visitors, Creators | `users-view.tsx`, `money-view.tsx` (Growth), `visitors-view.tsx`, `creators-view.tsx` |
| Applications | Stopped (a restart for every reason), where people stop, portal runs | `views.tsx`, `lib/stops.ts`, `lib/restart.ts` |
| Money | Revenue and credits | `money-view.tsx` |
| Funding catalog | Overview, review queue (looks right, fix, reject), sources, rechecks, matches | `funding-view.tsx`, `funding-review.tsx`, `api/admin/funding/review` |
| Agents and system | Health and queue, one weekly score for each agent (`scores-view.tsx`, `lib/agent-scores.ts`), failures (jobs, AI calls and scheduled passes), AI costs, switches (with the AI pause), learning, email and WhatsApp | `system-view.tsx`, `ai-pause.tsx`, `api/admin/ai-pause`, `views.tsx` (learning), `money-view.tsx` (costs) |

`page.tsx` (header, search, section tabs with counts, sub-tabs, the period), `kit.tsx` (panels, tables, bars, number and date wording), `parts.tsx` (health tiles, attention
list, trend stats, boxes), `search-view.tsx` (people, applications, awards), `range.ts` and `range-bar.tsx` (the
period), `data.ts` (`loadAdmin()` and `scope()`: every read pages past the 1,000-row limit; per-account milestones,
activity, sign-ins, documents and credits come from `admin_user_rollup`, `0046_admin_rollup.sql`, one row per
account, with the old row-by-row reads as the fallback; the people list shows 100 a page), `team-toggle.tsx`. Team
accounts are listed in `lib/team.ts`. Staff verdicts on catalog records are saved as `funding_reviews` (reviewer
`staff:<id>`) and put back by the loader after every reload. Preview it with `AM_PREVIEW=1 npm run dev` and
`/admin?all=1`.

## Policy and safety

`lib/policy.ts` and `lib/guard.ts` (the autonomy dial), `lib/dial.ts`, `lib/attest.ts` (what the applicant signs),
`lib/safe-redirect.ts`, `lib/net-guard.ts`, `lib/never-fill.ts`. Database-level floors are in the migrations.

## Tests (`tests/`)

| File | Covers |
|---|---|
| `engine-e2e.test.ts` | The runner against fake portals in a real browser (sign-up, sign-in, Slate, PeopleSoft, Salesforce, uploads…) |
| `runner-guard.test.ts`, `school-id.test.ts`, `issued-login.test.ts` | Runner rules, label mapping, email parsing |
| `research.test.ts`, `free-work.test.ts` | How a research run is shared out into short requests, and that what goes on without the AI calls none |
| `ai-health.test.ts`, `resting.test.ts`, `keep-place.test.ts`, `pricing.test.ts` | Outages, what people are told during one, that nobody loses their place in line, enum repair, cost |
| `answer-report.test.ts`, `delete-account.test.ts` | Reporting an AI answer; deleting an account, and that the public page says the same |
| `home-screen.test.ts` | The website's home page at every stage, the order of what waits and of the cards, and that every picture it can ask for is there |
| `app-words.test.ts` | The sentences the apps' home and inbox say, with real-looking names and subjects |
| `policy.test.ts`, `security.test.ts` | The dial and security guards |
| `db.test.ts` | Database rules, and every column the code reads exists (needs `TEST_DATABASE_URL`) |
| `move-plan.test.ts`, `move-rehearsal.test.ts`, `move-calendar.test.ts`, `after-admission.test.ts`, `move-redesign.test.ts` | The move plan and the visa's clock, the decision watch, offers, WhatsApp after an admission, credits, privacy, the money view, the agents' feed |
| `monid.test.ts`, `scam.test.ts`, `markdown-safe.test.ts` | The Monid client, scam signals, safe markdown |
| `evals.test.ts`, `evals-pages.test.ts` | Real portal questions and saved stop pages; `evals/baseline.json` only moves up |
| `whatsapp*.test.ts`, `setup-steps.test.ts`, `setup-funnel.test.ts` | WhatsApp sign-up, Connect, follow-ups and signing; codes that work once (`whatsapp-safety.test.ts`); setup's screens, and that none of them holds anyone |
| `telegram.test.ts` | The Telegram bot: every path through its questions, what it says, links and their ad, escaping, Telegram's size limits, and that only Telegram is listened to |
| `pause-resume.test.ts` | Pausing and resuming keeps every job and its place in line; papers with nobody reading them |
| `engine-submit.test.ts`, `orphan-runs.test.ts`, `made-up-host.test.ts`, `extension-capture.test.ts`, `plain-note.test.ts` | What counts as submitted, a bot check or a payment page; runs nobody is working on; links to sites that don't exist; the extension's pictures; the notes' wording |
| `funding-*.test.ts` | The funding catalog's rules, rechecks, public pages and the student's statuses |
| `creator-terms.test.ts`, `credit-rules.test.ts`, `bachs.test.ts`, `nudge-rules.test.ts` | Creator pay, credits and backstops, payments, pay nudges |
| `mcp.test.ts`, `public-paths.test.ts`, `middleware-public.test.ts`, `csp.test.ts`, `rate-limit.test.ts`, `redact.test.ts` | The MCP server, public addresses, the script policy, limits, redaction |
| `school-ask.test.ts` | What a school still waits for, whatever came after it, and saying it's done |
| `chance.test.ts`, `grades.test.ts` | Likely, possible or ambitious, the reason, and grades read however they're written |
| `page-facts.test.ts`, `page-read.test.ts` | What a school's page says, read without a model; when a page is due a look; dates that have moved; what a check has to settle |
| `school-account.test.ts` | The account on a school's site: when it's the applicant's to make, what they're given, and what the agents do with it |
| `send-pack.test.ts` | What's ready to copy for an application they send themselves, and who can fetch its files |
| `no-essays.test.ts` | Applications to schools that ask for no essays: handed over, signed, and never before their plan is finished |
| `essay-questions.test.ts`, `essay-flow.test.ts` | Asking before writing: which questions, how long it waits, what a check means, taking lines out; and the whole way from the plan to the signature, with the agents' answers made up |
| `deadline.test.ts`, `form-basics.test.ts`, `programme-name.test.ts`, `payments.test.ts`, `outbox-once.test.ts`, `who-next.test.ts` | The deadline rule, signing basics, names, payments in one step, no email sent twice, whose turn |
| `visa-facts.test.ts` | The visa money is the same in the app and the guides; every country's steps |
| `tuition.test.ts` | A year's fee or the whole programme's; never a year read as a price |
| `agent37-start.test.ts` | Both machines stay up after starting, and the deploy's health check isn't fooled by one that keeps restarting |
| `try-key.test.ts` | The deploy tries a new Supabase key before using it (`deploy/agent37/try-key.sh`) |
| `site-and-sender.test.ts`, `emailed-forms.test.ts`, `ask-before-sending.test.ts` | Whose site and whose email it is; a form from an email waits for a yes and is filled only on the site that was agreed; the agents' emails wait too (`tests/support/memory-db.ts` stands in for the database) |
| `pay-when-sent.test.ts`, `sign-in-and-out.test.ts`, `sign-in-once.test.ts`, `deploy-rules.test.ts`, `who-helped.test.ts` | Credits spent when the school has something, and Pro ended before an account goes; sign-in links that survive being opened and are sent only once, sign-out, European visits; what may deploy; what they sign about AI |
| `shared-links.test.ts`, `visa-need.test.ts`, `live-browser.test.ts` | Which links pass from one applicant to the next; the visa answer on a form; the live browser at a payment page |
| `file-copies.test.ts` | What the hourly sweep sends and drops, and when it refuses to drop anything |
| `kick.test.ts` | Which machine background work runs on, and what happens when the second one is down |
| `cloudflare-worker.test.ts`, `unsubscribe.test.ts`, `staff-and-health.test.ts` | What Cloudflare may keep and who may frame us; stop links that ask first; the staff check in front of every staff route, the health check |
| `form-controls.test.ts`, `portal-styles.test.ts`, `other-languages.test.ts` | The engine on every kind of control, on seven application systems' page styles, and on forms in other languages |
| `phone-engine.test.ts`, `phone-server.test.ts` | A whole form through the phone engine in a real browser; where a form goes (phone first), what the server lets a phone do |
| `app-questions.test.ts` | What the agents ask, in the app's words; what a school's email becomes on the bell and the phone |
| `app-api.test.ts`, `profile-app.test.ts`, `own-programme.test.ts` | Every answer the app reads, against a real database; goals and details; a programme they found themselves |
| `apple.test.ts`, `push.test.ts` | Purchases, refunds, renewals and forged notes; which notices become alerts, their words, quiet hours |
| `profile-questions.test.ts` | Every gap on the profile can be answered by hand, at every level; what's on the application form and the referees named aren't gaps |
| `referees.test.ts`, `referee-letters.test.ts` | Who still has to be named and what's wrong with an address; the letter for one school, several, and one more; each person asked once about each school, with no model; names given in the chat kept on file |
| `fee-waiver.test.ts`, `award-search.test.ts`, `need-by.test.ts` | The ways schools word a waiver; the free catalogue before a paid search; the school and the date with every question |
| `app-start.test.ts`, `app-reads.test.ts`, `status-names.test.ts` | The app opening for new accounts and for people already at work; a paper that waits, odd or old profiles; no question asks the database for a status it doesn't have |
| `import-loops.test.ts` | No two files need each other to load |
| `docs.test.ts` | These docs: every module is on this map, every file they name exists, the newest migration is mentioned |
| `worker-schedule.test.ts`, `caught.test.ts`, `mail-batch.test.ts`, `admin-rollup.test.ts` | The worker's clock, failed passes, mail batches, the console's rollup |

Run everything with `npm test` (`vitest run`); browser tests skip when no browser is available, and `db.test.ts`
needs `TEST_DATABASE_URL`. CI also runs `npm run typecheck` and `npm run lint`.
