-- 0043: the funding catalog loads through Supabase's API too (load-funding.yml without SUPABASE_DB_URL: the
-- deploy's own service key, no database password typed anywhere; founder, 5 dec 2026). the same statements
-- scripts/funding/to_sql.py writes, as functions only the service role may call. a load is: funding_load_source
-- (the source's row, and the database's clock at the start), funding_load_rows per batch of records,
-- funding_finish_source (records the file no longer holds are marked discontinued; universities linked), then
-- funding_load_reviews. columns generated from to_sql.py's COLS, so the two can't drift.

create or replace function public.funding_load_source(p_key text, p_meta jsonb, p_records integer) returns jsonb
language sql as $$
  insert into public.funding_sources (key, name, url, publisher, source_type, terms, country, collected_at, records, notes)
  values (p_key, p_meta->>'name', p_meta->>'url', p_meta->>'publisher', p_meta->>'source_type', p_meta->>'terms', p_meta->>'country',
          (p_meta->>'collected_at')::timestamptz, p_records, p_meta->>'notes')
  on conflict (key) do update set name = excluded.name, url = excluded.url, publisher = excluded.publisher, source_type = excluded.source_type,
    terms = excluded.terms, country = excluded.country, collected_at = excluded.collected_at, records = excluded.records, notes = excluded.notes
  returning jsonb_build_object('id', id, 'at', now());
$$;

create or replace function public.funding_load_rows(p_source uuid, p_rows jsonb) returns integer
language plpgsql as $$
declare n integer;
begin
  insert into public.funding_opportunities (name, kind, sponsor, amount_note, amount_usd, deadline, eligibility, intl_eligible, url, source_ref, slug, category, provider_type, provider_country, host_countries, institution, programmes, levels, fields, nationalities, nationalities_excluded, regions, domestic_only, amount_min, amount_max, currency, amount_period, covers, full_funding, awards_count, renewable, duration_months, opens_on, deadlines, rolling, application_mode, requirements, documents, description, apply_url, contact_emails, contact_phone, status, language, details, evidence, source_url, content_hash, checked_at, review_state, source_id, verified_at, next_check_at, updated_at)
  select name, kind, sponsor, amount_note, amount_usd, deadline, eligibility, intl_eligible, url, source_ref, slug, category, provider_type, provider_country, host_countries, institution, programmes, levels, fields, nationalities, nationalities_excluded, regions, domestic_only, amount_min, amount_max, currency, amount_period, covers, full_funding, awards_count, renewable, duration_months, opens_on, deadlines, rolling, application_mode, requirements, documents, description, apply_url, contact_emails, contact_phone, status, language, details, evidence, source_url, content_hash, checked_at, review_state, p_source, case when review_state in ('auto_verified', 'reviewed') then checked_at end, checked_at + interval '90 days', now()
  from jsonb_to_recordset(p_rows) as x(name text, kind text, sponsor text, amount_note text, amount_usd integer, deadline date, eligibility text, intl_eligible boolean, url text, source_ref text, slug text, category text, provider_type text, provider_country text, host_countries text[], institution text, programmes text[], levels text[], fields text[], nationalities text[], nationalities_excluded text[], regions text[], domestic_only boolean, amount_min numeric, amount_max numeric, currency text, amount_period text, covers text[], full_funding boolean, awards_count integer, renewable boolean, duration_months integer, opens_on date, deadlines jsonb, rolling boolean, application_mode text, requirements jsonb, documents text[], description text, apply_url text, contact_emails text[], contact_phone text, status text, language text, details jsonb, evidence jsonb, source_url text, content_hash text, checked_at timestamptz, review_state text)
  on conflict (source_id, source_ref) where source_id is not null do update set name = excluded.name, kind = excluded.kind, sponsor = excluded.sponsor, amount_note = excluded.amount_note, amount_usd = excluded.amount_usd, deadline = excluded.deadline, eligibility = excluded.eligibility, intl_eligible = excluded.intl_eligible, url = excluded.url, slug = excluded.slug, category = excluded.category, provider_type = excluded.provider_type, provider_country = excluded.provider_country, host_countries = excluded.host_countries, institution = excluded.institution, programmes = excluded.programmes, levels = excluded.levels, fields = excluded.fields, nationalities = excluded.nationalities, nationalities_excluded = excluded.nationalities_excluded, regions = excluded.regions, domestic_only = excluded.domestic_only, amount_min = excluded.amount_min, amount_max = excluded.amount_max, currency = excluded.currency, amount_period = excluded.amount_period, covers = excluded.covers, full_funding = excluded.full_funding, awards_count = excluded.awards_count, renewable = excluded.renewable, duration_months = excluded.duration_months, opens_on = excluded.opens_on, deadlines = excluded.deadlines, rolling = excluded.rolling, application_mode = excluded.application_mode, requirements = excluded.requirements, documents = excluded.documents, description = excluded.description, apply_url = excluded.apply_url, contact_emails = excluded.contact_emails, contact_phone = excluded.contact_phone, status = excluded.status, language = excluded.language, details = excluded.details, evidence = excluded.evidence, source_url = excluded.source_url, content_hash = excluded.content_hash, checked_at = excluded.checked_at, review_state = excluded.review_state, verified_at = excluded.verified_at,
    next_check_at = excluded.next_check_at, updated_at = now();
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.funding_finish_source(p_source uuid, p_started timestamptz) returns integer
language plpgsql as $$
declare n integer;
begin
  update public.funding_opportunities set status = 'discontinued', next_check_at = null
  where source_id = p_source and updated_at < p_started and status is distinct from 'discontinued';
  get diagnostics n = row_count;
  update public.funding_opportunities f set institution_id = h.id from public.hed_institutions h
  where f.source_id = p_source and f.institution_id is null and f.details ? 'institution_ref'
    and h.registry = f.details->'institution_ref'->>'registry' and h.registry_id = f.details->'institution_ref'->>'id';
  return n;
end $$;

create or replace function public.funding_load_reviews(p_source uuid, p_reviews jsonb) returns integer
language plpgsql as $$
declare n integer;
begin
  insert into public.funding_reviews (opportunity_id, reviewer, outcome, fields, notes, created_at)
  select f.id, x.reviewer, x.outcome, x.fields, x.notes, x.created_at
  from jsonb_to_recordset(p_reviews) as x(source_ref text, reviewer text, outcome text, fields jsonb, notes text, created_at timestamptz)
  join public.funding_opportunities f on f.source_id = p_source and f.source_ref = x.source_ref
  on conflict (opportunity_id, reviewer, created_at) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- the service role only: not callable with the public key or a signed-in user's
do $$
declare f text;
begin
  foreach f in array array['funding_load_source(text, jsonb, integer)', 'funding_load_rows(uuid, jsonb)', 'funding_finish_source(uuid, timestamptz)', 'funding_load_reviews(uuid, jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
