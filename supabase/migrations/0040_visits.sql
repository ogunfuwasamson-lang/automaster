-- 29 Nov 2026: every page visit, so the operator can see where visitors come from and how many sign up (a Telegram
-- ad showed 341 clicks while we could only count the 102 who signed up). Anonymous: a random id per browser
-- (the iv_vid cookie), the page, where the visit came from (utm tags, referring site), country (from Cloudflare's
-- header), phone/tablet/desktop and which app's built-in browser. No IP address, no names, nothing typed.
-- Written by api/public/visit with the service key; read only through visit_report() by the operator console.

create table if not exists public.visits (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  visitor text not null,
  session text,
  user_id uuid,
  path text not null,
  referrer text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  country text,
  device text,
  in_app text,
  new_session boolean not null default false
);

create index if not exists visits_at_idx on public.visits (at desc);
create index if not exists visits_visitor_idx on public.visits (visitor, at);
create index if not exists visits_user_idx on public.visits (user_id) where user_id is not null;

alter table public.visits enable row level security; -- no policies: only the service key reads or writes

-- the console's numbers for one period: visitors (each counted once, by their first visit in the period: where
-- they came from, country, device, landing page) and how many of them signed up in the period. A visitor counts
-- as signed up when the account carries their visitor id (the sign-in link carries it across browsers) or when
-- they visited signed in to an account created in the period.
create or replace function public.visit_report(p_from timestamptz, p_to timestamptz)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
with v as (
  select * from visits where at >= p_from and at <= p_to
),
firsts as (
  select distinct on (visitor)
    visitor, at, path,
    lower(coalesce(nullif(utm_source, ''), nullif(referrer, ''), 'direct')) as source,
    coalesce(nullif(utm_campaign, ''), '(none)') as campaign,
    coalesce(country, '??') as country,
    coalesce(device, '?') as device,
    coalesce(in_app, 'none') as in_app
  from v
  order by visitor, at
),
signups as (
  select id, signup_source->>'vid' as vid from profiles where created_at >= p_from and created_at <= p_to
),
links as (
  select s.vid as visitor from signups s where s.vid is not null
  union
  select u.visitor from (select distinct visitor, user_id from v where user_id is not null) u join signups s on s.id = u.user_id
),
tagged as (
  select f.*, (f.visitor in (select visitor from links)) as signed_up from firsts f
),
dim as (
  select 'source' as d, source as k, signed_up from tagged
  union all select 'campaign', campaign, signed_up from tagged
  union all select 'country', country, signed_up from tagged
  union all select 'device', device, signed_up from tagged
  union all select 'in_app', in_app, signed_up from tagged
  union all select 'landing', split_part(path, '?', 1), signed_up from tagged
)
select jsonb_build_object(
  'pageviews', (select count(*) from v),
  'visitors', (select count(*) from firsts),
  'sessions', (select count(distinct session) from v),
  'signed_up', (select count(*) from tagged where signed_up),
  'signups_in_period', (select count(*) from signups),
  'daily', (select coalesce(jsonb_agg(d order by d.day), '[]'::jsonb) from (
      select (date_trunc('day', at))::date as day, count(distinct visitor) as visitors, count(*) as pageviews from v group by 1) d),
  'by', (select coalesce(jsonb_object_agg(d, rows), '{}'::jsonb) from (
      select d, jsonb_agg(jsonb_build_object('k', k, 'visitors', n, 'signed_up', s) order by n desc) as rows from (
        select d, k, count(*) as n, count(*) filter (where signed_up) as s,
               row_number() over (partition by d order by count(*) desc) as rn
        from dim group by d, k) x
      where rn <= 25 group by d) y),
  'pages', (select coalesce(jsonb_agg(p order by p.views desc), '[]'::jsonb) from (
      select split_part(path, '?', 1) as k, count(*) as views, count(distinct visitor) as visitors from v group by 1 order by 2 desc limit 30) p)
);
$$;

revoke all on function public.visit_report(timestamptz, timestamptz) from public, anon, authenticated;
