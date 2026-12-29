-- the Telegram bot (december 2026): someone who opens it answers three questions and sees programmes that fit, with no
-- account. one row per chat, so the bot knows which question it asked and which ad they came from. safe to run twice.
-- to undo: drop the table; the bot then sends people to the website's match page instead.
create table if not exists public.telegram_people (
  chat_id    bigint primary key,                 -- Telegram's number for the chat. no name, username or phone number is kept
  source     text,                               -- the word after ?start= in the link they opened (which ad or post)
  level      text check (level in ('undergraduate', 'masters', 'phd')),
  fields     text[] not null default '{}',
  regions    text[] not null default '{}',       -- keys of REGIONS (src/lib/profile.ts)
  step       text not null default 'level' check (step in ('level', 'field', 'where', 'passport', 'done')),
  searches   integer not null default 0,         -- how many times they were shown matches
  started_at timestamptz not null default now(),
  last_at    timestamptz not null default now()
);
create index if not exists telegram_people_last on public.telegram_people (last_at);

-- only the server reads or writes it
alter table public.telegram_people enable row level security;
revoke all on public.telegram_people from anon, authenticated;
