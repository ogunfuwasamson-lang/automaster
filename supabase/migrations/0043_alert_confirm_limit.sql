-- deadline-alert sign-ups: how many confirmation emails an address that hasn't confirmed has been sent (review S2,
-- dec 2026). The sign-up form is public, so an unconfirmed address gets at most one a day and three in all
-- (lib/alert-limits). Until the address confirms, last_sent_at holds the time of its last confirmation email; from
-- then on it is the monthly email's, as before.
alter table public.alert_subscribers add column if not exists confirm_sends integer not null default 0;
