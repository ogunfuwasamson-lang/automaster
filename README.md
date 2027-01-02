# Ivyward

agents that run a bachelor's, master's or PhD application cycle for anyone, in any field, to universities anywhere
(US, Canada, UK, Europe, Asia, Australia/NZ, Middle East, Africa, Latin America): intake, shortlist,
drafts, funding, submission, and after the admission the visa, the money and the move. you review, they run.
live at [tryivyward.com](https://tryivyward.com).

**Finding your way around the code:** see the [codebase map](docs/CODEBASE_MAP.md) for what each folder and module
does, and which files to open for the portal runner, WhatsApp, AI costs, email, credits, creators and the operator
console. The rules for working on it are in [CLAUDE.md](CLAUDE.md). Production deploys are in [deploy/agent37/README.md](deploy/agent37/README.md); the funding catalog's
runbook is [scripts/funding/README.md](scripts/funding/README.md).

## strategy: admissions first

1. **get as many good admits as possible.** recon searches each region you pick for a balanced list: about a third
   likely, a third possible and a third ambitious for you, judged on your grades, english, tests and money. it only
   holds a programme back for things that block admission (a required test you won't take, english proof you can't
   meet, closed deadlines).
2. **then work every admit for money.** the closer agent goes after merit reconsideration, assistantships posted after
   admission, departmental awards, competing offers, and outside scholarships matched to the applicant's own hooks
   (field, employers, awards, ventures, region, citizenship). the funding catalog (below) is matched first.

## what's live (22 dec 2026)

| part | what | state |
|---|---|---|
| core | schema, autonomy policy, job queue, agent runtime, event log, tests | live |
| intake | doc upload, extraction, the profile interview, one-tap "sharpen your matches" cards, and every profile line answered or changed by hand on the profile page (no AI needed) | live |
| recon | instant matches from the checked library, then shortlist research; each programme is likely, possible or ambitious for you, with the reason in words instead of a score (`lib/chance.ts`, no model); one rule for which deadline is yours, rechecked every night. a check that can't settle the test rule, the closing date or the english proof gives its credit back | live |
| schools' own pages | read again without a model, every week for what closes within 60 days and every month for the rest: what they ask for, and whether the closing date we show is still printed. only a page whose dates have moved goes to a small model call (under $5 a month) (`lib/page-read.ts`) | live; what's read only fills blanks once `TRUSTED` is on |
| writing | a plan that looks for the school's own question first, a few questions to the applicant, then the writer and the red team; tailored CVs that can only use the applicant's own facts | live |
| closer | one email to each referee (no AI), fee waivers where the school's rules allow one, post-admission funding, outreach; sends through the applicant's Gmail | live |
| the applicant's account | each school's form is found while the essays are being written, and the applicant makes their account there: the link, their email and a password that fits the site's rules, in two minutes. no model is asked, so it goes on while the AI is paused | live |
| cloud runner | signs in with that account, fills, uploads and submits signed packets from our servers. three failed tries on one page end a run | live |
| send it yourself | a page for every signed application: each answer in the order forms ask for it, one tap to copy, the essays, and the files made small enough. nobody has to wait while a school's site turns our computers away | live |
| chrome extension | the same engine in the applicant's own browser, for people without the app or who prefer a computer; on the Chrome Web Store since 2 nov 2026 | live |
| home | opens with the one thing that's yours today, in that school's colours, for every stage from the first match to the days before the first class; then what else waits for you, what the agents and the schools have, what's new, and the road to the first day. the agents have a page of their own (`/agents`, with the stop button), and so does the whole road (`/journey`). it says so when the agents are resting on our side. morning email | live |
| iPhone and Android apps | their own API (`/api/app/v1`), alerts, a card that follows a form as it's filled in, credits and Pro through Apple and Google Play, Sign in with Apple, and a school's form filled in on the phone itself; each app is in a repository of its own | server ready (migration 0059, then the keys below); neither app is in its store yet |
| WhatsApp | sign up and set up in the chat, updates when something needs you, sign an application from the phone | live |
| Telegram | a bot for Telegram ads: three questions, programmes that fit, and a button to sign up | live once `TELEGRAM_BOT_TOKEN` is set |
| after an admission | decision watch, offer comparison, the move plan, sponsors, visa, travel (monid), the new city | live (migration 0041) |
| funding catalog | 318,911 awards, loans and apprenticeships from 23 official sources, rechecked each quarter | live |
| public library | guides, programme and funding pages, school directory, deadlines by month, 5 languages | live |
| AI assistants | a read-only MCP server (`/mcp`) for ChatGPT, Claude and other assistants; setup at `/ai` | live |
| creator pilot | creators' links, sign-ups and pay in dollars with a 14-day hold (migrations 0048–0051) | live |
| operator console | `/admin`: six sections (home, people, applications, money, funding catalog, agents and system) | live |

## how it's wired

- **next.js 15** on agent37 (`deploy/agent37/`, deployed by GitHub Actions once the checks pass on `main`), behind a
  cloudflare worker that keeps tryivyward.com's DNS. server routes only; the service-role key never touches the
  browser. module-by-module guide: [docs/CODEBASE_MAP.md](docs/CODEBASE_MAP.md).
- **supabase**: auth (email link, code or Google), postgres, storage (private `documents` bucket). 61 migrations in
  `supabase/migrations/`, numbered `0001` to `0061` (0013 was never used; 0043 and 0044 have two files each).
- **job queue in postgres** (`jobs` table + `claim_jobs_for()` with `skip locked`). no extra service. what closes first is
  done first: a paper somebody just sent, then schools' letters, then the applications closing within 60 days, nearest
  first, then the rest in the order they came (`0061`).
  `deploy/agent37/cron.mjs` calls `/api/worker` every minute (supabase `pg_cron` can stay on as a backup ping); new
  jobs also get kicked inline with `after()`. recurring passes (retention, learning, prices, the library, funding
  rechecks, the move, pay nudges, WhatsApp, creator pay, deadlines, reminders for signed applications) run on their own clock: `src/lib/worker-schedule.ts`.
- **claude** via `@anthropic-ai/sdk` structured outputs, six tiers (`src/lib/llm.ts`): haiku 5.5 for research and
  parsing, sonnet 5.5 for plans and chat, sonnet 5.6 for essays, opus 5.6 for the essays' fact check, opus 5.5 for the few
  calls where a mistake loses an application (a page the other models gave up on, the last look before submit). when one
  of the newest won't take a request, the model before it answers and the founder is told. every call is logged to
  `agent_runs` with its cost.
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
- an application can't move to `submitted` without `packet_approved_at` (only set from your review screen, or
  WhatsApp's Sign button after you've read the PDF)
