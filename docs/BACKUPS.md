# Backups and restoring

Checked on 22 December 2026.

## What is backed up

| What | Backed up? | How far back | What a restore loses |
|---|---|---|---|
| The database (accounts, applications, essays, payments, events) | Yes, by Supabase every day (Pro plan) | 7 days | Everything since the last nightly copy: up to 24 hours |
| Files in Storage: students' transcripts, certificates, CVs, letters (`documents`, about 1,200 files, 1 GB) and social images (`social`) | **No.** Supabase's backups hold the list of files, not the files | nothing | A deleted or overwritten file is gone |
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

## The gap to close

Students' files need a nightly copy somewhere other than Supabase. It isn't built: it needs a storage account
and the founder's yes to where students' documents may be kept.
