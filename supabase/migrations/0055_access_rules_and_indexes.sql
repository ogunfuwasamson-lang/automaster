-- audit, 22 dec 2026 (security, and the database half of "engineering and tools"). no data changes. reversible: each
-- step says how.

-- ---- 1. what a signed-in browser can read ----

-- agents' run records hold our instructions to them and what each call cost. no page reads them as the applicant, so
-- the browser roles lose the table. (undo: grant select on agent_runs to authenticated)
revoke all on public.agent_runs from anon, authenticated;
-- the agents' working notes on schools and tactics, and where the funding records come from: server only
revoke all on public.playbooks, public.tactics, public.funding_sources from anon, authenticated;

-- the funding catalogue: a signed-in account sees the awards on its own list and those of the programmes on it, not all
-- 318,674. (undo: create policy ... using (true))
drop policy if exists funding_opportunities_read on public.funding_opportunities;
drop policy if exists funding_opportunities_mine on public.funding_opportunities;
create policy funding_opportunities_mine on public.funding_opportunities for select to authenticated using (
  id in (select uf.opportunity_id from public.user_funding uf where uf.user_id = (select auth.uid()))
  or program_id in (select a.program_id from public.applications a where a.user_id = (select auth.uid()))
);
revoke select on public.funding_opportunities from anon;

-- ---- 2. access rules that asked who you are once per row ask once per query ----

do $$
declare
  p record;
  q text;
  c text;
begin
  for p in
    select schemaname, tablename, policyname, qual, with_check from pg_policies
     where schemaname = 'public' and (qual like '%auth.uid()%' or with_check like '%auth.uid()%')
  loop
    q := case when p.qual ~* 'select auth\.uid\(\)' then p.qual else replace(p.qual, 'auth.uid()', '(select auth.uid())') end;
    c := case when p.with_check ~* 'select auth\.uid\(\)' then p.with_check else replace(p.with_check, 'auth.uid()', '(select auth.uid())') end;
    if q is distinct from p.qual or c is distinct from p.with_check then
      execute format('alter policy %I on %I.%I', p.policyname, p.schemaname, p.tablename)
        || case when q is not null then format(' using (%s)', q) else '' end
        || case when c is not null then format(' with check (%s)', c) else '' end;
    end if;
  end loop;
end $$;

-- recommenders_write_own already covers reading
drop policy if exists recommenders_select_own on public.recommenders;

-- ---- 3. functions that didn't fix where they look names up ----

do $$
declare f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prokind = 'f'
       and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')
       and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('alter function %s set search_path = public, extensions, pg_temp', f);
  end loop;
end $$;

-- ---- 4. an index for every link between tables ----
-- without one, deleting an account or an application scans the whole other table for each row it removes. links that
-- are mostly empty are indexed only where they're set.