- moving back to `preparing` wipes the approval, so edited packets get re-reviewed
- `sign` can't be set to anything but `approve`
- events can't be edited or deleted
- a payment and the credits it buys are saved together or not at all (`0054`)
- uploads are limited to 10 MB and the file types the agents can read (`0056`)
- emails to a school, a supervisor or a referee start on "ask me first" (`0057`)
- an application's credits are set aside at the submit button and spent once the school has it; dropped before that, they
  come back, and so does a free submission (`0058`). a funding request works the same way
- a creator's sign-up marked as not genuine pays nothing (`0058`)

in the app: a signed application's essays can't change under the signature. editing one reopens the application, and it's
signed again (`lib/signed.ts`). an essay with a line in it that isn't in the applicant's profile can't be approved or
signed: they change the line, or take it out with one tap.

### how an essay is written

`agents/writer.ts`, with its rules in `lib/essay-questions.ts`:

1. **the school's own question comes first**, as a search of its own. when this year's isn't out, the essay says so above
   it, and the applicant can paste the question from the school's form.
2. **the agents ask before they write**: up to five short questions an essay and six an application, only what the profile
   doesn't hold, never about something private, and never the same thing twice. they're asked on the application's page, in
   Ask Ivyward, on WhatsApp and in the phone apps. each answer is kept as one of their stories, in their own words.
3. **it waits, but not for ever**: three days, less when the school closes sooner, and not at all when it closes tomorrow.
   the last answer starts the writing.
   while the agents rest no plan can be made, so students with nothing of their own on file are asked three questions that
   help any essay instead, once (`askStarters`, hourly in the day).
