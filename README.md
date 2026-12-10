# Ivyward

agents that run a bachelor's, master's or PhD application cycle for anyone, in any field, to universities anywhere
(US, Canada, UK, Europe, Asia, Australia/NZ, Middle East, Africa, Latin America): intake, shortlist,
drafts, funding, submission, and the move after an admission. you review, they run.

**Finding your way around the code:** see the [codebase map](docs/CODEBASE_MAP.md) for what each folder and module
does, and which files to open for the portal runner, AI costs, email, billing, the funding catalog and the operator
console.

## strategy: admissions first

1. **get as many good admits as possible.** recon searches each region you pick from its top-ranked
   universities down, and only holds a program back for things that block admission (a required test
   you won't take, english proof you can't meet, closed deadlines). funding is shown, never used as a filter.
2. **then work every admit for money.** the closer agent (phase 4) goes after merit reconsideration,
   assistantships posted after admission, departmental awards, competing offers, and outside scholarships
   matched to the applicant's own hooks (field, employers, awards, ventures, region, citizenship), starting with the
   funding catalog (below).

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
| 8 | funding catalog: 316,200 scholarships, grants, fellowships, loans and apprenticeships from 25 official sources, matched to each applicant, rechecked every quarter; public pages for awards open to international students (`/funding`) | built; needs migration 0042 and the load workflow |
| 9 | operator console (`/admin`): home, people (with growth and setup drop-off), applications, money, funding catalog review queue, agents and system | done |

