-- Creator pilot pay functions. New functions only; creator_qualify and the other existing functions are unchanged.
-- Applied to automaster as migration 20261211171432 on Dec 11, 2026.

create or replace function public.creator_path_filled(p jsonb, path text)
returns boolean language sql immutable set search_path to 'public' as $$
  select case jsonb_typeof(p #> string_to_array(path, '.'))
    when 'string' then trim(p #>> string_to_array(path, '.')) <> ''
    when 'array'  then jsonb_array_length(p #> string_to_array(path, '.')) > 0
    when 'object' then (p #> string_to_array(path, '.')) <> '{}'::jsonb
    when 'number' then true
    when 'boolean' then true
    else false end;
$$;

-- A referred user has finished onboarding: CV uploaded and every required profile field filled.
create or replace function public.creator_onboarding_done(uid uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from documents d where d.user_id = uid and d.kind = 'cv')
     and coalesce((
       select bool_and(creator_path_filled(p.profile, rp))
         from profiles p, creator_pay_settings s, unnest(s.required_paths) rp
        where p.id = uid and s.id = 'pilot'), false);
$$;

-- Qualify referrals under the pilot rule and set dollar earnings with the 14-day hold and the onboarding cap.
-- Also picks up rows the older creator_qualify marked qualified but never priced in dollars.
create or replace function public.creator_qualify_v2(cid uuid, uid uuid)
returns integer language plpgsql security definer set search_path to 'public' as $$
declare
  s creator_pay_settings%rowtype;
  r record;
  earned numeric;
  n int := 0;
  cnt int;
begin
  select * into s from creator_pay_settings where id = 'pilot';
  for r in
    select cr.id, cr.creator_id, cr.status
      from creator_referrals cr join creators c on c.id = cr.creator_id
     where c.status = 'active'
       and (cid is null or cr.creator_id = cid) and (uid is null or cr.user_id = uid)
       and cr.user_id is not null and cr.user_id <> c.user_id
       and cr.release_at is null
       and cr.status in ('pending', 'qualified')
       and (s.pilot_ends_at is null or cr.created_at < s.pilot_ends_at)
       and creator_onboarding_done(cr.user_id)
     order by cr.created_at
     for update of cr
  loop
    select coalesce(sum(earn_usd), 0) into earned from creator_referrals
     where creator_id = r.creator_id and release_at is not null;
    update creator_referrals
       set status = 'qualified',
           qualified_at = coalesce(qualified_at, now()),
           earn_usd = case when earned + s.onboard_usd <= s.onboard_cap_usd then s.onboard_usd else 0 end,
           reason = case when earned + s.onboard_usd <= s.onboard_cap_usd then reason else 'over onboarding cap' end,
           release_at = now() + make_interval(days => s.hold_days)
     where id = r.id;
    n := n + 1;
    select count(*) into cnt from creator_referrals
     where creator_id = r.creator_id and release_at is not null;
    if cnt >= s.bonus_at then
      insert into creator_bonuses (creator_id, kind, amount_usd, release_at)
      values (r.creator_id, 'milestone_' || s.bonus_at, s.bonus_usd, now() + make_interval(days => s.hold_days))
      on conflict (creator_id, kind) do nothing;
    end if;
  end loop;
  return n;
end $$;

-- Add the pack bonus when a referred user's first pack payment is recorded within the window.
create or replace function public.creator_award_packs()
returns integer language plpgsql security definer set search_path to 'public' as $$
declare
  s creator_pay_settings%rowtype;
  n int;
begin
  select * into s from creator_pay_settings where id = 'pilot';
  with firsts as (
    select distinct on (b.user_id) b.user_id, b.reference, b.created_at
      from billing_events b where b.kind = 'pack' and b.user_id is not null
     order by b.user_id, b.created_at
  ), done as (
    update creator_referrals cr
       set pack_usd = s.pack_usd, pack_reference = f.reference, pack_at = f.created_at,
           pack_release_at = f.created_at + make_interval(days => s.hold_days), pack_status = 'held'
      from firsts f, creators c
     where cr.user_id = f.user_id and c.id = cr.creator_id and c.status = 'active'
       and cr.user_id <> c.user_id
       and cr.status <> 'duplicate' and cr.pack_status = 'none'
       and f.created_at >= cr.created_at
       and f.created_at <= cr.created_at + make_interval(days => s.pack_window_days)
       and not exists (select 1 from creator_referrals x where x.pack_reference = f.reference)
    returning 1
  )
  select count(*)::int into n from done;
  return n;
end $$;

-- Move held money to released once the hold has passed.
create or replace function public.creator_release_due()
returns integer language plpgsql security definer set search_path to 'public' as $$
declare a int; b int;
begin
  update creator_referrals set pack_status = 'released'
   where pack_status = 'held' and pack_release_at <= now();
  get diagnostics a = row_count;
  update creator_bonuses set status = 'released' where status = 'held' and release_at <= now();
  get diagnostics b = row_count;
  return a + b;
end $$;

-- Mark a refunded or failed pack payment so its bonus is not paid.
create or replace function public.creator_pack_refunded(ref text)
returns integer language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  update creator_referrals set pack_status = 'refunded' where pack_reference = ref and pack_status in ('held','released');
  get diagnostics n = row_count;
  return n;
end $$;

-- Dollar balance per creator: held (in the 14-day check), released (payable), already withdrawn.
create or replace function public.creator_balance_usd(cid uuid)
returns table(creator_id uuid, onboarded integer, packs integer, held_usd numeric, released_usd numeric, withdrawn_usd numeric, payable_usd numeric)
language sql stable security definer set search_path to 'public' as $$
  with r as (
    select c.id cid,
      (select count(*) from creator_referrals x where x.creator_id = c.id and x.release_at is not null)::int onboarded,
      (select count(*) from creator_referrals x where x.creator_id = c.id and x.pack_status in ('held','released'))::int packs,
      (select coalesce(sum(x.earn_usd),0) from creator_referrals x where x.creator_id = c.id and x.release_at > now())
      + (select coalesce(sum(x.pack_usd),0) from creator_referrals x where x.creator_id = c.id and x.pack_status = 'held')
      + (select coalesce(sum(b.amount_usd),0) from creator_bonuses b where b.creator_id = c.id and b.status = 'held') held,
      (select coalesce(sum(x.earn_usd),0) from creator_referrals x where x.creator_id = c.id and x.release_at <= now())
      + (select coalesce(sum(x.pack_usd),0) from creator_referrals x where x.creator_id = c.id and x.pack_status = 'released')
      + (select coalesce(sum(b.amount_usd),0) from creator_bonuses b where b.creator_id = c.id and b.status = 'released') released,
      (select coalesce(sum(w.amount_usd),0) from creator_withdrawals w where w.creator_id = c.id and w.status in ('pending','paid')) withdrawn
    from creators c where cid is null or c.id = cid
  )
  select cid, onboarded, packs, held, released, withdrawn, greatest(released - withdrawn, 0) from r;
$$;

-- Run the pilot steps. Call this hourly (app cron or pg_cron).
create or replace function public.creator_pilot_tick()
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare q int; p int; r int;
begin
  q := creator_qualify_v2(null, null);
  p := creator_award_packs();
  r := creator_release_due();
  return jsonb_build_object('qualified', q, 'packs', p, 'released', r);
end $$;

revoke all on function public.creator_onboarding_done(uuid) from public, anon, authenticated;
revoke all on function public.creator_qualify_v2(uuid, uuid) from public, anon, authenticated;
revoke all on function public.creator_award_packs() from public, anon, authenticated;
revoke all on function public.creator_release_due() from public, anon, authenticated;
revoke all on function public.creator_pack_refunded(text) from public, anon, authenticated;
revoke all on function public.creator_balance_usd(uuid) from public, anon, authenticated;
revoke all on function public.creator_pilot_tick() from public, anon, authenticated;
