-- Creator pilot (Dec 2026): what the app needs on top of 0048 and 0049. New functions only; nothing existing changes.
--   creator_request_withdrawal_usd  a payout request in dollars, against pay that has cleared the 14-day hold
--   creator_referral_list_usd       the sign-up list with dollar earnings, the pack award and the hold date
--   creator_profile_ready           whether a referred account has filled every profile field the pilot asks for

create or replace function public.creator_profile_ready(uid uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce((
    select bool_and(creator_path_filled(p.profile, rp))
      from profiles p, creator_pay_settings s, unnest(s.required_paths) rp
     where p.id = uid and s.id = 'pilot'), false);
$$;

-- amount_ngn stays filled (the column is required): the naira equivalent at the stored pack prices' rate. the
-- creator's own currency gets the same treatment (fx_rate, amount_local), so the operator sees what to send; they
-- check it against the day's rate before paying.
create or replace function public.creator_request_withdrawal_usd(cid uuid, amt numeric, bank jsonb) returns text
language plpgsql security definer set search_path to 'public' as $$
declare
  payable numeric;
  minimum numeric;
  per_usd numeric;
  cur text := upper(coalesce(nullif(bank->>'currency', ''), 'NGN'));
  local_rate numeric;
begin
  if amt is null or amt <= 0 then return 'too_much'; end if;
  perform 1 from creators where id = cid and status = 'active' for update;
  if not found then return 'inactive'; end if;
  if exists (select 1 from creator_withdrawals where creator_id = cid and status = 'pending') then return 'pending'; end if;
  select min_payout_usd into minimum from creator_pay_settings where id = 'pilot';
  if amt < coalesce(minimum, 5) then return 'too_little'; end if;
  select b.payable_usd into payable from creator_balance_usd(cid) b;
  if round(amt, 2) > coalesce(payable, 0) then return 'too_much'; end if;
  select (v->'amounts'->>'NGN')::numeric / nullif((v->'amounts'->>'USD')::numeric, 0),
         case when cur = 'USD' then 1 else (v->'amounts'->>cur)::numeric / nullif((v->'amounts'->>'USD')::numeric, 0) end
    into per_usd, local_rate
    from (select value::jsonb v from billing_settings where key = 'pack_prices') x;
  insert into creator_withdrawals(creator_id, amount_ngn, amount_usd, currency, fx_rate, amount_local, bank)
  values (cid, greatest(1, ceil(round(amt, 2) * coalesce(per_usd, 1350))::int), round(amt, 2), cur,
          round(local_rate, 6), round(round(amt, 2) * local_rate, 2), bank);
  return 'ok';
end $$;

-- same shape as creator_referral_list (the operator console passes cid null and reveal true), plus the dollar columns
create or replace function public.creator_referral_list_usd(cid uuid, lim int, reveal boolean)
returns table(id uuid, creator_id uuid, user_id uuid, created_at timestamptz, status text, reason text, qualified_at timestamptz,
              earn_usd numeric, release_at timestamptz, pack_usd numeric, pack_status text, pack_release_at timestamptz,
              link_id uuid, has_cv boolean, has_profile boolean, initial text, email text)
language sql stable security definer set search_path to 'public' as $$
  select r.id, r.creator_id, case when reveal then r.user_id end, r.created_at, r.status, r.reason, r.qualified_at,
         r.earn_usd, r.release_at, r.pack_usd, r.pack_status, r.pack_release_at, r.link_id,
         exists (select 1 from documents d where d.user_id = r.user_id and d.kind = 'cv'),
         creator_profile_ready(r.user_id),
         upper(left(coalesce(nullif(trim(p.profile->'identity'->>'full_name'), ''), '?'), 1)),
         case when reveal then (select u.email::text from auth.users u where u.id = r.user_id) end
    from creator_referrals r left join profiles p on p.id = r.user_id
   where (cid is null or r.creator_id = cid)
   order by r.created_at desc
   limit least(greatest(lim, 1), 1000);
$$;

revoke all on function public.creator_profile_ready(uuid) from public, anon, authenticated;
revoke all on function public.creator_request_withdrawal_usd(uuid, numeric, jsonb) from public, anon, authenticated;
revoke all on function public.creator_referral_list_usd(uuid, int, boolean) from public, anon, authenticated;
