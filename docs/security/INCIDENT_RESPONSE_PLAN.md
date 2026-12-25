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
| A phone lost or stolen, or someone else in an applicant's app | Sign them out in Supabase Auth: the app's session ends with the website's, within the hour at most. To stop alerts on that phone at once, set `signed_out_at` and clear `push_token` on its row in `app_installs`. Passport and ID numbers are only on the phone, behind its Face ID or passcode |
| One of Apple's two keys leaked (`APPLE_SIGNIN_KEY`, `APPLE_PUSH_KEY`) | Revoke it at developer.apple.com > Keys, make a new one, and update the secret and its key id. Nobody is signed out. Until then alerts wait, and an account deleted in the meantime isn't handed back to Apple |
| Google's service account leaked (`GOOGLE_APP_ACCOUNT`) | Delete that key in Google Cloud > IAM > Service accounts, make a new one and update the secret. It can look up and refund Play purchases and send alerts to Android phones, so check Play Console > Order management for refunds nobody asked for. Until it's replaced, alerts wait and nothing can be bought in the Android app |
| Payment webhook forged or replayed | Rotate `BACHS_WEBHOOK_SECRET`; `billing_events` shows every applied reference, and `store_purchases` every one from Apple (each must carry Apple's own signature, so there's no key of ours to leak) and Google (a notice only says which purchase to look up with Google; rotate `GOOGLE_PLAY_PUSH_TOKEN` if forged ones keep coming); reverse wrongly granted credits with a `credit_ledger` row (`reason = 'refund'`) |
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