create index if not exists ambassador_applications_user_id_fk on public.ambassador_applications (user_id);
create index if not exists agent_runs_job_id_fk on public.agent_runs (job_id) where job_id is not null;
create index if not exists application_history_application_id_fk on public.application_history (application_id);
create index if not exists applications_program_id_fk on public.applications (program_id);
create index if not exists approvals_application_id_fk on public.approvals (application_id);
create index if not exists artifacts_application_id_fk on public.artifacts (application_id);
create index if not exists billing_events_application_id_fk on public.billing_events (application_id) where application_id is not null;
create index if not exists billing_events_message_id_fk on public.billing_events (message_id) where message_id is not null;
create index if not exists contacts_school_id_fk on public.contacts (school_id);
create index if not exists creator_referrals_link_id_fk on public.creator_referrals (link_id);
create index if not exists creator_withdrawals_processed_by_fk on public.creator_withdrawals (processed_by);
create index if not exists events_program_id_fk on public.events (program_id) where program_id is not null;
create index if not exists events_school_id_fk on public.events (school_id) where school_id is not null;
create index if not exists events_artifact_version_id_fk on public.events (artifact_version_id) where artifact_version_id is not null;
create index if not exists followups_message_id_fk on public.followups (message_id);
create index if not exists followups_application_id_fk on public.followups (application_id);
create index if not exists funding_opportunities_institution_id_fk on public.funding_opportunities (institution_id) where institution_id is not null;
create index if not exists hed_campuses_source_id_fk on public.hed_campuses (source_id);
create index if not exists hed_campuses_institution_id_fk on public.hed_campuses (institution_id);
create index if not exists hed_courses_unit_id_fk on public.hed_courses (unit_id);
create index if not exists hed_courses_institution_id_fk on public.hed_courses (institution_id);
create index if not exists hed_courses_source_id_fk on public.hed_courses (source_id);
create index if not exists hed_facts_source_id_fk on public.hed_facts (source_id);
create index if not exists hed_institutions_parent_id_fk on public.hed_institutions (parent_id) where parent_id is not null;
create index if not exists hed_institutions_source_id_fk on public.hed_institutions (source_id);
create index if not exists hed_manifest_source_id_fk on public.hed_manifest (source_id);
create index if not exists hed_programs_campus_id_fk on public.hed_programs (campus_id);
create index if not exists hed_programs_unit_id_fk on public.hed_programs (unit_id);
create index if not exists hed_programs_source_id_fk on public.hed_programs (source_id);
create index if not exists hed_units_source_id_fk on public.hed_units (source_id);
create index if not exists hed_units_institution_id_fk on public.hed_units (institution_id);
create index if not exists hed_units_campus_id_fk on public.hed_units (campus_id);
create index if not exists hed_units_parent_unit_id_fk on public.hed_units (parent_unit_id);
create index if not exists jobs_parent_job_id_fk on public.jobs (parent_job_id) where parent_job_id is not null;
create index if not exists live_sessions_user_id_fk on public.live_sessions (user_id);
create index if not exists messages_thread_id_fk on public.messages (thread_id);
create index if not exists outcomes_user_id_fk on public.outcomes (user_id);
create index if not exists outcomes_application_id_fk on public.outcomes (application_id);
create index if not exists pasted_mail_application_id_fk on public.pasted_mail (application_id);
create index if not exists portal_accounts_application_id_fk on public.portal_accounts (application_id);
create index if not exists portal_questions_application_id_fk on public.portal_questions (application_id);
create index if not exists practice_turns_application_id_fk on public.practice_turns (application_id);
create index if not exists price_watch_user_id_fk on public.price_watch (user_id);
create index if not exists prompt_versions_approved_by_fk on public.prompt_versions (approved_by);
create index if not exists recommendation_requests_application_id_fk on public.recommendation_requests (application_id);
create index if not exists recommendation_requests_user_id_fk on public.recommendation_requests (user_id);
create index if not exists recommenders_user_id_fk on public.recommenders (user_id);
create index if not exists ripcords_user_id_fk on public.ripcords (user_id);
create index if not exists runner_tokens_user_id_fk on public.runner_tokens (user_id);
create index if not exists spend_ledger_user_id_fk on public.spend_ledger (user_id);
create index if not exists spend_ledger_application_id_fk on public.spend_ledger (application_id);
create index if not exists spend_ledger_approval_id_fk on public.spend_ledger (approval_id);
create index if not exists sponsor_contacts_message_id_fk on public.sponsor_contacts (message_id);
create index if not exists sponsor_contacts_application_id_fk on public.sponsor_contacts (application_id);
create index if not exists tactic_uses_user_id_fk on public.tactic_uses (user_id);
create index if not exists tactic_uses_event_id_fk on public.tactic_uses (event_id);
create index if not exists tactic_uses_tactic_id_fk on public.tactic_uses (tactic_id);
create index if not exists threads_contact_id_fk on public.threads (contact_id);
create index if not exists threads_application_id_fk on public.threads (application_id);
create index if not exists trip_bookings_user_id_fk on public.trip_bookings (user_id);
create index if not exists trip_options_user_id_fk on public.trip_options (user_id);
create index if not exists user_funding_application_id_fk on public.user_funding (application_id) where application_id is not null;
create index if not exists user_funding_opportunity_id_fk on public.user_funding (opportunity_id);

-- ---- 5. indexes nothing has ever used (0 reads since the database was made; checked in the code too) ----
-- the ones that also back a link above stay. (undo: the definitions are in 0005, 0024, 0042 and 0046)
drop index if exists public.agent_runs_user_month_idx; -- agent_runs(user_id, started_at desc) does the same job
drop index if exists public.funding_opportunities_fields;
drop index if exists public.funding_opportunities_nationalities;
drop index if exists public.funding_opportunities_search;
drop index if exists public.programs_field_tags_idx;
drop index if exists public.programs_kind;
drop index if exists public.schools_region_idx;
drop index if exists public.city_picks_when;
