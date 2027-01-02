-- the nearest closing date first, and nothing untrue on an application (plan for the agents, step 1, approved 31 dec 2026).
-- apply this before the code that calls claim_free_jobs goes live. it can be run twice.
-- to undo: put claim_jobs_for back as 0008 has it, and drop claim_free_jobs, job_order and job_closes. the two labels and
-- the late reports stay as they are: what they said wasn't true any more.

-- 1. which day a piece of work has to be ready for: its application's closing date. an essay's work names the essay, and
-- a check of it names the version, so those are followed to their application. null when it isn't about one
create or replace function job_closes(j jobs) returns date
language sql stable set search_path to 'public', 'extensions', 'pg_temp' as $$
  select a.target_deadline
  from applications a
  where a.id = coalesce(
    case when j.payload->>'applicationId' ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$' then (j.payload->>'applicationId')::uuid end,
    case when j.payload->>'artifactId' ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$'
      then (select r.application_id from artifacts r where r.id = (j.payload->>'artifactId')::uuid) end,
    case when j.payload->>'versionId' ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$'
      then (select r.application_id from artifact_versions v join artifacts r on r.id = v.artifact_id where v.id = (j.payload->>'versionId')::uuid) end)
$$;

-- 2. the order work is taken in. it was the oldest first: on 31 dec 2026 a student whose school closed within two weeks
-- stood behind about 800 others
--   0  somebody is waiting for it on screen: a paper they've just sent, a first shortlist (their run_at is the year 2000)
--   1  what a school wrote, an admission, a reminder
--   2  an application that closes within 60 days, the nearest first
--   3  everything else, oldest first
--   4  an application whose date has passed
create or replace function job_order(run_at timestamptz, agent text, closes date) returns integer
language sql stable set search_path to 'public', 'extensions', 'pg_temp' as $$
  select case
    when run_at < '2001-01-01' then 0
    when agent in ('system', 'admission') then 1
    when closes < current_date then 4
    when closes <= current_date + 60 then 2
    else 3
  end
$$;

create or replace function claim_jobs_for(worker text, max_jobs integer, only_agent text)
returns setof jobs language sql set search_path to 'public', 'extensions', 'pg_temp' as $$
  update jobs set status = 'running', locked_at = now(), locked_by = worker, attempts = attempts + 1
  where id in (
    select j.id
    from jobs j cross join lateral (select case when j.payload ?| array['applicationId', 'artifactId', 'versionId'] then job_closes(j) end as day) c
    where ((j.status = 'queued' and j.run_at <= now())
       or (j.status = 'running' and j.locked_at < now() - interval '10 minutes' and j.attempts < j.max_attempts))
      and (case when only_agent is null then j.agent <> 'runner' else j.agent = only_agent end)
    order by job_order(j.run_at, j.agent, c.day), case when c.day between current_date and current_date + 60 then c.day end, j.run_at
    limit max_jobs
    for update of j skip locked
  )
  returning *;
$$;

-- 3. work that uses no AI goes on while the AI is stopped. the list of it is lib/free-work
create or replace function claim_free_jobs(worker text, max_jobs integer, tasks text[])
returns setof jobs language sql set search_path to 'public', 'extensions', 'pg_temp' as $$
  update jobs set status = 'running', locked_at = now(), locked_by = worker, attempts = attempts + 1
  where id in (
    select j.id
    from jobs j cross join lateral (select case when j.payload ?| array['applicationId', 'artifactId', 'versionId'] then job_closes(j) end as day) c
    where ((j.status = 'queued' and j.run_at <= now())
       or (j.status = 'running' and j.locked_at < now() - interval '10 minutes' and j.attempts < j.max_attempts))
      and j.agent || '.' || j.task = any (tasks)
    order by job_order(j.run_at, j.agent, c.day), case when c.day between current_date and current_date + 60 then c.day end, j.run_at
    limit max_jobs
    for update of j skip locked
  )
  returning *;
$$;

-- only the server hands out work
revoke all on function claim_jobs(text, integer), claim_jobs_for(text, integer, text), claim_free_jobs(text, integer, text[]), job_closes(jobs), job_order(timestamptz, text, date) from public, anon, authenticated;
grant execute on function claim_jobs(text, integer), claim_jobs_for(text, integer, text), claim_free_jobs(text, integer, text[]), job_closes(jobs), job_order(timestamptz, text, date) to service_role;

-- 4. two labels that said something untrue
-- "Fit 0 out of 10" was "the agent gave no number": it's asked for 1 to 10 (lib/fit)
update applications set fit_score = null where fit_score < 1;
-- "waiver asked for" was written when the letter was drafted. it's true once one has been sent (lib/outbox)
update applications a set fee_waiver_status = null
  where a.fee_waiver_status = 'requested'
    and not exists (select 1 from messages m join threads t on t.id = m.thread_id where t.application_id = a.id and m.direction = 'out' and m.purpose = 'fee_waiver' and m.status = 'sent');

-- 5. a Monday report that waited out the week is no use on Saturday (lib/mail-batch says the same from now on)
update jobs set status = 'cancelled', last_error = 'too late: the next Monday has its own', finished_at = now()
  where agent in ('report', 'mail', 'system') and task = 'weekly' and status = 'queued' and created_at < now() - interval '3 days';
