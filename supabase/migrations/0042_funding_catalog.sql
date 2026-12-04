-- the funding catalog (founder, 4 dec 2026): scholarships, grants, bursaries, fellowships, assistantships, funded
-- PhDs, tuition discounts, fee and deposit waivers, loans and apprenticeships, collected from official sources
-- (scripts/funding) with the exact words each fact came from. it extends funding_opportunities, so the agents'
-- matching (user_funding) and the scholarship pipeline (lib/scholarships) keep working unchanged; it adds where each
-- record came from, what it covers, who can apply, and when it was last checked. idempotent: safe to run again.

create table if not exists public.funding_sources (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,                 -- 'studyaustralia', 'daad', 'campusbourses', ...
  name text not null,
  url text not null,
  publisher text,
  source_type text not null check (source_type in ('api', 'database', 'registry', 'university', 'pdf', 'manual', 'search')),
  terms text,                               -- what its terms and robots.txt allow, as checked when collected
  country text,                             -- ISO 3166-1 alpha-2 of the publisher, when it has one
  collected_at timestamptz,
  records integer not null default 0,
  notes text,
  created_at timestamptz not null default now()
);

alter table public.funding_opportunities
  add column if not exists source_id uuid references public.funding_sources(id) on delete set null,
  add column if not exists source_ref text,                       -- the source's own id, or the official page
  add column if not exists slug text,                             -- public page: /funding/<slug>
  add column if not exists category text,
  add column if not exists provider_type text,
  add column if not exists provider_country text,
  add column if not exists host_countries text[] not null default '{}',   -- where you study (ISO alpha-2)
  add column if not exists institution_id uuid references public.hed_institutions(id) on delete set null,
  add column if not exists institution text,
  add column if not exists programmes text[] not null default '{}',
  add column if not exists levels text[] not null default '{}',           -- bachelor, master, phd, postdoc, vocational, ...
  add column if not exists fields text[] not null default '{}',           -- ISCED-F broad fields, or 'any'
  add column if not exists nationalities text[] not null default '{}',    -- who may apply (ISO alpha-2); empty = any
  add column if not exists nationalities_excluded text[] not null default '{}',
  add column if not exists regions text[] not null default '{}',          -- 'africa', 'commonwealth', 'developing', ...
  add column if not exists domestic_only boolean,                         -- only the host country's own students
  add column if not exists amount_min numeric,
  add column if not exists amount_max numeric,
  add column if not exists currency text,
  add column if not exists amount_period text,
  add column if not exists covers text[] not null default '{}',           -- tuition, living, travel, insurance, ...
  add column if not exists full_funding boolean,
  add column if not exists awards_count integer,
  add column if not exists renewable boolean,
  add column if not exists duration_months integer,
  add column if not exists opens_on date,
  add column if not exists deadlines jsonb not null default '[]'::jsonb,  -- [{date, label, intake}]
  add column if not exists rolling boolean,
  add column if not exists application_mode text,
  add column if not exists requirements jsonb not null default '{}'::jsonb, -- {age_max, gpa_min, ielts_min, work_years_min, ...}
  add column if not exists documents text[] not null default '{}',
  add column if not exists description text,
  add column if not exists apply_url text,
  add column if not exists contact_emails text[] not null default '{}',
  add column if not exists contact_phone text,
  add column if not exists status text,
  add column if not exists language text,
  add column if not exists details jsonb not null default '{}'::jsonb,    -- loan terms, apprenticeship employer, ...
  add column if not exists evidence jsonb not null default '{}'::jsonb,   -- field -> the exact words it came from
  add column if not exists source_url text,                               -- the page the record was read from
  add column if not exists content_hash text,                             -- of that page's text, to notice changes
  add column if not exists checked_at timestamptz,
  add column if not exists next_check_at timestamptz,
  add column if not exists review_state text,
  add column if not exists updated_at timestamptz not null default now();

do $$ begin
  alter table public.funding_opportunities add constraint funding_category_check check (category is null or category in (
    'scholarship', 'grant', 'bursary', 'fellowship', 'assistantship', 'studentship', 'tuition_discount', 'fee_waiver',
    'deposit_waiver', 'loan', 'apprenticeship', 'research_grant', 'travel_grant', 'prize', 'sponsorship', 'work_study', 'other'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.funding_opportunities add constraint funding_provider_type_check check (provider_type is null or provider_type in (
    'government', 'university', 'foundation', 'company', 'ngo', 'multilateral', 'bank', 'lender', 'employer', 'other'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.funding_opportunities add constraint funding_amount_period_check check (amount_period is null or amount_period in (
    'one_off', 'per_year', 'per_semester', 'per_month', 'per_week', 'per_hour', 'total', 'varies'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.funding_opportunities add constraint funding_application_mode_check check (application_mode is null or application_mode in (
    'direct', 'via_university', 'nomination', 'automatic', 'via_employer', 'unknown'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.funding_opportunities add constraint funding_status_check check (status is null or status in (
    'open', 'upcoming', 'closed', 'rolling', 'discontinued', 'unknown'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.funding_opportunities add constraint funding_review_state_check check (review_state is null or review_state in (
    'auto_verified', 'reviewed', 'needs_review', 'rejected'));
exception when duplicate_object then null; end $$;

-- one row per source record, so a re-run updates instead of duplicating
create unique index if not exists funding_opportunities_source_ref on public.funding_opportunities (source_id, source_ref) where source_id is not null;
create unique index if not exists funding_opportunities_slug on public.funding_opportunities (slug) where slug is not null;
create index if not exists funding_opportunities_category on public.funding_opportunities (category, status);
create index if not exists funding_opportunities_deadline on public.funding_opportunities (deadline);
create index if not exists funding_opportunities_next_check on public.funding_opportunities (next_check_at) where source_id is not null;
create index if not exists funding_opportunities_hosts on public.funding_opportunities using gin (host_countries);
create index if not exists funding_opportunities_nationalities on public.funding_opportunities using gin (nationalities);
create index if not exists funding_opportunities_levels on public.funding_opportunities using gin (levels);
create index if not exists funding_opportunities_fields on public.funding_opportunities using gin (fields);
create index if not exists funding_opportunities_search on public.funding_opportunities using gin (to_tsvector('simple', coalesce(name, '') || ' ' || coalesce(sponsor, '') || ' ' || coalesce(institution, '')));

-- every check of a record: by the collector, Claude reviewing in a session, the quarterly recheck agent, or an applicant
create table if not exists public.funding_reviews (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references public.funding_opportunities(id) on delete cascade,
  reviewer text not null,                   -- 'claude:2026-12-04', 'agent:funding', 'user:<id>'
  outcome text not null check (outcome in ('ok', 'fixed', 'rejected', 'needs_review')),
  fields jsonb not null default '{}'::jsonb,
  notes text,
  created_at timestamptz not null default now()
);
create index if not exists funding_reviews_opportunity on public.funding_reviews (opportunity_id, created_at desc);
create unique index if not exists funding_reviews_once on public.funding_reviews (opportunity_id, reviewer, created_at);  -- reloads add nothing twice

alter table public.funding_sources enable row level security;
alter table public.funding_reviews enable row level security;
do $$ begin
  create policy funding_sources_read on public.funding_sources for select to authenticated using (true);
exception when duplicate_object then null; end $$;
