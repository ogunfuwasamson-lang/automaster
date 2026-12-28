# Ivyward security audit, November 2026

Scope: the Ivyward repository (Next.js 15 app, Supabase Postgres, job worker, cloud and Chrome-extension form runners,
billing with Bachs, Gmail/Calendar through Composio, email through Resend at the time) and its deployment (Vercel at the
time; Agent37 behind Cloudflare since, see `deploy/agent37`). Method: code inspection of every API route, migration and agent; targeted tests
for each suspected issue; fixes with regression tests; full suite, lint and dependency audit afterwards.

This one document covers the architecture, threat model, attack surface, findings, fixes, tests and the risks
left open; incident handling is in `INCIDENT_RESPONSE_PLAN.md`. Nothing here was tested against production data.

## 1. Architecture and trust boundaries

| Component | Trust boundary | Holds |
|---|---|---|
| Browser (applicant) | untrusted | session cookie (Supabase), nothing else |
| Next.js app (pages, 63 API routes) | server, holds service-role key | all secrets, via environment variables |
| Supabase Postgres | RLS on every table; the browser has select-only policies on its own rows | profiles, applications, documents, encrypted portal logins and mail tokens |
| Job worker (`/api/worker`, `/api/runner/work`) | bearer `CRON_SECRET`, compared in constant time | runs agents and the cloud browser |
| Reading desk (`/api/worker/desk`, temporary) | 404 unless `billing_settings.reading_desk` holds the SHA-256 of the key sent and an end time that hasn't passed; compared in constant time; shut for good on 31 December 2026 | hands over one waiting paper at a time (never a passport, never for someone who paused their agents), logs each to the applicant's activity |
| Cloud browser (Playwright/Chromium) | loads untrusted school pages and links | portal cookies for one run |
| Chrome extension | per-device bearer token, stored hashed (sha256), max 5 live per user | acts in the applicant's own browser |
| Bachs webhooks | HMAC-SHA256 signature, 5-minute replay window, idempotent by reference | payment state |
| Anthropic API | outbound only | prompts contain profile data |
| Agent37 front door (new) | trusts host/country only with `FRONT_PROXY_SECRET` from the Cloudflare worker | none |

Sensitive assets, highest first: service-role key and other server secrets; encrypted portal passwords and Gmail
tokens (AES-GCM, key in env); applicant documents and profile (personal data, optional sensitive categories);
payment state and submission credits; admin flag.

## 2. Threat model (summary)

Attackers considered: anonymous visitor; signed-in applicant probing other users' data; bot farming free credits;
malicious school page or email link reaching the agents' browser (prompt injection, SSRF); a leaked extension token;
a forged payment webhook; an expensive-operation flood (denial of wallet).

Existing controls verified to work (by reading the code and, where marked, by tests):

- Users cannot update their own `profiles` row from the browser at all (policy dropped in 0007), so plan, admin flag,
  budget and credits are server-only. Test: `db.test.ts` "applicants can't grant or spend credits themselves".
- Every `[id]` route filters by the signed-in user (applications, documents, messages, threads, live sessions,
  logins, lessons, reports, approvals, artifacts). Reviewed one by one.
- Cron and runner endpoints compare secrets with `timingSafeEqual`.
- Bachs webhooks: signature, timestamp window, and one `billing_events` row per reference (duplicate = no-op).
- Payment amounts are checked against the real price (90% floor), so an edited checkout can't buy credits cheaply.
- Submission credits are spent in Postgres with row locks; two runners racing for the last credit get one each of
  "credit" and "none". Test: `db.test.ts` "submission packs".
- Signup: Cloudflare Turnstile; referral rewards capped per inviter.
- AI spend: per-user monthly budgets plus a global breaker that pauses all AI work on credit or key errors.
- Extension tokens are random, stored as sha256, revocable, at most 5 live per user.
- Portal passwords and mail tokens are encrypted; ID numbers (passport, national ID, bank) are never stored and the
  form filler leaves those fields to the applicant.

## 3. Findings and fixes

