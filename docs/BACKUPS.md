# Backups and restoring

Checked on 22 December 2026.

## What is backed up

| What | Backed up? | How far back | What a restore loses |
|---|---|---|---|
| The database (accounts, applications, essays, payments, events) | Yes, by Supabase every day (Pro plan) | 7 days | Everything since the last nightly copy: up to 24 hours |
| Applicants' files (`documents`: transcripts, certificates, CVs, letters; about 1,130 files, 1 GB) | Yes, a second copy in Cloudflare R2 (bucket `ivyward-file-copies`), sent within the hour (`src/lib/file-copies.ts`). Supabase's own backups hold the list of files, not the files | A copy stays as long as the file, and 30 days after it is deleted | Files uploaded in the last hour |
| Social images (`social`), and the agents' debug pictures (`runner-debug`) | No | nothing | They can be made again |
| Code, migrations, content | Yes, GitHub | everything | nothing |
| Settings and secrets (`AGENT37_ENV`, Cloudflare, GitHub Actions secrets) | Only where they are set | nothing | They have to be set again by hand |

Point-in-time recovery (restoring to a chosen minute) is a paid add-on, about $100 a month plus a larger database
size. It is not known to be on: look under Database > Backups > Point in Time in the Supabase dashboard.

## Has a restore been tried?

- The **structure** is rebuilt from nothing in every test run with `TEST_DATABASE_URL` set: `tests/db.test.ts` applies all
  the migrations to an empty database and checks the rules.
- The **data** has never been restored. A backup that has never been restored isn't proven. The drill below takes about
  half an hour and costs a few cents to a few dollars (a second project runs while it's checked).

## The drill (twice a year, and before any big change)

1. Supabase dashboard > Database > Backups > **Restore to a new project**. Pick last night's copy. Never restore over
   the live project for a drill: it takes the app down and throws away today's data.
2. Run `scripts/restore-check.sql` in the SQL editor of both projects and compare. The copy should be behind only by what
   happened since the backup, and never have fewer rows in a table that only grows (`events`, `credit_ledger`).
3. In the copy, open one application by hand: its essays, its signed packet, its payments.
4. Delete the copy. It holds real applicants' data.
5. Write the date and the result here.

## If it happens for real

1. Stop the agents first (Admin > stop all), so nothing writes while you decide.
2. One table or a few rows went wrong: restore to a **new** project and copy those rows back. Don't roll everyone back a day.
3. The whole database is lost: restore the newest copy over the live project. The app is down while it runs. Then:
   - apply any migration newer than the copy;
   - payments taken since the copy are in Bachs, not in the database: add them back with
     `record_payment`, which can't credit the same payment twice;
   - applications submitted since the copy will look unsubmitted. **Keep the agents stopped until those are marked**, or
     they could be sent again. The schools' receipts in applicants' email say which.
4. Tell the people affected (`docs/security/INCIDENT_RESPONSE_PLAN.md`).

## How the second copy works

- Once an hour the app compares the `documents` table with the list of copies, sends what's missing (each checked by its
  SHA-256 on arrival) and drops the copies of files an applicant deleted. The result of the last sweep is in
  `billing_settings`, key `file-copies`; a failure shows on Agents and system and emails the operator.
- First filled on 22 December 2026, 19:40 UTC: 1,126 of 1,126 files in under eight minutes, none failed.
- The Cloudflare worker keeps them (`deploy/cloudflare/worker.js`, address `/_copies`). It writes a copy once, never over
  another, and **hands none out**: the app's own secret can't read a document back.
- A dropped copy moves under `deleted/` and the bucket's rule removes it after 30 days.
- If more than 50 copies (or 5%, whichever is more) have no file at once, nothing is dropped and the sweep fails on
  purpose: that may be the accident the copies are for. Look first. If the deletions are right, remove those copies in
  Cloudflare by hand.

## If files are lost

1. Stop the agents (Admin > stop all). Find out what removed them before putting anything back.
2. In Cloudflare: Workers > ivyward > Settings > Variables, add `RESTORE_UNTIL` as plain text with tomorrow's date
   (`2027-01-31`), and deploy. Reading the copies is open until then, to the app's secret only.
3. `node scripts/restore-files.mjs` counts what's missing; with `--for-real` it puts the files back. It never writes over
   a file.
4. Remove `RESTORE_UNTIL` and deploy.
