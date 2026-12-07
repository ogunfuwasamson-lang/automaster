-- scheduled passes that failed (review R6, dec 2026). The worker's digests, sweeps and nudges used to swallow their
-- errors; now each failure is counted here per pass and hour, with the last error's text (emails, phone numbers and
-- secrets taken out first: lib/redact). Agents and system shows the counts, lib/caught writes them, and the daily
-- retention sweep removes rows older than 90 days. Few rows: one per failing pass per hour.
create table if not exists public.task_failures (
  task text not null,
  hour timestamptz not null,
  count integer not null default 1,
  last_message text,
  last_at timestamptz not null default now(),
  primary key (task, hour)
);
create index if not exists task_failures_hour on public.task_failures (hour desc);
alter table public.task_failures enable row level security;
-- no policies: only the service role reads or writes these

-- count one failure of a pass; returns how many that pass has had today (UTC), so the caller emails the operator
-- about the first one only
create or replace function public.note_task_failure(p_task text, p_message text) returns integer
language plpgsql security definer set search_path = public as $$
declare
  t text := left(coalesce(nullif(p_task, ''), 'unknown'), 80);
  today integer;
begin
  insert into task_failures (task, hour, count, last_message, last_at)
  values (t, date_trunc('hour', now(), 'UTC'), 1, left(p_message, 500), now())
  on conflict (task, hour) do update
    set count = task_failures.count + 1, last_message = excluded.last_message, last_at = excluded.last_at;
  select coalesce(sum(count), 0)::int into today from task_failures where task = t and hour >= date_trunc('day', now(), 'UTC');
  return today;
end $$;
revoke all on function public.note_task_failure(text, text) from public, anon, authenticated;
grant execute on function public.note_task_failure(text, text) to service_role;
