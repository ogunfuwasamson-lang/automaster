-- 0044: the API loader's last steps in batches (5 dec 2026). 0043's funding_finish_source linked every record to its
-- university in one statement: 93,641 AcademicWorks rows passed the API's 8 second statement timeout. now
-- funding_finish_source marks discontinued records and funding_link_institutions links universities, each at most
-- p_limit rows a call; scripts/funding/load_api.py calls them until they return fewer than that.

drop function if exists public.funding_finish_source(uuid, timestamptz);

create or replace function public.funding_finish_source(p_source uuid, p_started timestamptz, p_limit integer default 1000) returns integer
language plpgsql as $$
declare n integer;
begin
  update public.funding_opportunities set status = 'discontinued', next_check_at = null
  where id in (select id from public.funding_opportunities
               where source_id = p_source and updated_at < p_started and status is distinct from 'discontinued' limit p_limit);
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.funding_link_institutions(p_source uuid, p_limit integer default 500) returns integer
language plpgsql as $$
declare n integer;
begin
  update public.funding_opportunities f set institution_id = m.hid
  from (select f2.id, h.id as hid from public.funding_opportunities f2
        join public.hed_institutions h on h.registry = f2.details->'institution_ref'->>'registry' and h.registry_id = f2.details->'institution_ref'->>'id'
        where f2.source_id = p_source and f2.institution_id is null and f2.details ? 'institution_ref'
        limit p_limit) m
  where f.id = m.id;
  get diagnostics n = row_count;
  return n;
end $$;

do $$
declare f text;
begin
  foreach f in array array['funding_finish_source(uuid, timestamptz, integer)', 'funding_link_institutions(uuid, integer)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
