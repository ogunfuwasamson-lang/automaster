# Ivyward

agents that run a bachelor's, master's or PhD application cycle for anyone, in any field, to universities anywhere
(US, Canada, UK, Europe, Asia, Australia/NZ, Middle East, Africa, Latin America): intake, shortlist,
drafts, funding, submission prep. you review, they run.

**Finding your way around the code:** see the [codebase map](docs/CODEBASE_MAP.md) for what each folder and module
does, and which files to open for the portal runner, AI costs, email, billing and the operator console.

## strategy: admissions first

1. **get as many good admits as possible.** recon searches each region you pick from its top-ranked
   universities down, and only holds a program back for things that block admission (a required test
   you won't take, english proof you can't meet, closed deadlines). funding is shown, never used as a filter.
2. **then work every admit for money.** the closer agent (phase 4) goes after merit reconsideration,
   assistantships posted after admission, departmental awards, competing offers, and outside scholarships
   matched to the applicant's own hooks (field, employers, awards, ventures, region, citizenship).

## status

| phase | what | state |
|---|---|---|
| 0 | schema, autonomy policy, job queue, agent runtime, event log, tests | done |
| 1 | intake: doc upload, extraction, voice interview | done |
| 2 | recon + deadline tracker | done |
| 3 | strategist, writer, red team | done |
| 4 | closer: fee waivers, post-admission funding, outreach; sends through the applicant's gmail | done |
| 5 | cloud runner: finds the portal, creates the account, fills, uploads and submits signed packets from our servers (extension optional) | done |
| 6 | dashboard (pipeline, stop button, outgoing mail, runner), editable dial, morning digest | done |
| 7 | after an admission: decision watch, offer comparison, the move plan, sponsors, visa, travel (monid), the new city | built; needs migration 0041 and `MONID_API_KEY` |

## how it's wired

- **next.js 15** on agent37 (`deploy/agent37/`, deployed by GitHub Actions on every push to `main`). server routes
  only; the service-role key never touches the browser. module-by-module guide: [docs/CODEBASE_MAP.md](docs/CODEBASE_MAP.md).
- **supabase**: auth (magic link), postgres, storage (private `documents` bucket).
- **job queue in postgres** (`jobs` table + `claim_jobs()` with `skip locked`). no extra service.
  supabase `pg_cron` hits `/api/worker` every minute; new jobs also get kicked inline with `after()`.
- **claude** via `@anthropic-ai/sdk` structured outputs. every call is logged to `agent_runs`.
- **events** table is append-only (trigger-enforced). it's the audit log and the learning data.

### the autonomy dial

every agent action goes through `guard()` → `decide()` in `src/lib/policy.ts`. defaults, seeded per user:

| capability | default |
|---|---|
| research, draft, prefill, add/drop school | auto |
| email.follow_up | auto, 10 min undo, 2/thread/week |
| email.new_contact | auto, 10 min undo, 1 per contact, 10/day |
| submit | auto **once you've approved that packet** |
| spend.app_fee | auto inside your fee envelope (starts at $0 = ask) |
| state_fact, sign, spend.deposit | always you |
| decide.offer (accept or decline), email.personal (sponsors), travel.book | always you |

hard floors enforced in the database, not just the app:
- an application can't move to `submitted` without `packet_approved_at` (only set from your review screen)
- moving back to `preparing` wipes the approval, so edited packets get re-reviewed
- `sign` can't be set to anything but `approve`
- events can't be edited or deleted

ripcords (`ripcords` table) stop everything, one agent, one capability, or one school until released.

## after an admission (phase 7)

the agents don't wait to be told a school said yes. once a decision is likely (by level, from the later of submission
and deadline) they look for it in the applicant's email and ask on the dashboard or WhatsApp, with taps, at most every
three weeks. once an offer is confirmed:

- **offers**: each one's cost a year after aid, the reply date, what the country allows for work. accepting or
  declining is always the applicant's tap (`decide.offer`); the decline email to the other schools is drafted for them.
- **the move plan** (`/move`, and a card on the dashboard): four tracks (funding and fees, visa, travel and housing,
  settling in) worked back from the first day, with who does each task and by when. the planner refreshes it daily;
  documents and school emails tick tasks on their own; WhatsApp and the calendar carry the dates.