4. **the check has two results.** true: everything in it is in the profile. strong: an admissions reader would be
   convinced. one that isn't true is never called ready: it's written again twice, then the lines that aren't in the
   profile are taken out and shown. when something is missing, the agents ask for it (twice at most) instead of writing
   the same thing again. one that's true but not strong is handed over, and says what would make it stronger.

ripcords (`ripcords` table) stop everything, one agent, one capability, or one school until released.

## WhatsApp

Ivyward's own WhatsApp number (Meta's Cloud API; webhook at `/api/whatsapp/webhook`, signed with the app secret):

- **start in the chat**: someone says hi, confirms their email with a code, answers the same setup questions as the web
  (as buttons and lists), sends their CV, and gets their shortlist in the chat (`lib/whatsapp-onboard.ts`).
- **web setup's WhatsApp step**: can be skipped (founder, 23 dec 2026; it was required from 26 nov). Ivyward messages
  the number they type (Connect), and whoever skips the step is emailed instead and can link WhatsApp later in Settings
  (`lib/setup-steps.ts`).
- **updates**: a message when something needs the applicant, about that one thing, at most one Ivyward starts a day,
  never while they're using the site (`lib/whatsapp-rules.ts`). STOP turns them off.
- **questions before an essay**: one at a time in the chat, answered in their own words (`lib/essay-ask.ts`).
- **signing**: a written application arrives as a PDF with a Sign button (`lib/whatsapp-sign.ts`). the button signs the
  text in that PDF: if anything was rewritten since, a new PDF comes instead.
- **safety**: the `IVY-` code links one number once, then changes; the account's owner gets an email whenever a number is
  connected; a number typed on the website and never seen elsewhere gets its sign-in link by email, not in the chat.
- **while the AI is paused** a question gets one honest answer a day and is kept, and answered when the agents are back.

env: `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_BUSINESS_ACCOUNT_ID`, `WHATSAPP_VERIFY_TOKEN`,
`WHATSAPP_APP_SECRET` (optional `WHATSAPP_API_VERSION`).

## Telegram

a bot people reach from a Telegram ad, which has to open a channel or a bot and not a website (`lib/telegram-flow.ts`,
`lib/telegram.ts`; webhook at `/api/telegram/webhook`):

- **three questions** (level, subject, where), as buttons or typed in one go ("masters in public health in the UK"),
  then the programmes that fit: the match page's own search, so no account, no AI call, and it works while the AI is
  paused. `/scholarships` lists the major ones a passport can apply for.
- **the button to sign up** carries the answers into setup and says which ad they came from: `t.me/<bot>?start=<word>`
  arrives on the site as `utm_source=telegram`, `utm_medium=bot`, `utm_campaign=<word>`.
- **what is kept**: one row per chat (`telegram_people`): the answers and the ad's word. never a name, username or
  phone number. `/stop`, or blocking the bot, deletes it.
- **setting up**: save the token from @BotFather as `TELEGRAM_BOT_TOKEN`, apply migration 0060, and deploy. within the
  hour the worker tells Telegram where to send messages and fills in the bot's description and commands. the picture is
  set by hand in @BotFather.

env: `TELEGRAM_BOT_TOKEN`.

## the phone apps

the iPhone app and the Android app each have a repository of their own. everything they read, send and need from this
server is in [docs/APP_API.md](docs/APP_API.md); this is how they fit:

- **one brain.** the app signs in with the same supabase session, sent as a bearer token (`lib/bearer.ts`), so every
  route the website writes through works for the app unchanged. it reads one answer per screen from `/api/app/v1`
  (`lib/app/`), built from the same rules as the website's pages.
- **finishing a form on the phone is the default.** the cloud goes first wherever a school allows it. when a site only
  opens on the applicant's own device, the form goes to the app on their phone, even if their Chrome is open
  (`ownBrowser()` in `lib/phone.ts`): the same engine (`phone/`) works the app's own browser, and they press the
  school's Submit themselves. Chrome on a computer is for people without the app, for sites that turn phones away too,
  and for anyone who chooses it.
- **every portal's own style.** the engine reads a page the way a person does (`lib/runner-controls.ts`,
  `lib/engine-controls.ts`), in about twenty languages (`lib/other-languages.ts`), with hints for 24 application
  systems (`lib/portal-platforms.ts`). nothing in it knows one school's page. a choice on a list is the applicant's
  answer or it isn't taken (`lib/same-answer.ts`): "Niger" is never "Nigeria", and what isn't there is asked about. a
  form that goes back to the school's server after every answer is waited for, and its questions are found again.
