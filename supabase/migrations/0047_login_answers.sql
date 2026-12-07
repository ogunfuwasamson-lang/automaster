-- each portal login's security answers, saved with the login (review S8, dec 2026). They were worked out from the
-- encryption key, so changing the key would have changed the answers on every portal account the agents had made.
-- Now they're kept, encrypted like the password: lib/vault saves them for new logins, the daily re-key pass
-- (lib/rekey) for older ones, and Agents and system shows when every login has them.
alter table public.portal_accounts add column if not exists answers_enc text;
