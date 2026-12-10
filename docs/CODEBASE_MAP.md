# Codebase map

Where things live in Ivyward, and which file to open for a given job. Start at the README for what the product does;
come here to find the code. Keep this file up to date when you add, move or retire a module.

## Top level

| Path | What it is |
|---|---|
| `src/app/` | Next.js 15 app router: public site, the signed-in app, the operator console and every API route |
| `src/agents/` | The agents: one file per agent, registered in `index.ts` as `"<agent>.<task>"` handlers |
| `src/lib/` | Shared logic: the portal runner, AI calls, billing, email, policy, data access |
| `src/components/` | React components, grouped by area |
| `src/content/` | Written library content (guides, university notes, glossary) |
| `src/middleware.ts` | Sign-in gate; lists the public paths |
| `supabase/migrations/` | Database schema, numbered (`0001_init.sql` onwards); `cron.sql` schedules the worker |
| `extension/` | The Chrome extension (built from source by `scripts/build-extension.mjs`, `npm run build:extension`) |
| `deploy/agent37/` | Production deploy: `deploy.sh`, `Dockerfile`, `cron.mjs` (hits `/api/worker` every 60s), `front.mjs` |
| `deploy/cloudflare/` | Edge in front of the site |
| `.github/workflows/` | `ci.yml` (tests), `deploy-agent37.yml` (deploy on push to `main`), `fetch-registries.yml`, `load-funding.yml` (the funding catalog into Supabase) |
| `scripts/` | Extension build and packing, institution registry loaders (`hed/`), the funding catalog's collectors (`funding/`, runbook in its README) |
| `data/funding/` | The collected funding records, one gzipped JSON-lines file per source, with the manifest, rejects and Claude's reviews |
| `tests/` | Vitest: unit tests, plus browser end-to-end tests of the runner (`engine-e2e.test.ts`) |
| `docs/security/` | Security audit report |

## Request flow

1. A page or API route under `src/app/` handles the request. Signed-in pages are in `src/app/(app)/`.
2. Work that takes time is queued as a job (`lib/queue.ts` → `jobs` table).
3. `deploy/agent37/cron.mjs` calls `/api/worker` every minute; `lib/jobs.ts` claims due jobs (5 a minute) and runs the
   handler from `src/agents/index.ts`. When more are due, the worker starts up to `WORKER_FANOUT` extra drains
   (`/api/worker/drain`). Morning digests and Monday emails are `mail` jobs with their own drain
   (`/api/worker/drain?only=mail`, `lib/mail-batch.ts`): 100 a call, 3 sent at a time. Gmail is read every 5
   minutes for applicants a school or sponsor may write to soon, hourly for the rest (`lib/inbox-cadence.ts`), or
   as mail arrives once Gmail push is set up (`lib/gmail-push.ts`, `docs/GMAIL_PUSH.md`).
4. Agents call the model through `lib/llm.ts` (metered into `agent_runs`, budget-checked by `lib/budget.ts`) and record
   what they did in `events` (`lib/events.ts`, append-only).
5. Every agent action passes `lib/guard.ts` → `lib/policy.ts` (the autonomy dial).

## Agents (`src/agents/`)

| File | Job |
|---|---|
| `index.ts` | Maps `"<agent>.<task>"` to handlers |
| `intake.ts` | Reads uploaded documents into the profile |
| `interviewer.ts` | The profile interview; asks the questions portals raised |
| `curator.ts` | Keeps one clean profile from many sources |
| `recon.ts` | Finds and researches programs, builds the shortlist, scholarships |
| `writer.ts` | Strategist → writer → red team loop for essays |
| `closer.ts` | Fee waivers before applying; funding after admission |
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
| `funding.ts` (matching: `lib/funding-catalog.ts`, `lib/funding-match.ts`, used first by `recon.scholarships`) | The funding catalog's quarterly recheck (`funding.sweep` daily, `funding.recheck` per record): unchanged pages cost nothing, changed ones are re-read by Haiku, big changes checked by Opus; helpers in `lib/funding-check.ts`; allowance in `lib/budget` |