- **alerts** go to the phone from the notices we already raise (`lib/push.ts`), quietly at night, and carry no private
  details: through Apple, through Google (`lib/fcm.ts`), and to an Android phone without Google's services when it asks.
- **credits and Pro** are bought through Apple or Google Play in the apps (`lib/apple-store.ts`, `lib/google-store.ts`,
  with what they share in `lib/store-purchases.ts`). bought credits may not expire there, so a pack bought in an app has
  no end date.
- **passport and ID numbers stay on the phone**, in its own safe. the server only learns that they were filled in.

env: `APPLE_TEAM_ID`, `APPLE_BUNDLE_ID`, `APPLE_SIGNIN_KEY_ID`, `APPLE_SIGNIN_KEY`, `APPLE_PUSH_KEY_ID`,
`APPLE_PUSH_KEY`, `APP_REVIEW_EMAIL`, `LEFT_OUT_SITES`, `APP_OLDEST_VERSION`, `YOUNGEST_AGE`, `APP_GOOGLE_SIGNIN`,
`APP_STORE_URL`. for Android:
`GOOGLE_APP_ACCOUNT` (one service account, for alerts and purchases), `FIREBASE_APP`, `GOOGLE_PLAY_PUSH_TOKEN`,
`ANDROID_PACKAGE`, `ANDROID_CERTS`, `PLAY_STORE_URL`. without them the app still works: no alerts through Google, and
nothing sold through Google Play.

## deadlines

`lib/deadline.ts` is the only place that decides which of a programme's dates is the applicant's: where they apply from,
their level, their start, and whether the school's round is binding. it answers open, closed (with the next start if
the school gave one), rolling, not out yet, or unknown, and never guesses.

- before the agents draft, and before the applicant signs, a closed round stops the work and offers the next start, or
  "the school told me it's still open" with the date they were given.
- every night (`redate`, 04:00 UTC) dates that moved are corrected, and the applicant hears if it changes their plan. a
  date moves later only on a real application round, and while the current one is ahead, only when the school's own page
  says so: late is worse than early.
- a signed application that isn't in yet gets a reminder at 14, 7, 3 and 1 days (`signedDue`, 06:00 UTC), saying who is
  holding it up and how to finish it by hand. the team gets one list a day.

## after an admission

the agents don't wait to be told a school said yes. once a decision is likely (by level, from the later of submission
and deadline) they look for it in the applicant's email and ask on the dashboard or WhatsApp, with taps, at most every
three weeks. an admission counts once the school's email or letter backs it. what they do:

- **offers**: each one's cost a year after aid, the reply date, what the country allows for work. accepting or
  declining is always the applicant's tap (`decide.offer`); the decline email to the other schools is drafted for them.
- **before the offer**: as soon as a student has picked a country, `/journey` shows its visa and the money to show, and
  when to start each, counted back from when courses there usually begin. passports and bank rules take weeks.
- **the move plan** (`/move`, and the home page once an offer is accepted): four tracks (funding and fees, visa, travel and housing,
  settling in) worked back from the first day, with who does each task and by when. until the first day is known it asks for
  it, and works back from when courses there usually start. a day we worked out is never called a school's deadline. made-up
  students walk it a day at a time for eleven countries (`tests/move-rehearsal.test.ts`). the planner refreshes it daily;
  documents and school emails tick tasks on their own; WhatsApp and the calendar carry the dates.
- **funding**: the gap after aid, budget and pledges; scholarships for admitted students; deposit waiver and deferral
  drafts; and requests to an employer or former boss. the applicant adds who to ask, reads each draft, and sends it
  from their own email (`email.personal`). a sponsor's first email costs a credit, like any funding request.
- **visa**: the steps for that country (the university applies for a Dutch permit, not the student), the exact amount to
  show for living costs (London and Quebec have their own), where to apply, fees and documents from the government's own
  pages, the form answered from the profile,
  a mock visa interview (`/practice`), and what to do after a refusal. agents never fill in or submit government forms.
