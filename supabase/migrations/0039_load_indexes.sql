-- 29 Nov 2026: the database timed out in two busy spells (Telegram sign-ups + agents resuming after the credit
-- top-up). The agents' most frequent lookups read whole tables; these indexes cover them. Applied in production
-- with CREATE INDEX CONCURRENTLY (no table locks), one statement at a time; kept here so a rebuild has them.
create index concurrently if not exists jobs_user_agent_task_idx on public.jobs (user_id, agent, task);
create index concurrently if not exists jobs_agent_task_status_idx on public.jobs (agent, task, status);
create index concurrently if not exists events_action_created_at_idx on public.events (action, created_at desc);
create index concurrently if not exists agent_runs_started_at_idx on public.agent_runs (started_at);