- **funding**: the gap after aid, budget and pledges; scholarships for admitted students; deposit waiver and deferral
  drafts; and requests to an employer or former boss. the applicant adds who to ask, reads each draft, and sends it
  from their own email (`email.personal`). a sponsor's first email costs a credit, like any funding request.
- **visa**: where to apply, fees and documents from the government's own pages, the form answered from the profile,
  a mock visa interview (`/practice`), and what to do after a refusal. agents never fill in or submit government forms.
- **travel**: flights, first nights and cars through monid, with booking-site links when it's off; a daily fare watch.
  the applicant picks how to book, each time: (a) on the airline's or booking site's own page, or (b) a jinko payment
  link. only for (b), their name, date of birth, contact details and (if the airline needs it) passport number go to
  jinko in that one request: never queued, logged or stored. cards are paid on jinko's page and never reach ivyward.
- **the new city**: a guide, and each week the events worth a look (their field first), career fairs and student groups.
- also: an opt-in scam shield for the inbox, a share page for family or a sponsor (`/p/<token>`, no amounts or
  documents), and operator switches to turn each part off (admin).
- **the page itself**: a boarding pass with the days left and the dates that matter, then tabs (overview, money, visa,
  travel, settling in, city). the overview is this week's few things (one button each), what the agents did, and the
  road to the first day by month. on the dashboard, one card replaces the application map once an offer is accepted.

planning, reminders, travel and the city are free to the applicant: the move's agents have their own monthly AI
allowance. **monid** (`MONID_API_KEY`, a github secret or the agent37 env) gives the travel and city agents live
flights, stays, cars and events; without it they fall back to search links. module guide: the "after an admission"
section of the [codebase map](docs/CODEBASE_MAP.md).

## the cloud runner (phase 5)

nothing to install. when the applicant signs a packet, `runner.run` jobs (only claimed by `/api/runner/work`, the one
function that bundles chromium via `@sparticuz/chromium`) drive the portal from our servers:

- `runner.find_portal` researches the official application url if we don't have it.
- `cloud-engine.ts` classifies each page (login, sign-up, verification, form, captcha, payment, confirmation) and acts.
  sign-up uses the applicant's email and a generated 16-char password kept aes-gcm encrypted in `portal_accounts`;
  the applicant can reveal it on the application page and change it later.
- verification codes/links are read from the applicant's gmail (read scope), matched to the portal's domain.
- each run lasts ~200s; cookies are saved encrypted in `applications.runner_state` so the next run resumes.
- bot checks, payments and unanswerable questions hand off to the applicant (`needs_you`); we re-check every
  10 minutes and carry on once they've done that one step. captchas are never solved automatically.
- set `BROWSERBASE_API_KEY` to use browserbase instead (long-lived sessions + a live view link for handoffs).

## the browser extension (optional)

a chrome extension (`extension/`, zipped to `public/ivyward-runner.zip` by `npm run pack:extension`) that works in the
applicant's own browser, where they're already signed in to portals:

1. the applicant approves and **signs** the packet (`applications.attestation`). that statement is what lets the runner
   tick a portal's certification box for them. sending the packet back to `preparing` wipes it (db trigger).
2. the extension polls `/api/runner/tasks` with a personal key (`runner_tokens`, sha256 only), opens the portal,
   and on every page sends the field labels to `/api/runner/map`. rules map most labels; haiku maps the rest by
   picking a fill-sheet **key**, never writing a value, so it can't invent facts.
3. it uploads the approved essays (as pdf) and documents, presses next, and at the final submit asks
   `/api/runner/check` (packet approved + attested + dial + ripcords) before clicking.
4. it never fills passwords, id numbers or card fields, and stops (`needs_you`) at bot checks, payments, sign-ins,
   account passwords, and any required question the profile doesn't answer.
5. "submitted" is reported only after the portal shows a confirmation; the db still refuses it without packet approval.

## email (phase 4 sending)