- **travel**: flights, first nights and cars through monid, with booking-site links when it's off; a daily fare watch.
  the applicant picks how to book, each time: (a) on the airline's or booking site's own page, or (b) a jinko payment
  link. only for (b), their name, date of birth, contact details and (if the airline needs it) passport number go to
  jinko in that one request: never queued, logged or stored. cards are paid on jinko's page and never reach ivyward.
- **the new city**: a guide, and each week the events worth a look (their field first), career fairs and student groups.
- also: an opt-in scam shield for the inbox, a share page for family or a sponsor (`/p/<token>`, no amounts or
  documents), and operator switches to turn each part off (admin).

the country facts (living costs, work rules, stay after the degree) are in `lib/destinations.ts` with their official
pages. `tests/visa-facts.test.ts` fails when they and the public guides disagree, and the team is reminded to check them
again every 45 days. dated reminders keep going while the AI is paused.

planning, reminders, travel and the city are free to the applicant: the move's agents have their own monthly AI
allowance ($4, `MOVE_MONTHLY_USD`). **monid** (`MONID_API_KEY`) gives the travel and city agents live flights, stays,
cars and events; without it they fall back to search links.

## the cloud runner

nothing to install. when the applicant signs a packet, `runner.run` jobs (only claimed by `/api/runner/work`, the
function with a full chromium) drive the application form from our servers:

- the applicant opens the door: `runner.find_form` finds each school's form while the essays are being written (links
  already checked, then a walk through the school's own pages; no model, twenty applications every half hour, the nearest
  closing date first), and the application page gives them the sign-up link, their email and a password to make the account
  with (`lib/school-account.ts`, `lib/open-door.ts`). signed with no account there yet, it waits for them: no browser is
  sent to a sign-up page first.
- `runner.find_portal` is the same search with a model behind it, for a form that wasn't found that way. both check it's
  really where this applicant's application starts (`lib/portal-check.ts`).
- `cloud-engine.ts` (with `engine-words.ts`, `engine-fill.ts`, `engine-nav.ts` and `engine-look.ts`) classifies each page (login, sign-up, verification, form, captcha, payment, confirmation) and acts,
  with a short playbook for the common application systems (`lib/portal-platforms.ts`).
- three failed tries on one page end the run (`failedTries()` in `lib/engine-words.ts`): a page that comes back with nothing
  moved since it was last in view. 500 steps end an application's runs for good.
- the login is the applicant's email and a generated password that fits the site's rules, kept aes-gcm encrypted in
  `portal_accounts`; the applicant can reveal it on the application page (Logins) and change it later.
- verification codes and links are read from the applicant's Gmail (or an email they paste in), matched to the portal's
  domain. sign-up pages that check the address with a code first (`emailCodeStep()`) are worked through too.
- each run lasts ~200s; cookies are saved encrypted in `applications.runner_state` so the next run resumes. rechecks
  back off, and after three runs in a day a run gets a smaller budget (`lib/runner-guard.ts`).
- before Submit the last page is read against the signed packet. if that check can't be made the run waits and tries again,
  then asks the applicant; it never goes in unread. a page counts as "submitted" only after this application's own Submit,
  payment page or last check (`couldBeSubmitted()`).
- a signed application with nothing working on it for half an hour is queued again (`lib/requeue.ts`, `sweepOrphans()`).
- bot checks, payments, identity numbers and unanswerable questions hand off to the applicant (`needs_you`); stops on our side go to the
  operator's Stopped tab with a restart. captchas are never solved automatically.
- set `BROWSERBASE_API_KEY` to use browserbase instead (long-lived sessions + a live view link for handoffs).

## the browser extension

"Ivyward for Chrome", on the Chrome Web Store (`extension/`; `CHROME_STORE_LIVE=0` brings back the manual download from
`public/ivyward-runner.zip`, built by `npm run build:extension` and `npm run pack:extension`). it works in the
applicant's own browser, where they're already signed in to application sites:

1. the applicant approves and **signs** the packet (`applications.attestation`). that statement is what lets the runner
   tick a form's certification box for them. sending the packet back to `preparing` wipes it (db trigger).
2. the extension polls `/api/runner/tasks` with a personal key (`runner_tokens`, sha256 only; a key unused for 60 days
   stops working), opens the form, and on every page maps the field labels. rules map most labels; haiku maps the rest
   by picking a fill-sheet **key**, never writing a value, so it can't invent facts.
