-- Creator pilot pay (Dec 2026). Additive only: new table, new nullable/defaulted columns.
-- Applied to automaster as migration 20261211171405 on Dec 11, 2026.
create table if not exists public.creator_pay_settings (
  id text primary key default 'pilot',
  onboard_usd numeric(10,2) not null default 0.50,
  pack_usd numeric(10,2) not null default 2.00,
  hold_days integer not null default 14,
  pack_window_days integer not null default 60,
  bonus_usd numeric(10,2) not null default 5.00,
  bonus_at integer not null default 25,
  onboard_cap_usd numeric(10,2) not null default 100.00,
  min_payout_usd numeric(10,2) not null default 5.00,
  required_paths text[] not null default array['goals.study_level','preferences.regions','goals.fields','identity.citizenship','funding.need'],
  pilot_ends_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.creator_pay_settings enable row level security;
insert into public.creator_pay_settings (id) values ('pilot') on conflict (id) do nothing;

alter table public.creator_referrals
  add column if not exists earn_usd numeric(10,2) not null default 0,
  add column if not exists release_at timestamptz,
  add column if not exists pack_usd numeric(10,2) not null default 0,
  add column if not exists pack_reference text,
  add column if not exists pack_at timestamptz,
  add column if not exists pack_release_at timestamptz,
  add column if not exists pack_status text not null default 'none';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'creator_referrals_pack_status_chk') then
    alter table public.creator_referrals add constraint creator_referrals_pack_status_chk
      check (pack_status in ('none','held','released','refunded','void'));
  end if;
end $$;
create unique index if not exists creator_referrals_pack_reference_uq
  on public.creator_referrals (pack_reference) where pack_reference is not null;

create table if not exists public.creator_bonuses (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.creators(id) on delete cascade,
  kind text not null,
  amount_usd numeric(10,2) not null,
  earned_at timestamptz not null default now(),
  release_at timestamptz not null,
  status text not null default 'held' check (status in ('held','released','void')),
  unique (creator_id, kind)
);
alter table public.creator_bonuses enable row level security;

alter table public.creator_withdrawals
  add column if not exists amount_usd numeric(10,2),
  add column if not exists currency text,
  add column if not exists fx_rate numeric(18,6),
  add column if not exists amount_local numeric(18,2);
