-- audit, 22 dec 2026 (money). additive: two functions, no table changes. reversible: drop both functions.

-- a payment and what it buys, recorded together or not at all. it used to be two calls: the payment, then its
-- credits. a failure between them left a payment with no credits, and every retry saw "already recorded" and stopped.
-- returns 'new', 'already' (nothing to do), or 'healed' (the payment was on record without its credits: added now).
-- an application or message deleted between opening checkout and paying no longer blocks the payment.
create or replace function public.record_payment(
  ref text, uid uuid, k text, app uuid, msg uuid, amt numeric, cur text, raw_json jsonb,
  credits int default 0, src text default null, expires timestamptz default null,
  pro_until timestamptz default null, customer text default null, sub text default null
) returns text
language plpgsql security definer set search_path = public as $$
declare
  fresh boolean;
  granted boolean := false;
begin
  if ref is null or ref = '' then raise exception 'a payment needs a reference'; end if;
  perform 1 from profiles where id = uid for update;
  if not found then raise exception 'no account % for payment %', uid, ref; end if;
  insert into billing_events(reference, user_id, kind, application_id, message_id, amount, currency, raw)
    values (ref, uid, k,
      (select id from applications where id = app and user_id = uid),
      (select id from messages where id = msg and user_id = uid),
      amt, cur, raw_json)
    on conflict (reference) do nothing;
  fresh := found;
  if credits > 0 then
    insert into credit_grants(user_id, source, amount, remaining, expires_at, reference)
      values (uid, src, credits, credits, expires, ref)
      on conflict (source, reference) where reference is not null do nothing;
    granted := found;
  end if;
  if not fresh and not granted then return 'already'; end if;
  if k in ('pro', 'renewal') then
    update profiles set plan = 'pro', plan_until = pro_until, plan_cancelled_at = null,
      bachs_subscription = coalesce(sub, bachs_subscription) where id = uid;
  end if;
  if customer is not null then update profiles set bachs_customer = customer where id = uid; end if;
  -- the old one-off payments, still honoured
  if k = 'submission' then update applications set paid_at = now() where id = app and user_id = uid and paid_at is null; end if;
  if k = 'request' then update messages set paid_at = now() where id = msg and user_id = uid and paid_at is null; end if;
  return case when fresh then 'new' else 'healed' end;
end $$;

-- bought credits don't run out while the AI is down on our side. the worker calls this every minute with whether the
-- AI is down: while it is, and once more when it comes back, every bought batch that was still good when the outage
-- began moves its expiry on by the time that passed. returns how many batches moved.
create or replace function public.pause_credit_expiry(down boolean) returns int
language plpgsql security definer set search_path = public as $$
declare
  since timestamptz;
  n int := 0;
begin
  select value::timestamptz into since from billing_settings where key = 'credit_expiry_clock' for update;
  if since is null then
    if down then
      insert into billing_settings(key, value) values ('credit_expiry_clock', now()::text) on conflict (key) do nothing;
    end if;
    return 0;
  end if;
  if down and now() - since < interval '10 minutes' then return 0; end if;
  update credit_grants set expires_at = expires_at + (now() - since) where source in ('pack', 'pro') and expires_at > since;
  get diagnostics n = row_count;
  if down then
    update billing_settings set value = now()::text where key = 'credit_expiry_clock';
  else
    delete from billing_settings where key = 'credit_expiry_clock';
  end if;
  return n;
end $$;

revoke all on function public.record_payment(text, uuid, text, uuid, uuid, numeric, text, jsonb, int, text, timestamptz, timestamptz, text, text) from public, anon, authenticated;
revoke all on function public.pause_credit_expiry(boolean) from public, anon, authenticated;