## After an admission (`0041_after_admission.sql`)

From the first decision to the first weeks in the new city. Everything here runs on its own (`lib/move-sweep.ts`
queues the planner each day), and every email, booking and offer reply waits for the applicant.

| File | Role |
|---|---|
| `lib/decision-watch.ts`, `lib/decision-watch-server.ts` | When a decision is likely, by level; asks "heard back?" at most every three weeks, by WhatsApp with taps or on the dashboard |
| `lib/acceptance.ts` | Accept, decline and undo an offer (`applications.accepted_at`, `accept_source`); `startMove()` queues the planner |
| `lib/offers.ts`, `lib/move-view.ts` | The offer comparison: net cost a year after aid, reply dates, the funding gap (`fundingGap()`) |
| `lib/destinations.ts` | Per country: the school's visa document, official visa, work and fee pages, the government's minimum living costs, and a planning buffer for the visa's wait and processing time |
| `lib/move-plan.ts` | The plan: four tracks (funding and fees, visa, travel and housing, settling in) worked back from the first day; who does each task, by when, what is late, each task's button (`cta`), and a status sentence. The visa runs on its own clock: the decision by the best time to book the flight, worked back by the published processing time and wait (`weeksOf()`), with a "tight" or "late" risk; when it's behind, the flight becomes a changeable fare. Pure, tested |
| `lib/move-money.ts` | The Money tab: the first year's cost and who covers it, what's due when (deposit, housing, the visa's fees, the flight, tuition, living costs), proof of funds. Pure, tested |
| `lib/move-feed.ts` | "What your agents did": the move agents' events as plain lines with a time. Pure, tested |
| `lib/move-ui.ts` | The tab each track lives in, due-date labels, and the dashboard's four track tiles (`trackTiles()`) |
| `lib/move-data.ts`, `lib/move-types.ts` | `loadMove()` reads everything the plan needs for one applicant |
| `lib/sponsors.ts` | Sponsor contacts (`sponsor_contacts`) and their status |
| `lib/monid.ts`, `lib/monid-agent.ts` | Monid (`MONID_API_KEY`): run a provider's endpoint, poll, inspect its input schema, cache. `callTool()` lets the model fill the input from the schema; bookings run in sensitive mode (no cache, no logged input, `scrubPersonal()` on the answer) |
| `lib/travel-links.ts` | Search links for flights, stays, cars and events when Monid is off |
| `lib/scam.ts`, `lib/scam-server.ts` | Scam signals; the manual check and the opt-in inbox pass (`profiles.scam_shield`) |
| `lib/practice.ts` | Mock interview turns (`practice_turns`) |
| `lib/move-calendar.ts` | The move's dates on the applicant's calendar (through `followups`) |
| `lib/whatsapp-after.ts` | The WhatsApp nudges after an admission (reply due, late step, fare drop, a sponsor replied) |
| `lib/drafts.ts`, `lib/markdown-safe.ts` | Draft helpers; model-written markdown rendered without raw HTML or unsafe links |
| `lib/move-switch-rules.ts`, `lib/move-switches.ts`, `app/admin/move-switches.tsx` | Operator switches to turn each part off |
| `app/(app)/move/page.tsx` | The Your move page: a boarding pass (`components/move/boarding-pass.tsx`), the offers folded into a line once one is accepted (`offer-line.tsx`), then tabs (`move-tabs.tsx`, synced to the address's hash so `/move#travel` links keep working): Overview (`this-week.tsx`, `agents-feed.tsx`, `road.tsx`), Money (`money.tsx`, `sponsors.tsx`), Visa, Travel (`travel.tsx`: Book on each flight asks (a) or (b)), Settling in, City; the scam check and share link below |
| `components/move/move-panel.tsx`, `apps-line.tsx` | The dashboard card: route and countdown, this week, what the agents did, the four tracks with a status. Once an offer is accepted the application map folds into `apps-line.tsx` |
| `app/(app)/practice/`, `components/move/practice-chat.tsx` | The mock interview |
| `app/p/[token]/page.tsx` | The progress page an applicant shares (`progress_links`): no emails, documents or amounts; not indexed |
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
| `agents/runner.ts` | The job: opens the browser, builds the fill sheet, runs the engine, saves state, hands off to Chrome, records outcomes. Also the email lookups (verification codes, reset links, emailed logins). Saves where each run stopped: `runner_state.debug` (labels, no values) and a screenshot at `documents/<user>/runner-debug/<application>.jpg` |
| `lib/cloud-engine.ts` | The brain: classifies each page (login, sign-up, verification, form, captcha, payment, confirmation) and acts. Sign-up, sign-in, password reset and change, navigator and screen-reading fallbacks, dead-end and bot-wall handling |
| `lib/runner-dom.ts` | Injected into every portal page: reads fields and buttons (including inside shadow DOM and Salesforce components), applies fills, picks options |
| `lib/engine-page.ts` | The small browser interface the engine uses (Playwright in the cloud, the extension in Chrome) |
| `lib/fillsheet.ts` | Every answer a portal may ask, built from the applicant's profile; label → key rules |
| `lib/runner-map.ts` | Maps a page's fields to fill-sheet keys (rules first, the model picks keys, never values) |
| `lib/runner.ts` | Model-backed field mapping and decisions for fields the rules don't cover |
| `lib/runner-guard.ts` | Stops a run that keeps failing on the same page; rechecks back off; after three runs in a day a run gets a smaller budget (`leanRun()`) |
| `lib/requeue.ts` | When a stopped application restarts by itself (profile change, Gmail connected, sweeps) |
| `lib/vault.ts` | Portal logins the agents create: generated passwords, encrypted |
| `lib/verify-mail.ts` | Finds codes, links and emailed logins in a school's email; checks the email came from the portal |
| `lib/browser.ts`, `lib/live.ts` | Cloud browsers and the live view |
| `lib/never-fill.ts`, `lib/net-guard.ts` | Fields never typed into; addresses the browser may never reach |
| `lib/portal-url.ts`, `lib/apply-crawl.ts` | Finding the real application site |
| `lib/school-memory.ts`, `lib/lessons.ts` | What the agents learned about each school and in general |
| `app/api/runner/*` | Endpoints the Chrome extension calls (tasks, engine, map, check; `panel` for questions, run history, corrections, tab facts and status checks) |
| `extension/` | The Chrome extension that runs the same engine in the applicant's browser (see below) |
| `app/(app)/applications/[id]/run-history.tsx` | Portal history on the application page: pages filled (labels), pictures, status checks |

## The Chrome extension (`extension/`)

| File | Role |
|---|---|
| `manifest.json` | MV3 manifest; its `version` is also what the site offers as the latest (`lib/extension.ts`) |
| `src/background.ts` | The worker: picks up applications sent to Chrome (several at once, each in a background tab in the purple "Ivyward" tab group), runs the engine, and handles everything that waits for the applicant: page approval, the review before submit, bot checks, payment, password-manager sign-in, a step onto a site that isn't the portal. Also take over / hand back (learns corrections), weekly read-only status checks, reading facts from a tab |
| `src/chrome-page.ts` | The engine's page interface for a Chrome tab; small pictures for the review (`captureSmall`) |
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
| `lib/research.ts` | Web research with Claude's search and fetch tools |
| `lib/pricing.ts` | Per-token prices and `costOf()` |
| `lib/budget.ts` | Monthly AI allowance per user (`budgetFor()` is shared with the admin) |
| `lib/extension.ts` | The latest extension version and `olderThan()` for update notices |
| `lib/runs.ts` | Reads every `agent_runs` row (pages past Supabase's 1,000-row limit) |
| `lib/ai-health.ts` | Circuit breaker when the provider account fails; `ensureAiWorks()` test call before work resumes |
| `lib/caught.ts`, `lib/pass-failures.ts` | A scheduled pass in `api/worker` that fails is logged by name, counted per hour in `task_failures` (`0045_task_failures.sql`) and shown on Agents and system; the operator gets one email per pass a day |

## Email and calendar

| File | Role |
|---|---|
| `lib/gmail.ts` | The applicant's Gmail through Composio (connect, read, send) |
| `app/api/mail/*` | Gmail connect and callback |
| `lib/inbox.ts` | Reads school emails and classifies them |
| `lib/followups.ts` | Acts on what a school email asks for |
| `lib/outbox.ts`, `lib/mime.ts` | Outgoing mail with an undo window |
| `lib/mailer.ts`, `lib/email-layout.ts`, `lib/digest.ts`, `lib/weekly.ts` | Ivyward's own emails to the applicant |
| `lib/gcal.ts`, `lib/calendar.ts` | Calendar invites |

## Billing and plans

`lib/plans.ts` (plans and limits), `lib/geo-pricing.ts` (price by country; `lib/home-page.ts` turns it into the homepage's two cards), `lib/billing.ts` (payments, `paymentNeeded()`),
`lib/bachs.ts` (African payments), `lib/limits.ts` (checked before work is queued), `lib/referrals.ts` (invite credits).

## Profile and data

`lib/profile.ts` (the profile object), `lib/profile-store.ts` (safe concurrent updates), `lib/profile-chapters.ts`,
`lib/cards.ts` (the one-tap question cards in the chat panel, on WhatsApp and on setup's last screen; that screen's
order and sets are `lib/card-deck.ts`), `lib/sharpen.ts` (the match questions). What setup's first screen answered
(start date, a second field) is never asked again: `withSetupAnswers` in `lib/profile-chapters.ts` and `answered` in
`lib/sharpen.ts`. The number linked on WhatsApp is their phone on forms (`lib/whatsapp-phone.ts`, saved as they link;
`0048_whatsapp_phone.sql` for accounts linked before).
`lib/details-schema.ts`, `lib/portal-fields.ts`, `lib/portal-questions.ts`, `lib/doc-kinds.ts`, `lib/upload-client.ts`,
`lib/supabase/` (server, browser and admin clients), `lib/crypto.ts` (encryption at rest: v1, or v2 with a key per
job and the key named in each secret once `TOKEN_ENCRYPTION_V2=on`; changing the key with `TOKEN_ENCRYPTION_KEY_OLD`),
`lib/rekey.ts` (the daily re-key pass; it also saves each portal login's security answers, `0047_login_answers.sql`).

## Public site, SEO and the school directory

| Path | Role |
|---|---|
| `app/page.tsx`, `app/pricing`, `app/about`… | Marketing pages; `lib/site.ts` holds the shared copy |
| `app/page.tsx` | The homepage: sections in `components/landing/home-sections.tsx` (hero, the three chapters, scholarships, Always on, comparison, control, pricing, questions), product pictures in `home-mocks.tsx` (dashboard, form, funding, boarding pass, scholarships, the iPhone with WhatsApp), the programme/scholarship search in `home-search.tsx`. Prices and the cost answer follow the visitor's country (`lib/home-page.ts` over `lib/geo-pricing.ts`) |
| `app/features/` | One page per thing the agents do (`lib/features.ts`), each with a coded demo (`components/landing/feature-demo.tsx`) |
| `components/landing/` | Shared public-site pieces: the header, phone menu and footer (`site-chrome.tsx`, `site-menu.tsx`, `site-nav.ts`, `social-icons.tsx`), the campus drawing (`campus-ink.tsx`), the feature pages' tour views (`product-tour.tsx`) and the Gmail, Calendar and Chrome cards (`connect-demos.tsx`) |
| `app/guides`, `app/universities`, `app/scholarships`, `app/glossary`, `app/study-abroad` | The library (`src/content/`, `lib/markdown.ts`, `lib/library-md.ts`) |
| `app/schools/` | Public school directory, one page per institution (`lib/directory.ts`, `lib/institutions.ts`) |
| `app/funding/` | Public funding pages: every catalog award open to international students (`/funding/<award>`), by destination (`/funding/in/<country>`), deadlines by month, own sitemap (`lib/funding-public.ts` reads, `lib/funding-pages.ts` words) |
| `app/llms.txt`, `app/robots.ts`, `app/sitemap.ts`, `app/md/` | AI and search discovery; `lib/indexnow.ts` pings search engines |
| `app/es`, `app/fr`, `app/pt`, `app/ar` | Translated pages |

Wording on the public site: say "application form" (or "online application"), not "portal". "Portal" stays only where it is
the search term people type (llms.txt, structured data keywords) or a school's own name for its system.

## The signed-in app (`src/app/(app)/`)

`dashboard`, `applications` (and `[id]` with the runner panel), `shortlist`, `documents`, `interview`, `profile`,
`messages`, `logins`, `reports`, `settings` (Gmail, Chrome, controls), `connect-chrome`, `move` and `practice` (after an
admission). The shortlist's Funding tab (`?view=scholarships`) lists matched awards soonest deadline first, filters by
level and destination, and lets the student mark each one (applying, applied, awarded with the amount, not awarded,
not for me: `lib/funding-status.ts`, `api/funding/[id]`). Onboarding is `app/onboarding/`: six screens
(`lib/setup-steps.ts`), the last one optional, the question cards (`components/onboarding/question-cards.tsx` over
`api/questions/deck`): up to ten at a time, the next ten once six of a set are answered, answers saved through
`api/questions` like any card. Sign-in is `app/login/` and `app/auth/`.

## Operator console (`src/app/admin/`)

Redesigned 7 Dec 2026: six sections instead of twelve tabs (`sections.ts` holds the map, the home headline, the
quarterly refresh date and what a staff fix may change; tested in `tests/admin-sections.test.ts`).

| Section | Views | Files |
|---|---|---|
| Home | What's broken, what waits on the operator, health tiles, the period at a glance, where people stop, AI sign-ups, latest | `home-view.tsx` |
| People | Everyone, a person's page (journey, applications, funding matched, stopped-on-our-side, message, credits, account), Growth (with setup screen by screen: `lib/setup-funnel.ts`, recorded by `api/onboarding/seen`), Visitors, Creators | `views.tsx`, `visitors-view.tsx`, `creators-view.tsx` |
| Applications | Where people stop, portal runs | `views.tsx` |
| Money | Revenue and credits | `views.tsx` |
| Funding catalog | Overview, review queue (looks right, fix, reject), sources, rechecks, matches | `funding-view.tsx`, `funding-review.tsx`, `api/admin/funding/review` |
| Agents and system | Health and queue, failures (jobs, AI calls and scheduled passes), AI costs, switches (with the AI pause), learning, email and WhatsApp | `system-view.tsx`, `ai-pause.tsx`, `api/admin/ai-pause`, `views.tsx` |

`page.tsx` (header, search, section tabs with counts, sub-tabs, the period), `parts.tsx` (health tiles, attention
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
| `ai-health.test.ts`, `pricing.test.ts` | Outages, enum repair, cost |
| `policy.test.ts`, `security.test.ts` | The dial and security guards |
| `db.test.ts` | Database rules (needs `TEST_DATABASE_URL`) |
| `move-plan.test.ts`, `after-admission.test.ts`, `move-redesign.test.ts` | The move plan and the visa's clock, the decision watch, offers, WhatsApp after an admission, credits, privacy, the money view, the agents' feed |
| `monid.test.ts`, `scam.test.ts`, `markdown-safe.test.ts` | The Monid client, scam signals, safe markdown |

Run everything with `npx vitest run`; browser tests skip when no browser is available.
