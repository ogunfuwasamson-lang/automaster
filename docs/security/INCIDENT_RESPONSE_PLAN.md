# Incident response

## Severity

- **Sev 1**: applicant data exposed or altered by someone else; a secret leaked; payments or submissions made without
  the applicant's consent. Act now, any hour.
- **Sev 2**: a feature abused at scale (spam, credit farming, AI spend spike); the site down. Same day.
- **Sev 3**: a weakness found with no sign of use. Next working day.

## Stop the bleeding (minutes)

| Situation | Switch |
|---|---|
| Agents doing something wrong for everyone | Admin > stop all agents (ripcord `all`), or set `ai_paused_until` in `billing_settings` to a future time: every AI call stops and queued jobs wait |
| One applicant's account misbehaving or compromised | Pull that user's ripcord; revoke their extension tokens (`runner_tokens.revoked_at`); sign them out in Supabase Auth |
| Secret leaked | Rotate it at the provider, update it in the repository's Actions secrets (`AGENT37_ENV`, or its own secret when it has one: `deploy/agent37/README.md`) and in Cloudflare for `FRONT_PROXY_SECRET`, then run "Deploy to Agent37". Service-role key: Supabase > API > roll key. `TOKEN_ENCRYPTION_KEY`: put the old one in `TOKEN_ENCRYPTION_KEY_OLD` first and the daily re-key pass (`src/lib/rekey.ts`) moves everything to the new key; without the old key, saved school logins and mail tokens can't be read, so applicants reconnect Gmail and re-enter logins |
| Payment webhook forged or replayed | Rotate `BACHS_WEBHOOK_SECRET`; `billing_events` shows every applied reference; reverse wrongly granted credits with a `credit_ledger` row (`reason = 'refund'`) |
| Abuse of a public form | The alerts and ambassador endpoints can be disabled by removing their route files and redeploying; enable a Cloudflare rate-limit rule |

## Investigate

1. The `events` table is append-only and records who did what (`actor`: user, agent, system) with context.
2. `agent_runs` holds every model call (input, output, cost) for agent behaviour questions.
3. `billing_events` and `credit_ledger` explain every payment and credit.
4. Hosting logs: `GET /v1/instances/{id}/logs` on Agent37; the Worker's logs in Cloudflare; the database's in Supabase.
5. `task_failures` counts every scheduled pass and swallowed error by name and hour (operator console, agents and system).

## Recover and report

- Restore altered rows from Supabase's daily copy: into a new project, then copy the rows back (`docs/BACKUPS.md`). It can be up to
  a day old, and students' files aren't in it.
- Tell affected applicants what happened, what data, and what they should do (reconnect Gmail, change a portal
  password) within 72 hours of knowing; for EU/UK applicants this is also the GDPR deadline for notifying the
  regulator when there's risk to people.
- Write down the cause, the fix, and the test that stops it coming back, and add that test to CI.
