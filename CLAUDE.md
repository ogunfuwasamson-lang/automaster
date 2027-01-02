# Working on Ivyward

Read [README.md](README.md) for what the product does, and [docs/CODEBASE_MAP.md](docs/CODEBASE_MAP.md) to find the
file you need. This page is the rules.

## Always

- **Update the docs in the same pull request as the change.** README.md for anything a person setting up or running
  Ivyward would notice, `docs/CODEBASE_MAP.md` for a module added, moved or removed, `deploy/agent37/README.md` for
  hosting and settings, `docs/security/` for a security change, `.env.example` and `deploy/agent37/env.example` for a new
  setting. `tests/docs.test.ts` fails when the map misses a file in `src/lib` or `src/agents`, when a doc names a file
  that's gone, or when the newest migration isn't mentioned.
- Run `npm run typecheck`, `npm run lint` and `npm test` before a pull request. Set
  `TEST_DATABASE_URL=postgres://am:am@localhost/am_test` to include the database rules.
- A fix comes with the test that would have caught it.

## Never

- Commit a secret, or print one in a log, a test or a reply.
- Submit an application, or let the code submit one, without the applicant's signed packet. The database refuses it too.
- Invent a fact about an applicant, or a deadline, fee or requirement about a school. If the official page doesn't say,
  the app says it doesn't know.
- Copy an applicant's details into a test, an eval case or a doc.
- Apply a migration, delete data or raise a cost in production without the founder's yes.

## How things work here

- **A push to `main` deploys** once CI has passed (CI about 9 minutes, then `Deploy to Agent37` about 6). Migrations are not applied by the
  deploy: apply each new file in `supabase/migrations/` by hand, before the code that needs it goes live.
- **Lists stop at 1,000 rows** in Supabase. Read long ones with `every()` and split long id lists with `chunks()`, both in
  `src/lib/paging.ts`.
- **Anything that takes time is a job** (`src/lib/queue.ts`). A recurring pass goes in `src/app/api/worker/route.ts` behind
  `due("name")`, with its clock in `src/lib/worker-schedule.ts` and its name in `src/lib/pass-failures.ts`.
- **Every model call goes through `src/lib/llm.ts`**, so it's metered and budget-checked. When the AI account runs out, work
  waits (`src/lib/ai-health.ts`): never treat an outage as "no answer", and tell people the agents are paused.
- **Money changes happen in one database step** (`record_payment`), so a retry can't charge or credit twice.
- **Dates**: `src/lib/deadline.ts` is the only place that picks a deadline. Everything else asks it.
- **Whose turn it is**: `src/lib/who-next.ts` and `src/lib/portal-progress.ts`. A stop on our side is never shown as the
  applicant's task.
- **The home page** says what `src/lib/home-screen.ts` decides: change the words or the order there, with a test, not in the
  components.
- See signed-in screens without an account: `AM_PREVIEW=1 npm run dev` (`AM_PREVIEW_STAGE` is `start`, `cv`, `finding`, `none`,
  `quiet`, `paused`, `down`, `essays`, `offers` or `move`; `/admin?all=1` for the operator console).

## Words

- British spelling. "Programme", except in an official name (Fulbright Foreign Student Program).
- "Application form", not "portal", unless it's a named system or the search term people type.
- No internal names on screen: recon, red team, runner, closer. Say what the agent does.
- Plain and short, for someone reading English as a second language on a phone.
- Never promise an admission or a visa. No invented reviews or numbers.