3. it uploads the approved essays (as pdf) and documents, presses next, and at the final submit asks
   `/api/runner/check` (packet approved + attested + dial + ripcords) before clicking.
4. it never fills passwords, id numbers or card fields, and stops (`needs_you`) at bot checks, payments, sign-ins,
   account passwords, and any required question the profile doesn't answer.
5. "submitted" is reported only after the site shows a confirmation; the db still refuses it without packet approval.
6. it photographs only its own tab: a picture taken while another tab is on screen is thrown away in the browser.
7. while the AI is paused its runs stop, keep their place and start again by themselves.

to release: raise `version` in `extension/manifest.json`, `npm run build:extension`, then upload
`public/ivyward-runner.zip` in the Chrome Web Store dashboard (by hand, signed in). installed copies update themselves
once Google approves it; the server keeps working with the version before.

## credits, plans and AI cost control

everyone gets the whole product; what differs is how they pay (`lib/geo-pricing.ts`, `lib/credit-prices.ts`):

| | |
|---|---|
| every new account | 25 welcome credits (don't expire) |
| in Africa | a pack: ₦10,000 or the local equivalent (refreshed monthly from the exchange rate) for 60 credits that last 30 days, paid through Bachs |
| everywhere else | Pro: $20 a month for 160 credits each paid month |
| an invite | 10 credits each when a friend joins through your link and finishes setup |
| using them | an application 10 (set aside when the agents start it, spent at submission, given back if it's dropped); checking a programme or a scholarship 1; a funding request 1. checks of programmes already in the checked library are free |

- every model call is metered (`agent_runs.cost_usd`, official per-token prices in `src/lib/pricing.ts`) and
  budget-checked first (`lib/budget.ts`, `lib/credit-rules.ts`). monthly AI backstops guard against a fault, not sold
  as allowances: a locked account $0.50, welcome credits $4, research $10, and $3 per application before the team
  checks it.
- the funding catalog's rechecks have their own allowance (`FUNDING_DAILY_USD`, `FUNDING_MONTHLY_USD`).
- when the provider account fails or runs out, the AI pauses everywhere (`lib/ai-health.ts`) and the operator gets a
  warning before the credit runs out; queued work waits and resumes after a test call passes, and work that needs no AI
  goes on, ten a minute (`lib/free-work.ts`). a Monday report that waited three days is dropped. applicants are told on
  their home, credits and payment pages, pay prompts stop, and the days it's down don't count towards a pack's 30.
- a payment and its credits are saved in one database step (`record_payment`, `0054`), and every hour checkouts that never
  reported back are looked up, so nobody who paid is left without credits.
- system prompts and fact sheets are prompt-cached. program research is shared across users for 30 days.
- a research run is a few short requests (`legs()` in `lib/research.ts`), because past 100,000 tokens in one request Haiku
  costs five times as much. `agent_runs.output.biggest` is the longest one, to check it stays under.

## email

- **sign-in links** are sent by supabase through its own smtp settings (authentication → emails → smtp), with limits
  on links sent without a passing Turnstile check (`lib/link-limits.ts`).
- **Ivyward's own email** (morning digests, Monday emails, notices, the operator's broadcasts) goes from tryivyward.com
  through up to four providers, the next tried when one refuses (`src/lib/mailer.ts`): Unosend (`UNOSEND_API_KEY`),
  Resend (`RESEND_API_KEY`), Brevo (`BREVO_API_KEY`), Amazon SES (`AWS_SES_*`). `EMAIL_PROVIDERS` sets the order.
  while the AI is down the digest says the agents are paused, and our own bookkeeping never counts as their work.
- **emails to schools and sponsors** always go from the applicant's own Gmail (`src/lib/gmail.ts`), never from
  Ivyward's domain. outbox: draft → scheduled (undo window) → sent by the worker. an email the agents wrote stays a draft until
  the applicant presses send, and one notice per application says it's ready (`0057`); someone can let first emails go
  out by themselves in settings. the applicant's own "approve & send" has a 1 min undo.
- **what an email asks for** (`src/lib/followups.ts`): dates go on the calendar, and a form is filled in only after the
  applicant says yes to it, and only on the school's own site or a system only schools can use (`src/lib/site-trust.ts`).
  nothing follows from an email whose sender Google couldn't confirm (`src/lib/mail-trust.ts`). a saved password is
  used only on the site it was made for (`src/lib/vault.ts`).
- **gmail connection** goes through composio (`COMPOSIO_API_KEY`, `COMPOSIO_GMAIL_AUTH_CONFIG`): applicants connect
  through composio's google-verified app, and every gmail api call goes through composio's proxy. scopes: send, and
  read (`GMAIL_READ=0` drops read). read is what finds verification codes, decisions and school requests; inboxes are
  read every 5 minutes for applicants a school may write to soon, hourly for the rest, or as mail arrives with Gmail
  push ([docs/GMAIL_PUSH.md](docs/GMAIL_PUSH.md)). refresh tokens for our own google app are aes-256-gcm encrypted
  (`TOKEN_ENCRYPTION_KEY`) in `mail_accounts`, which has no user-facing rls policy.
- **calendar**: deadlines and the dates schools email about go on a connected Google Calendar
  (`COMPOSIO_CALENDAR_AUTH_CONFIG`, `lib/calendar-sync.ts`).

## setup (a new environment)

1. **supabase**: create a project (eu-west works well from lagos). run the migrations in `supabase/migrations/` in
   order, then set auth → url configuration (site url and `https://YOUR-HOST/auth/callback`).
2. **env**: copy `.env.example` and fill it in. the list of names is in that file and in `deploy/agent37/env.example`.
3. **host**: production runs on agent37 behind cloudflare; follow [deploy/agent37/README.md](deploy/agent37/README.md).
   the app can still run on vercel, but `vercel.json` only calls the worker once a day: give it an every-minute caller
   such as supabase `pg_cron` (`supabase/cron.sql`, edit the placeholders first).
4. open `/api/health`: `configured` says whether the supabase, anthropic and cron settings are present; `database` and
   `worker` say whether each is answering (the worker shows as down until it has been called for half an hour). then
   sign in.

## local dev

```sh
cp .env.example .env.local   # fill in
npm i
npm run dev
```

checks (CI runs the same on every push and pull request):

```sh
npm run typecheck
npm test                     # vitest; browser tests skip without chromium
TEST_DATABASE_URL=postgres://am:am@localhost/am_test npm test   # adds the database rules (db.test.ts)
```

preview the operator console without a database: `AM_PREVIEW=1 npm run dev`, then `/admin?all=1`. the signed-in pages open
the same way, with made-up data: `AM_PREVIEW_STAGE` picks where the student is (`start`, `cv`, `finding`, `none`, `quiet`,
`paused`, `down`, `essays`, `offers`, `move`; without it, applications are under way). with `move`, `AM_PREVIEW_MOVE` is where
they're going (`canada`, `uk`, `us`, `germany`, `australia`, or `uk-new` for the day they say yes). look at a page you change on a
phone (390 px) and a computer, in light and in dark.

## runbook

- **agent misbehaving**: dashboard ripcord or `insert into ripcords(user_id, scope_kind) values ('<uid>', 'all');`
- **pause all AI**: operator console → agents and system → switches → AI pause.
- **work stopped for someone**: operator console → applications → Stopped, with a restart for every reason
  (`lib/stops.ts`, `lib/restart.ts`).
- **job stuck**: `select * from jobs where status in ('running','failed') order by created_at desc;` stale `running`
  jobs are reclaimed after 10 min, up to `max_attempts`.
- **what did an agent do and why**: `select actor, action, reasoning, context from events where user_id = '<uid>' order by created_at desc;`
- **llm spend**: `select agent, sum(cost_usd) from agent_runs group by agent order by 2 desc;`
- **a scheduled pass failing**: counted by name per hour in `task_failures`, shown on agents and system; the operator
  gets one email per pass a day (`ADMIN_ALERT_EMAIL`).
- **security incidents**: [docs/security/INCIDENT_RESPONSE_PLAN.md](docs/security/INCIDENT_RESPONSE_PLAN.md).
- **backups and restoring**: [docs/BACKUPS.md](docs/BACKUPS.md): what is copied, what isn't (students' files), the drill.