The whole-app improvement review (dec 2026) is implemented: 36 fixes to reliability, security, privacy, the portal
runner and capacity. What still needs the owner is listed under [before going live](#before-going-live).

## how it's wired

- **next.js 15** on agent37 (`deploy/agent37/`, deployed by GitHub Actions on every push to `main`). server routes
  only; the service-role key never touches the browser. module-by-module guide: [docs/CODEBASE_MAP.md](docs/CODEBASE_MAP.md).
- **supabase**: auth (magic link), postgres, storage (private `documents` bucket).
- **job queue in postgres** (`jobs` table + `claim_jobs_for()` with `skip locked`). no extra service.
  `deploy/agent37/cron.mjs` calls `/api/worker` every minute (on other hosts, supabase `pg_cron` from
  `supabase/cron.sql`). the worker:
  - runs the hourly and daily passes (`src/lib/worker-schedule.ts`): each claims its period first, so a missed minute
    never skips a day;
  - starts extra drains when more jobs are due than one takes (`WORKER_FANOUT`, capped by `WORKER_MAX_RUNNING`);
  - gives the morning digests and Monday emails their own drain, 100 a call, 3 sent at a time (`src/lib/mail-batch.ts`).

  a pass that fails is logged by name and counted (`task_failures`), and shows on agents and system.
- **gmail** is read every 5 minutes for applicants a school or sponsor may write to soon and hourly for the rest, or as
  mail arrives once gmail push is set up ([docs/GMAIL_PUSH.md](docs/GMAIL_PUSH.md)).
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

## the funding catalog (phase 8)

scholarships, grants, bursaries, fellowships, assistantships, tuition discounts, fee waivers, loans and apprenticeships,
collected from official sources only (government databases, national agencies, universities' own award pages, lenders'
and administrators' own pages) into `funding_opportunities`. every fact carries the source page's own words and is
rejected if those words aren't on the page. domestic-only awards are kept and labelled; awards only for one
organisation's people (a company's employees' families, a credit union's members) are kept and never offered.

- **now (8 dec 2026):** 316,200 records from 25 sources: 98,513 scholarships, grants, fellowships and loans (93,641 from
  universities' AcademicWorks portals) and 217,687 apprenticeships (germany's IHK board, france's la bonne alternance).
- **collected by** the python collectors in `scripts/funding/` (polite: robots.txt obeyed, a plain crawler name, a pause
  between requests; a site that refuses is never worked around). runbook, sources and next steps:
  [scripts/funding/README.md](scripts/funding/README.md).
- **loaded by** Actions > Load funding catalog (after migration 0042), **rechecked** record by record every quarter by
  the funding agent (its own small AI allowance), and **refreshed** by re-collecting whole boards each quarter.
- **used by** recon, which puts the catalog's best matches on a student's funding list before searching the web
  (`src/lib/funding-catalog.ts`), the funding tab on the shortlist, and the public pages under `/funding`.

## the cloud runner (phase 5)

nothing to install. when the applicant signs a packet, `runner.run` jobs (only claimed by `/api/runner/work`, the one
function that runs chromium) drive the portal from our servers:

- `runner.find_portal` researches the official application url if we don't have it.
- `cloud-engine.ts` classifies each page (login, sign-up, verification, form, captcha, payment, confirmation) and acts.
  sign-up uses the applicant's email and a generated 16-char password kept encrypted in `portal_accounts`, with the
  account's security answers; the applicant can reveal both on the application page and change them later.
- verification codes/links are read from the applicant's gmail, matched to the portal's domain.
- each run works for up to 140 s on vercel or 255 s on agent37; a step that hangs past that is stopped and logged. cookies are saved encrypted in `applications.runner_state` so the next run resumes.
- bot checks, payments and unanswerable questions hand off to the applicant (`needs_you`). the agents look again after
  5, 10, 20, then every 40 minutes (4 looks, 11 while the applicant makes an account), and carry on at once when the
  applicant says they've done it. captchas are never solved automatically.
- guards: the agents work only on the application's own sites (`RUNNER_SITE_GUARD`: `report` logs a stray site,
  `enforce` goes back instead), never press submit a second time without checking the earlier press, take a smaller
  look after three runs in a day on one application, and rest after 36 runs in a day.
- set `BROWSERBASE_API_KEY` to use browserbase instead (long-lived sessions + a live view link for handoffs).

## the browser extension (optional)

a chrome extension (`extension/`, version 1.5.4) that works in the applicant's own browser, where they're already signed
in to portals. `npm run build:extension` bundles `extension/src` with the same engine as the cloud runner and zips it to
`public/ivyward-runner.zip` (the download on the settings page; `npm run pack:extension` only re-zips).

1. the applicant approves and **signs** the packet (`applications.attestation`). that statement is what lets the runner
   tick a portal's certification box for them. sending the packet back to `preparing` wipes it (db trigger).
2. the extension polls `/api/runner/tasks` with a personal key (`runner_tokens`, sha256 only; a key unused for 60 days
   stops working), opens the portal, and on every page sends the field labels to `/api/runner/map`. rules map most
   labels; haiku maps the rest by picking a fill-sheet **key**, never writing a value, so it can't invent facts.
3. it uploads the approved essays (as pdf) and documents, presses next, and at the final submit asks
   `/api/runner/check` (packet approved + attested + dial + ripcords) before clicking.
4. it never fills passwords, id numbers or card fields, and stops (`needs_you`) at bot checks, payments, sign-ins,
   account passwords, and any required question the profile doesn't answer.
5. "submitted" is reported only after the portal shows a confirmation; the db still refuses it without packet approval.

## email (phase 4 sending)

the applicant's gmail: `gmail.send` to send as them, and (unless `GMAIL_READ=0`) `gmail.readonly` to read school
replies, decisions and portal codes. refresh tokens are encrypted (`TOKEN_ENCRYPTION_KEY`) in `mail_accounts`, which
has no user-facing rls policy. outbox: draft → scheduled (undo window) → sent by the worker. agent-drafted emails
follow the dial (`email.new_contact`, default: on its own with a 10 min undo); the applicant's own "approve & send" has
a 1 min undo.

google cloud setup: create an oauth client (web), add redirect `https://YOUR-APP/api/mail/callback`, enable the
gmail api, add the `gmail.send` and `gmail.readonly` scopes to the consent screen. while the app is in testing, add
users as test users (up to 100); for the public launch submit it for google's verification (`gmail.readonly` is a
restricted scope, so it's the stricter review). or connect through composio (below).

## setup (one time, ~15 min)

1. **supabase**: create a free project at supabase.com. region: closest to you (eu-west works well from lagos).
2. sql editor → run every file in `supabase/migrations/` in order, `0001_init.sql` to the last (`0048_whatsapp_phone.sql`).
3. auth → url configuration: set site url to your app's url, add `https://YOUR-APP/auth/callback` to redirect urls.
4. **host**: agent37 (see [deploy/agent37/README.md](deploy/agent37/README.md)), or vercel: import the github repo and
   add env vars from `.env.example`.
5. the worker: agent37's scheduler is built in; elsewhere, edit the placeholders in `supabase/cron.sql` and run it.
6. open the app, sign in, hit **test agent loop** on the dashboard. an event `system.pinged` should appear within a few seconds.

## local dev

```sh
cp .env.example .env.local   # fill in
npm i
npm run dev
```

`AM_PREVIEW=1 npm run dev` runs the app on fixture data with no database (the signed-in pages and `/admin?all=1`).

tests (policy unit tests always run; db tests need a throwaway postgres superuser url):

```sh
TEST_DATABASE_URL=postgres://am:am@localhost/am_test npm test
```

## runbook

- **agent misbehaving**: dashboard ripcord (phase 6) or `insert into ripcords(user_id, scope_kind) values ('<uid>', 'all');`
- **job stuck**: `select * from jobs where status in ('running','failed') order by created_at desc;` stale `running` jobs are reclaimed after 10 min, up to `max_attempts`.
- **a scheduled pass failing** (digests, inbox checks, sweeps, reminders): admin > agents and system > "scheduled passes that failed", or `select task, hour, count, last_message from task_failures order by hour desc;`. the operator gets one email per pass a day.
- **what did an agent do and why**: `select actor, action, reasoning, context from events where user_id = '<uid>' order by created_at desc;`
- **llm spend**: `select agent, sum(input_tokens), sum(output_tokens) from agent_runs group by agent;`
- **changing the encryption key**: `TOKEN_ENCRYPTION_V2=on` first; then the current key goes in `TOKEN_ENCRYPTION_KEY_OLD` and a new one in `TOKEN_ENCRYPTION_KEY`. the daily re-key pass rewrites what the old key made; the encryption tile on agents and system says when the old key can be removed (`src/lib/crypto.ts`, `src/lib/rekey.ts`).
- **funding catalog**: [scripts/funding/README.md](scripts/funding/README.md).

## plans and AI cost control

every applicant gets the whole product; what differs is how they pay (`src/lib/plans.ts`, `src/lib/geo-pricing.ts`).
the agents work for an account once it has a submission credit, bought or earned through an invite
(`src/lib/credit-rules.ts`): in africa, credits come in packs; elsewhere, pro is $20 a month with 160 credits a month.

- every model call is metered (`agent_runs.cost_usd`, official per-token prices in `src/lib/pricing.ts`) and
  budget-checked first. the monthly AI budget per plan is only a backstop against a fault, not an allowance anyone is
  sold; one application's AI also has a ceiling, past which its work waits for the operator.
- model tiers (`src/lib/llm.ts`, each overridable by env): haiku 5.5 (`cheap`) for web research, parsing and routine
  portal steps; sonnet 5.5 (`chat`) for writing, review and chat; opus 5.5 (`expert`) for the few calls where a mistake
  loses an application. system prompts and fact sheets are prompt-cached; program research is shared across users for 30 days.
- the move's agents and the funding agent have their own allowances. per-user override: `profiles.monthly_budget_usd`.

## security and privacy

- **encryption at rest** for gmail tokens, portal logins and security answers, browser sessions and payout details
  (`src/lib/crypto.ts`): v1 by default, v2 (a key per job, the key named in each secret, key changes) with
  `TOKEN_ENCRYPTION_V2=on`.
- **content security policy** on signed-in pages, in report-only mode for now (`src/lib/csp.ts`; reports go to
  `/api/csp-report`).
- **limits** on the public endpoints that write (visits, ambassador applications) and on deadline-alert confirmation
  emails (one a day, three in all, to an address that hasn't confirmed).
- **operator alerts** leave out emails, phone numbers and secrets (`src/lib/redact.ts`).
- **retention** (`src/lib/retention-rules.ts`, applied daily; the privacy page states the periods): page visits 13 months;
  the raw prompts and replies of AI calls 90 days (each call's model, tokens and cost stay); finished jobs and
  scheduled-pass failure counts 90 days. account data stays until the account is deleted.

## email

- **sign-in links** are sent by supabase through resend smtp (`smtp.resend.com:465`, user `resend`, sender `Ivyward <hello@tryivyward.com>`). set in supabase → authentication → emails → smtp settings. the rate limit (30/hour to start) is under authentication → rate limits.
- **Ivyward's own email** (the morning digest, the Monday report, notices) goes from tryivyward.com through up to three providers, each used when its keys are set: resend (`RESEND_API_KEY`), brevo (`BREVO_API_KEY`) and amazon ses (`AWS_SES_REGION`, `AWS_SES_ACCESS_KEY_ID`, `AWS_SES_SECRET_ACCESS_KEY`). when one refuses (quota, rate limit, outage) the next is tried; `EMAIL_PROVIDERS` sets the order (`src/lib/mailer.ts`; optional `EMAIL_FROM`, `EMAIL_REPLY_TO`). if none can send a digest, it goes from the applicant's own gmail as a note to self.
- **emails to schools** always go from the applicant's own gmail (`src/lib/gmail.ts`), never from Ivyward's domain.
- **gmail connection** goes through composio when `COMPOSIO_API_KEY` and `COMPOSIO_GMAIL_AUTH_CONFIG` are set: applicants connect through composio's google-verified app (consent screen says "Composio"), and every gmail api call goes through composio's proxy (`src/lib/gmail.ts`). without them, our own google oauth app is used (test users only until google verifies it).

## before going live

what the code can't do for itself:

1. **run migrations 0041 to 0048** in order in the supabase sql editor. 0041 must be run before this branch merges to
   `main`. what they add: 0041 after an admission, 0042 the funding catalog, 0043 the alert email limit, 0044 gmail push,
   0045 scheduled-pass failure counts, 0046 the console's per-account numbers, 0047 saved security answers, 0048 the
   linked whatsapp number as the phone on forms for accounts linked before (new links save it themselves).
2. **load the funding catalog**: Actions > Load funding catalog (needs the `SUPABASE_DB_URL` secret).
3. **gmail push** (optional, saves the 5-minute inbox checks): create the pub/sub topic and set `GMAIL_PUSH_TOPIC` and
   `GMAIL_PUSH_TOKEN` ([docs/GMAIL_PUSH.md](docs/GMAIL_PUSH.md)).
4. **after about a week live**, turn on the stricter settings: `RUNNER_SITE_GUARD=enforce`; the content security policy
   as enforced (`CSP_HEADER` in `src/lib/csp.ts` to `Content-Security-Policy`); `TOKEN_ENCRYPTION_V2=on`.
5. **chrome extension 1.5.4**: the download updates with the deploy; if it's listed on the chrome web store, upload the
   new build there too.
6. **an error tracker** (optional): sentry or similar, with the owner's account.
