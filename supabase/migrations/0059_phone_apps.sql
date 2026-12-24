-- the Ivyward apps for iPhone and Android (december 2026). nothing here changes what the website does, and it is safe to
-- run twice. to undo: move any runner_mode 'phone' rows back to 'cloud', put the old check back, and drop the four new
-- tables and the two new columns.

-- ---- 1. a school's form can be filled in on the applicant's own phone, inside the app (src/lib/phone.ts) ----
alter table public.applications drop constraint if exists applications_runner_mode_check;
alter table public.applications add constraint applications_runner_mode_check check (runner_mode in ('cloud', 'extension', 'phone'));

-- ---- 2. each copy of the app someone is signed in to ----
-- one row per install, so signing in as someone else on the same phone moves the row: two people's alerts never share one
create table if not exists public.app_installs (
  install_id    uuid primary key,                -- made by the app when it first opens. not the phone's own identifier
  user_id       uuid not null references public.profiles(id) on delete cascade,
  platform      text not null check (platform in ('ios', 'android')),
  app_version   text not null,
  os_version    text,
  fills_forms   boolean not null default false,  -- this version can fill in a school's form
  push_token    text,                            -- null until they turn notifications on
  push_env      text not null default 'production' check (push_env in ('production', 'sandbox')),
  start_token   text,                            -- iPhone: lets us put a form's progress on the Lock Screen
  created_at    timestamptz not null default now(),
  last_seen_at  timestamptz not null default now(),
  signed_out_at timestamptz
);
create index if not exists app_installs_user on public.app_installs (user_id) where signed_out_at is null;
create unique index if not exists app_installs_push on public.app_installs (push_token) where push_token is not null;

-- ---- 3. an application's progress on the Lock Screen (iPhone's Live Activities) ----
create table if not exists public.app_activities (
  push_token     text primary key,
  user_id        uuid not null references public.profiles(id) on delete cascade,
  application_id uuid not null references public.applications(id) on delete cascade,
  install_id     uuid not null references public.app_installs(install_id) on delete cascade,
  sent           jsonb,                          -- what it shows now, so nothing is sent twice
  created_at     timestamptz not null default now(),
  ended_at       timestamptz
);
create index if not exists app_activities_open on public.app_activities (application_id) where ended_at is null;
create index if not exists app_activities_user on public.app_activities (user_id);
create index if not exists app_activities_install on public.app_activities (install_id);

-- ---- 4. notices that also go to the phone ----
alter table public.notifications add column if not exists pushed_at timestamptz;
-- everything raised before the apps existed counts as sent, so nobody's first sign-in brings a year of alerts
update public.notifications set pushed_at = now() where pushed_at is null;
create index if not exists notifications_to_push on public.notifications (created_at) where pushed_at is null and resolved_at is null;
-- what they want on their phone: {"kinds": {"news": false}, "quiet": [22, 7]}. empty: the defaults in src/lib/push.ts
alter table public.profiles add column if not exists push_prefs jsonb not null default '{}'::jsonb;
-- when they said yes, in the app, to their details being read by the AI that does the work (Apple asks for that yes)
alter table public.profiles add column if not exists ai_agreed_at timestamptz;

-- ---- 5. bought in the App Store or on Google Play ----
-- one row per store transaction, whoever tells us first (the app, or the store). its credits go through record_payment,
-- which is what stops one purchase from being counted twice
create table if not exists public.store_purchases (
  transaction_id text primary key,
  store          text not null check (store in ('apple', 'google')),
  original_id    text not null,                  -- a subscription's first transaction: its renewals share it
  user_id        uuid references public.profiles(id) on delete set null,
  product        text not null,
  kind           text not null check (kind in ('pack', 'pro')),
  environment    text not null,
  amount         numeric,
  currency       text,
  purchased_at   timestamptz not null,
  expires_at     timestamptz,
  refunded_at    timestamptz,
  created_at     timestamptz not null default now()
);
create index if not exists store_purchases_user on public.store_purchases (user_id, purchased_at desc);
create index if not exists store_purchases_original on public.store_purchases (original_id);

-- the store gave the money back: what's left of the purchase goes too, all in one step. safe to run twice. returns whether
-- this call did it
create or replace function public.store_refund(txn text) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  p store_purchases%rowtype;
begin
  select * into p from store_purchases where transaction_id = txn for update;
  if not found or p.refunded_at is not null then return false; end if;
  update store_purchases set refunded_at = now() where transaction_id = txn;
  update credit_grants set remaining = 0, expires_at = now() where reference = p.store || ':' || txn;
  if p.kind = 'pro' and p.expires_at > now() then
    update profiles set plan_until = now(), plan_cancelled_at = coalesce(plan_cancelled_at, now()) where id = p.user_id and bachs_subscription is null;
  end if;
  return true;
end $$;
revoke all on function public.store_refund(text) from public, anon, authenticated;

-- ---- 6. Sign in with Apple: the key Apple wants back when the account is deleted, encrypted ----
create table if not exists public.apple_accounts (
  user_id     uuid primary key references public.profiles(id) on delete cascade,
  refresh_enc text not null,
  created_at  timestamptz not null default now()
);

-- all of it is read and written by the server only
alter table public.app_installs enable row level security;
alter table public.app_activities enable row level security;
alter table public.store_purchases enable row level security;
alter table public.apple_accounts enable row level security;
revoke all on public.app_installs, public.app_activities, public.store_purchases, public.apple_accounts from anon, authenticated;