send-only gmail access (`gmail.send`): we can send as the applicant but can't read their mail. refresh tokens are
aes-256-gcm encrypted (`TOKEN_ENCRYPTION_KEY`) in `mail_accounts`, which has no user-facing rls policy.
outbox: draft → scheduled (undo window) → sent by the worker. agent-drafted emails follow the dial
(`email.new_contact`, default: on its own with a 10 min undo); the applicant's own "approve & send" has a 1 min undo.

google cloud setup: create an oauth client (web), add redirect `https://YOUR-APP/api/mail/callback`, enable the
gmail api, add the `gmail.send` scope to the consent screen. while the app is in testing, add users as test users
(up to 100); for the public launch submit it for google's verification (gmail.send is a sensitive scope, not restricted).

## setup (one time, ~15 min)

1. **supabase**: create a free project at supabase.com. region: closest to you (eu-west works well from lagos).
2. sql editor → paste and run `supabase/migrations/0001_init.sql`, then `0002_storage.sql`.
3. auth → url configuration: set site url to your vercel url, add `https://YOUR-APP.vercel.app/auth/callback` to redirect urls.
4. **vercel**: import the github repo. add env vars from `.env.example`. deploy.
5. sql editor → edit placeholders in `supabase/cron.sql` and run it.
6. open the app, sign in, hit **test agent loop** on the dashboard. an event `system.pinged` should appear within a few seconds.

## local dev

```sh
cp .env.example .env.local   # fill in
npm i
npm run dev
```

tests (policy unit tests always run; db tests need a throwaway postgres superuser url):

```sh
TEST_DATABASE_URL=postgres://am:am@localhost/am_test npm test
```

## runbook

- **agent misbehaving**: dashboard ripcord (phase 6) or `insert into ripcords(user_id, scope_kind) values ('<uid>', 'all');`
- **job stuck**: `select * from jobs where status in ('running','failed') order by created_at desc;` stale `running` jobs are reclaimed after 10 min, up to `max_attempts`.
- **what did an agent do and why**: `select actor, action, reasoning, context from events where user_id = '<uid>' order by created_at desc;`
- **llm spend**: `select agent, sum(input_tokens), sum(output_tokens) from agent_runs group by agent;`

## plans and AI cost control

| plan | price | AI budget / month | limits |
|---|---|---|---|
| free | $0 | $1.50 | 1 region, 1 shortlist run (6 programs), 1 application, 5 documents |
| pro | $49 / month | $25 | all regions, 6 runs x 20 programs, 15 applications, 40 documents |
| season pass | $199 / 6 months | $25 / month | same as pro, paid once per cycle |

- every model call is metered (`agent_runs.cost_usd`, official per-token prices in `src/lib/pricing.ts`) and
  budget-checked first. the monthly budget is split research 35% / writing 45% / core 20% so one feature can't starve the rest.
- over budget: the call is refused, queued work parks until the 1st (or until the plan changes), the dashboard says so.
- model tiers: haiku 5.5 for web research and parsing (the bulk of tokens), sonnet 5.5 for writing, review and chat.
  system prompts and fact sheets are prompt-cached. program research is shared across users for 30 days.
- per-user override: `profiles.monthly_budget_usd`. plan: `profiles.plan` (billing will set it).

## email

- **sign-in links** are sent by supabase through resend smtp (`smtp.resend.com:465`, user `resend`, sender `Ivyward <hello@tryivyward.com>`). set in supabase → authentication → emails → smtp settings. the rate limit (30/hour to start) is under authentication → rate limits.
- **Ivyward's own email** (the daily digest) goes from the applicant's gmail if they connected it, otherwise through resend (`src/lib/mailer.ts`, needs `RESEND_API_KEY`; optional `EMAIL_FROM`, `EMAIL_REPLY_TO`).
- **emails to schools** always go from the applicant's own gmail (`src/lib/gmail.ts`), never from Ivyward's domain.
- **gmail connection** goes through composio when `COMPOSIO_API_KEY` and `COMPOSIO_GMAIL_AUTH_CONFIG` are set: applicants connect through composio's google-verified app (consent screen says "Composio"), and every gmail api call goes through composio's proxy (`src/lib/gmail.ts`). without them, our own google oauth app is used (test users only until google verifies it).