| # | Severity | Finding | Fix | Test |
|---|---|---|---|---|
| 1 | P1 (on a single VM) | **SSRF from the cloud browser and the crawler.** Links from school pages and emails were loaded without checking the address; on a VM that shares its network with the app, a link to `http://127.0.0.1:3001/...` or cloud metadata (`169.254.169.254`) would be reachable. | `lib/net-guard.ts`: refuses non-http(s), loopback, private, link-local, CGNAT and multicast addresses, and names that resolve to them. Every browser context routes requests through it; the crawler uses `safeFetch`, which re-checks each redirect hop. | `security.test.ts` (private ranges, metadata, `file:`, names resolving to loopback) |
| 2 | P2 | **Open redirect after sign-in.** `next=/\evil.com` passed the "starts with / and not //" check; browsers treat `\` as `/`. | `lib/safe-redirect.ts`: only same-site paths, no backslashes or whitespace. | `security.test.ts` (8 bypass spellings) |
| 3 | P2 | **Inbox flooding through the public alerts form.** Each POST re-sent the confirmation email to any address. | One confirmation per address per day. | covered by code review; honeypot already present |
| 4 | P2 | **No browser security headers.** Pages could be framed (clickjacking), no HSTS, no nosniff. | `next.config.ts`: `X-Frame-Options`/`frame-ancestors 'self'` (except `/embed/*`, which is meant to be framed), HSTS, nosniff, referrer policy, permissions policy (microphone for voice only). | build output |
| 5 | P2 | **Vulnerable image library.** `sharp` with libvips/libheif/librsvg advisories. | Upgraded (`npm audit fix`). | `npm audit --omit=dev` |
| 6 | P3 | **Host and country spoofing behind a proxy (new hosting).** | The Agent37 front door accepts the forwarded host and country only with the proxy secret, strips client copies, and rewrites redirects. | manual test, documented in `deploy/agent37/README.md` |
| 7 | P3 | **No CI gate.** Regressions could ship unnoticed. | `.github/workflows/ci.yml`: types, lint, 177 tests (incl. real-Postgres RLS and billing races), dependency audit. | the workflow itself |

## 4. Results

- Full suite: 177 tests pass (18 files), including the new security and billing tests. One upload test is
  timing-sensitive under full load and passes on its own.
- Type check and lint clean; production build succeeds.
- `npm audit --omit=dev`: one remaining high (postcss inside Next's own build tooling; build-time only, fixed by the
  next Next.js upgrade).

## 5. Remaining risks and recommended next steps

- **Prompt injection through school pages and emails.** Agents read untrusted text. Mitigations in place: actions
  that spend money or submit need the applicant's signed packet and the dial; sends have an undo window; the
  browser can't reach internal addresses. Since 23 December an action an email asks for
  waits for the applicant's yes (section 6). Keep tool permissions narrow.
- **Content Security Policy.** Written and reporting; not yet blocking. See section 6 for the switch.
- **Rate limiting** is per-user (budgets) and per-form (honeypot, Turnstile, daily email cap), not per-IP at the
  edge. Behind Cloudflare, enable its free rate-limiting rule on `/api/*` (e.g. 120 requests/minute per IP).
- **Secrets rotation.** No secret was found in the repository or history scan. `CRON_SECRET` and the Supabase
  service-role key were copied between Vercel and Agent37 during the move. `CRON_SECRET` is now made new on every deploy
  (`deploy/agent37/deploy.sh`); for the Supabase key see section 6.
- **Postcss in Next's tooling**: clears with the next Next.js minor upgrade.

## 6. Since this report

- **7 Dec 2026, the review's security items (S1–S9):** the worker's secret is sent only to the app's own address, never
  a request's host (`lib/kick.ts`); deadline-alert sign-ups can't flood an inbox (`lib/alert-limits.ts`); a script
  policy on the signed-in pages, report-only first (`lib/csp.ts`, reports to `/api/csp-report`); limits on the public
  endpoints that write (`lib/rate-limit.ts`); public addresses match whole segments (`lib/public-paths.ts`); retention
  periods applied daily and stated on the privacy page (`lib/retention.ts`); operator alert emails leave out personal
  details (`lib/redact.ts`); a key per job and a way to change the encryption key (`lib/crypto.ts`, `lib/rekey.ts`);
  deleting an account removes every stored file (`lib/delete-account.ts`). Chrome extension keys unused for 60 days
  stop working (`lib/key-age.ts`).
- **12 Dec 2026:** three trigger functions (`handle_new_user`, `events_append_only`, `rls_auto_enable`) were taken off
  the public API by revoking EXECUTE from `public`, `anon` and `authenticated` (`0053_lock_trigger_functions.sql`).
  Supabase's security advisor still lists, for later: nine functions without a fixed `search_path`, `pg_net` in the
  public schema, and leaked-password protection off.
- **22 Dec 2026, the December audit:**
  - **WhatsApp accounts.** Any phone that sent a valid five-character link code was joined to that account and could ask
    for a sign-in link; the codes never changed. Codes are now eight random characters, work once, stop after a few wrong
    tries, and the account's owner is emailed when a number is linked (`lib/whatsapp-rules.ts`,
    `lib/whatsapp-server.ts`). No misuse was found.
  - **Signatures.** Essays lock once signed, and nothing is sent if one changed since; a WhatsApp signature counts only
    for the exact packet that was offered.
  - **Database rules.** The browser roles lose the agents' run records and the open funding catalogue; every function has
    a fixed `search_path` (`0055_access_rules_and_indexes.sql`); uploads are limited to 10 MB of readable file types
    (`0056_storage_limits.sql`).
  - **Staff routes** share one check, `lib/staff.ts`, and a test reads every handler to make sure it comes first.
  - **Emailed stop links** ask before they act, because mail scanners open links.
  - **Framing.** Agent37 replaces our `frame-ancestors` rule on the live site; the Cloudflare worker now sets it.
  - **Made-up addresses.** The agents refuse an application address whose host doesn't exist (`lib/net-guard.ts`).
- **23 Dec 2026, asking first:**
  - **Forms from emails.** The agents fill in a form an email links to only after the applicant says yes to that form on
    that site, and only on the school's own site or a system only schools can use (`lib/site-trust.ts`,
    `lib/school-sites.ts`). If the page moves to another site, nothing is filled in there.
  - **Who an email is from.** Spam is never read, and nothing follows from an email whose sender Google couldn't confirm
    (`lib/mail-trust.ts`).
  - **Saved passwords** go only to the site they were made for (`lib/vault.ts`), and the agents' site check now stops a
    run by default (`RUNNER_SITE_GUARD`).
  - **Emails the agents write** to a school, a supervisor or a referee wait for the applicant's yes
    (`0057_ask_before_first_emails.sql`); an account that chose otherwise keeps its choice.
  - **What applicants share.** An application link, an office's address or a waiver form that one applicant brought goes to
    others only when it's on the school's own site, on a system only schools can use, or checked by Ivyward
    (`lib/school-memory.ts`). One person's link never takes the place of a working one.
  - **The live browser** closes at a page that asks for a card, refuses a card number typed anywhere, and keeps what's
    typed encrypted for the moment before it's used (`lib/live.ts`, `lib/live-rules.ts`).
  - **Public endpoints.** `/mcp` takes at most ten messages in a request and 600 lookups in ten minutes from one network;
    the matcher takes 200 searches.
  - **Private addresses** written as IPv6 are recognised in every form (`lib/net-guard.ts`).
  - **Sign-in links** aren't used up by being opened: the page sends itself on, which mail scanners and chat previews
    don't do (`app/auth/confirm`). Signing out takes a POST.
  - **Deploys** wait for CI, and the deploy tool is pinned to one version.
  - **Deleting an account** ends a Pro subscription first, and deletes nothing if that fails (`lib/delete-account.ts`).
  - **Visits from the EU, the EEA, the UK and Switzerland** are counted without a cookie (`lib/visits.ts`).
  - **Statements about AI or outside help** on a form are never ticked for the applicant, and what they sign says AI helped
    (`lib/attest.ts`, `ABOUT_HELP` in `lib/fillsheet.ts`).
- **23 Dec 2026, the phone apps' side of the server** (`docs/APP_API.md`):
  - **Signing in.** The apps send a Supabase session as a bearer key, checked with Supabase on every request exactly like
    the website's cookie (`lib/bearer.ts`). The Chrome extension's keys never count as one. Codes by email share the
    website's limits, and the answer is the same whether or not the address has an account.
  - **Whose is it.** Every read goes through the applicant's own database rules; the new tables (`app_installs`,
    `app_activities`, `store_purchases`, `apple_accounts`) can't be written from a browser or a phone at all
    (`0059_phone_apps.sql`).
  - **Private numbers.** A passport or ID number is typed into the school's page by the phone and never sent here. Boxes that
    look private are left out of what the agents learn, and the app masks the kept numbers in everything it does send.
  - **Buying.** A purchase counts only with Apple's signature, for this app, bought by this account, once
    (`lib/apple-store.ts`).
  - **Connecting Gmail or a calendar from the app** needs a secret that never leaves the phone, so a stolen redirect is
    useless; a trip lasts 15 minutes (`lib/app/connect.ts`).
  - **Deleting an account** tells Apple they're gone too (`lib/apple-account.ts`).
  - **AI.** The app names who reads what people add, and goes no further without a clear yes (`profiles.ai_agreed_at`).
- **Email** goes out through whichever of Unosend, Amazon SES, Resend and Brevo have keys set, in turn (`lib/mailer.ts`).
- **Applicants' files** have a second copy in Cloudflare R2 that the app can write and list but not read
  (`docs/BACKUPS.md`).
- **Supabase keys.** Since 22 December 2026, 18:38 UTC, pages carry the publishable key instead of the older `anon` key,
  and the server uses a new secret key from the GitHub secret `SUPABASE_SERVICE_ROLE_KEY`. The older `anon` and
  `service_role` keys were switched off in Supabase on 23 December 2026, 19:13 UTC. Two things still used them: the
  social branch's upload workflows (moved to the new key first) and an old copy of the app on Vercel, whose daily run
  stopped with them.
- **The scheduler's secret** (`CRON_SECRET`) is made new by every deploy and written down nowhere.
- **Leaked passwords** are refused by Supabase since 22 December 2026.
- **Still open:** `CSP_ENFORCE=1` after a week of clean reports; the last clean-up of the Supabase and Vercel moves; `pg_net` in the public schema; the extension's
  permission for every site (narrowing it means asking per school site and losing screenshots there).
