-- Gmail push notifications (review R4, dec 2026; lib/gmail-push, docs/GMAIL_PUSH.md): each connected inbox's watch,
-- renewed before it ends, and why the last attempt failed when it did. Until this runs and GMAIL_PUSH_TOPIC is set,
-- inboxes are polled as before.
alter table public.mail_accounts add column if not exists watch_expires_at timestamptz;
alter table public.mail_accounts add column if not exists watch_error text;
