-- audit, 23 dec 2026: money follows what really happened.
-- 1. creators: a sign-up the operator marks as not genuine stops counting everywhere. Rejecting it changed its status
--    only, so its onboarding money, its pack money and its part in the milestone bonus still paid out. Putting it back
--    (status 'pending', release_at cleared) counts it again once it qualifies.
-- 2. applicants: the free submission from before the credit wallet comes back when the application it was kept for never
--    went in (credits set aside already did: release_credits, 0034).
-- (undo: run 0049's three functions again and drop release_free_submission; no data is changed here)

create or replace function public.creator_award_packs()
returns integer language plpgsql security definer set search_path = public, extensions, pg_temp as $$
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
       and cr.status not in ('duplicate', 'rejected') and cr.pack_status = 'none'
       and f.created_at >= cr.created_at
       and f.created_at <= cr.created_at + make_interval(days => s.pack_window_days)
       and not exists (select 1 from creator_referrals x where x.pack_reference = f.reference)
    returning 1
  )
  select count(*)::int into n from done;
  return n;
end $$;

-- the milestone bonus counts genuine sign-ups only, and is held back while there are too few of them
create or replace function public.creator_balance_usd(cid uuid)
returns table(creator_id uuid, onboarded integer, packs integer, held_usd numeric, released_usd numeric, withdrawn_usd numeric, payable_usd numeric)
language sql stable security definer set search_path = public, extensions, pg_temp as $$
  with ok as (
    select * from creator_referrals x where (cid is null or x.creator_id = cid) and x.status not in ('rejected', 'duplicate')
  ), bonus as (
    select b.* from creator_bonuses b
     where (cid is null or b.creator_id = cid)
       and (b.kind !~ '^milestone_[0-9]+$'
            or (select count(*) from ok where ok.creator_id = b.creator_id and ok.release_at is not null) >= substring(b.kind from '[0-9]+$')::int)
  ), r as (
    select c.id cid,
      (select count(*) from ok x where x.creator_id = c.id and x.release_at is not null)::int onboarded,
      (select count(*) from ok x where x.creator_id = c.id and x.pack_status in ('held','released'))::int packs,
      (select coalesce(sum(x.earn_usd),0) from ok x where x.creator_id = c.id and x.release_at > now())
      + (select coalesce(sum(x.pack_usd),0) from ok x where x.creator_id = c.id and x.pack_status = 'held')
      + (select coalesce(sum(b.amount_usd),0) from bonus b where b.creator_id = c.id and b.status = 'held') held,
      (select coalesce(sum(x.earn_usd),0) from ok x where x.creator_id = c.id and x.release_at <= now())
      + (select coalesce(sum(x.pack_usd),0) from ok x where x.creator_id = c.id and x.pack_status = 'released')
      + (select coalesce(sum(b.amount_usd),0) from bonus b where b.creator_id = c.id and b.status = 'released') released,
      (select coalesce(sum(w.amount_usd),0) from creator_withdrawals w where w.creator_id = c.id and w.status in ('pending','paid')) withdrawn
    from creators c where cid is null or c.id = cid
  )
  select cid, onboarded, packs, held, released, withdrawn, greatest(released - withdrawn, 0) from r;
$$;

-- onboarding money: a rejected sign-up takes no room under the cap and doesn't count towards the milestone
create or replace function public.creator_qualify_v2(cid uuid, uid uuid)
returns integer language plpgsql security definer set search_path = public, extensions, pg_temp as $$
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
     where creator_id = r.creator_id and release_at is not null and status not in ('rejected', 'duplicate');
    update creator_referrals
       set status = 'qualified',
           qualified_at = coalesce(qualified_at, now()),
           earn_usd = case when earned + s.onboard_usd <= s.onboard_cap_usd then s.onboard_usd else 0 end,
           reason = case when earned + s.onboard_usd <= s.onboard_cap_usd then reason else 'over onboarding cap' end,
           release_at = now() + make_interval(days => s.hold_days)
     where id = r.id;
    n := n + 1;
    select count(*) into cnt from creator_referrals
     where creator_id = r.creator_id and release_at is not null and status not in ('rejected', 'duplicate');
    if cnt >= s.bonus_at then
      insert into creator_bonuses (creator_id, kind, amount_usd, release_at)
      values (r.creator_id, 'milestone_' || s.bonus_at, s.bonus_usd, now() + make_interval(days => s.hold_days))
      on conflict (creator_id, kind) do nothing;
    end if;
  end loop;
  return n;
end $$;

-- dropped before it went in: the free submission kept for it comes back. Never one paid for in credits or money, and
-- never one the school has. true when it came back
create or replace function public.release_free_submission(uid uuid, app uuid)
returns boolean language plpgsql security definer set search_path = public, extensions, pg_temp as $$
begin
  perform 1 from applications where id = app and user_id = uid and paid_at is not null and submitted_at is null for update;
  if not found then return false; end if;
  if exists (select 1 from credit_uses where user_id = uid and kind = 'application' and ref = app::text)
     or exists (select 1 from credit_ledger where application_id = app)
     or exists (select 1 from billing_events where application_id = app) then return false; end if;
  update applications set paid_at = null where id = app;
  update profiles set bonus_submissions = bonus_submissions + 1 where id = uid;
  return true;
end $$;
revoke all on function public.release_free_submission(uuid, uuid) from public, anon, authenticated;
grant execute on function public.release_free_submission(uuid, uuid) to service_role;
