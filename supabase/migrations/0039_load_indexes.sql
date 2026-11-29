-- 29 Nov 2026: the database timed out in two busy spells (Telegram sign-ups + agents resuming after the credit
-- top-up). The agents' most frequent lookups read whole tables; these indexes cover them. Applied in production
-- with CREATE INDEX CONCURRENTLY (no table locks), one statement at a time; kept here, without CONCURRENTLY (it can't
-- run inside the transaction migrations use), so a rebuild has them. In production these are no-ops.
create index if not exists jobs_user_agent_task_idx on public.jobs (user_id, agent, task);
create index if not exists jobs_agent_task_status_idx on public.jobs (agent, task, status);
create index if not exists events_action_created_at_idx on public.events (action, created_at desc);
create index if not exists agent_runs_started_at_idx on public.agent_runs (started_at);
