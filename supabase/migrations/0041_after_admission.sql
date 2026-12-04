-- 0041: after the admission (founder's go-ahead, 4 dec 2026: "build them all"). the agents keep going once a school
-- says yes: they find out which offer the applicant accepts, then plan the move with them (funding, visa, travel,
-- the first weeks in the new city). conventions as before: per-user rows readable by their owner, every write
-- through server routes; shared rows (city picks) readable by any signed-in user; caches server-only.

-- ---------------------------------------------------------------------------
-- accepting an offer: always the applicant's own choice. a mistaken tap can be taken back (accepted or declined
-- back to admitted), which the app allows only before anything was booked on the strength of it
-- ---------------------------------------------------------------------------
alter table public.applications add column if not exists accepted_at timestamptz;
alter table public.applications add column if not exists accept_source text;   -- user | inbox | whatsapp
-- what the agents found on the school's own pages about the offer: start date, orientation, tuition and living
-- costs a year, the deposit, housing and airport pickup (agents/planner offer_facts). sources travel with each fact
alter table public.applications add column if not exists offer_facts jsonb;
insert into public.app_transitions (from_status, to_status) values ('accepted', 'admitted'), ('declined', 'admitted') on conflict do nothing;

-- scam shield: reading emails that mention scholarships, admissions or visas from senders that aren't the
-- applicant's schools, for signs of a scam. off until the applicant turns it on (it reads beyond school mail)
alter table public.profiles add column if not exists scam_shield boolean not null default false;

-- ---------------------------------------------------------------------------
-- the move: one row per destination (the application they accepted, or are about to). the applicant's own
-- settings and what the agents found
-- ---------------------------------------------------------------------------
create table if not exists public.move_plans (
  application_id uuid primary key references public.applications(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  city text,                                   -- the destination city, as the school gives it
  country text,
  start_date date,                             -- the programme's first day
  orientation_date date,
  arrive_by date,                              -- when they want to land (default: a few days before orientation)
  home_airport text check (home_airport ~ '^[A-Z]{3}$'),
  dest_airport text check (dest_airport ~ '^[A-Z]{3}$'),
  booking_mode text check (booking_mode in ('links', 'pay_link')), -- (a) book on the provider's site, (b) a payment link
  facts jsonb not null default '{}'::jsonb,    -- visa, city guide, sponsor ideas, pre-departure pack: what agents found
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists move_plans_user on public.move_plans(user_id);

-- people the applicant asked Ivyward to approach for money towards their studies: a manager, the employer, a former
-- boss. given by the applicant with their consent, used for nothing else, deleted with the account or on request.
-- every email to them waits for the applicant's own approval (lib/policy: email.personal is always theirs)
create table if not exists public.sponsor_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  application_id uuid references public.applications(id) on delete set null,
  name text not null,
  email text not null,
  relationship text not null check (relationship in ('manager', 'employer', 'former_boss', 'mentor', 'other')),
  organization text,
  role text,
  ask text,                                    -- what to ask for, in the applicant's words
  status text not null default 'new' check (status in ('new', 'drafted', 'sent', 'followed_up', 'replied', 'pledged', 'declined', 'stopped')),
  message_id uuid references public.messages(id) on delete set null,   -- the latest email to them
  reply_summary text,
  pledge_usd integer,
  pledge_note text,
  last_contacted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, email)
);

-- travel the agents found: flights, first nights, a car. a new search replaces the last one of the same kind
create table if not exists public.trip_options (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  application_id uuid not null references public.applications(id) on delete cascade,
  kind text not null check (kind in ('flight', 'stay', 'rental', 'car')),
  source text not null,                        -- "monid:jinko", "monid:serpapi", "links"
  title text not null,
  detail text,
  price numeric(10, 2),
  currency text,
  starts_at timestamptz,
  ends_at timestamptz,
  url text,                                    -- where to book it yourself (option a)
  offer_ref text,                              -- the provider's offer id, for a payment link (option b)
  raw jsonb,                                   -- the provider's offer, trimmed, to build the trip from
  chosen_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists trip_options_app on public.trip_options(application_id, kind, created_at desc);

-- a booking through a payment link (option b): the trip at the provider, and where it stands. the traveller pays
-- the provider on its own page; card details never reach Ivyward
create table if not exists public.trip_bookings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  application_id uuid not null references public.applications(id) on delete cascade,
  provider text not null,
  trip_ref text,
  pay_url text,
  status text not null default 'building' check (status in ('building', 'awaiting_payment', 'paid', 'booked', 'failed', 'cancelled')),
  items jsonb not null default '[]'::jsonb,
  price numeric(10, 2),
  currency text,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists trip_bookings_app on public.trip_bookings(application_id, created_at desc);

-- the flight price watch: the lowest fare seen each day, so a drop can be told apart from noise
create table if not exists public.price_watch (
  application_id uuid not null references public.applications(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  low numeric(10, 2) not null,
  currency text not null,
  primary key (application_id, day)
);

-- what's on in a city: events and places the agents found. shared (nothing in them is anyone's own)
create table if not exists public.city_picks (
  id uuid primary key default gen_random_uuid(),
  city text not null,                          -- "toronto, canada"
  kind text not null check (kind in ('event', 'place', 'community', 'career')),
  title text not null,
  starts_at timestamptz,
  venue text,
  url text,
  price_note text,
  tags text[] not null default '{}',
  source text not null,
  fetched_at timestamptz not null default now()
);
create unique index if not exists city_picks_once on public.city_picks(city, kind, lower(title), coalesce(starts_at, 'epoch'::timestamptz));
create index if not exists city_picks_when on public.city_picks(city, starts_at);

-- tool calls through Monid, kept for a while so the same search isn't paid for twice. server only
create table if not exists public.tool_cache (
  key text primary key,                        -- sha256 of provider, endpoint and input
  provider text not null,
  endpoint text not null,
  output jsonb,
  cost_usd numeric(12, 6),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists tool_cache_expiry on public.tool_cache(expires_at);

-- the page a parent or sponsor can follow (/p/<token>): progress only, nothing private. revocable
create table if not exists public.progress_links (
  token text primary key check (length(token) >= 20),
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index if not exists progress_links_user on public.progress_links(user_id);

-- mock interviews: a visa interview or a school interview, practised with Ivyward AI
create table if not exists public.practice_turns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  session_id uuid not null,
  kind text not null check (kind in ('visa', 'school')),
  application_id uuid references public.applications(id) on delete set null,
  role text not null check (role in ('interviewer', 'applicant')),
  content text not null,
  feedback jsonb,                              -- the coach's note on the answer before it
  created_at timestamptz not null default now()
);
create index if not exists practice_turns_session on public.practice_turns(user_id, session_id, created_at);

-- ---------------------------------------------------------------------------
-- row level security: owners read their own rows; city picks are shared; caches and tokens are server-only
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['move_plans', 'sponsor_contacts', 'trip_options', 'trip_bookings', 'price_watch', 'practice_turns'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_select_own', t);
    execute format('create policy %I on public.%I for select to authenticated using (user_id = auth.uid())', t || '_select_own', t);
  end loop;
end $$;

alter table public.city_picks enable row level security;
drop policy if exists city_picks_read on public.city_picks;
create policy city_picks_read on public.city_picks for select to authenticated using (true);

alter table public.tool_cache enable row level security;
alter table public.progress_links enable row level security;
