-- the operator console, one row per account (review G4, dec 2026). Each console view used to read every milestone
-- event, a month of activity events, every document and credit row, and page through the sign-in service 1,000
-- accounts at a time. This returns what the console needs per account, from indexes, one page of accounts a call
-- (by id, after p_after): the first time of each milestone action, the last activity since p_since, the last
-- sign-in, the name Google gave, whether the account is deactivated, documents by kind, credits and credits held.
-- app/admin/data.ts falls back to reading the rows while this isn't installed.
create or replace function public.admin_user_rollup(p_actions text[], p_since timestamptz, p_after uuid, p_limit integer)
returns table (
  user_id uuid,
  firsts jsonb,
  last_active timestamptz,
  last_sign_in timestamptz,
  google_name text,
  banned boolean,
  docs jsonb,
  credits bigint,
  held bigint
)
language sql stable security definer set search_path = public, auth, pg_temp as $$
  with page as (
    select p.id from public.profiles p
    where p.id > coalesce(p_after, '00000000-0000-0000-0000-000000000000'::uuid)
    order by p.id
    limit least(greatest(coalesce(p_limit, 1000), 1), 1000)
  )
  select
    page.id,
    (select jsonb_object_agg(f.action, f.first_at) from (
      select e.action, min(e.created_at) as first_at from public.events e
      where e.user_id = page.id and e.action = any(p_actions) group by e.action) f),
    (select max(e.created_at) from public.events e
      where e.user_id = page.id and e.created_at >= p_since and (e.actor = 'user' or e.action = 'interview.turn')),
    u.last_sign_in_at,
    nullif(btrim(coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name', '')), ''),
    coalesce(u.banned_until > now(), false),
    (select jsonb_object_agg(k.kind, k.n) from (
      select d.kind, count(*) as n from public.documents d where d.user_id = page.id group by d.kind) k),
    (select sum(g.remaining)::bigint from public.credit_grants g
      where g.user_id = page.id and g.remaining > 0 and (g.expires_at is null or g.expires_at > now())),
    (select sum(c.amount)::bigint from public.credit_uses c where c.user_id = page.id and c.status = 'held')
  from page
  left join auth.users u on u.id = page.id
  order by page.id
$$;
revoke all on function public.admin_user_rollup(text[], timestamptz, uuid, integer) from public, anon, authenticated;
grant execute on function public.admin_user_rollup(text[], timestamptz, uuid, integer) to service_role;
