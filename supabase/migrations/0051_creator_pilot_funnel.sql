-- Creator pilot (Dec 2026): the dashboard funnel, counting "finished onboarding" by the pilot's required fields
-- (creator_profile_ready) rather than the old basic profile. New function only.
create or replace function public.creator_funnel_v2(cid uuid, since date)
returns table(signups integer, with_cv integer, with_profile integer, qualified integer, duplicates integer)
language sql stable security definer set search_path to 'public' as $$
  select count(*) filter (where r.status <> 'duplicate')::int,
         count(*) filter (where r.status <> 'duplicate' and exists (select 1 from documents d where d.user_id = r.user_id and d.kind = 'cv'))::int,
         count(*) filter (where r.status <> 'duplicate' and creator_profile_ready(r.user_id))::int,
         count(*) filter (where r.status = 'qualified')::int,
         count(*) filter (where r.status = 'duplicate')::int
    from creator_referrals r
   where r.creator_id = cid and (r.created_at at time zone 'Africa/Lagos')::date >= since;
$$;
revoke all on function public.creator_funnel_v2(uuid, date) from public, anon, authenticated;
