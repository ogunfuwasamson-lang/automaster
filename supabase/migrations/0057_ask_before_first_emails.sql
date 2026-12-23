-- audit, 23 dec 2026: emails the agents write to a school, a supervisor or a referee wait for the applicant's yes, which
-- is what the site and the privacy page say. New accounts start on "Ask me first", and accounts still on the old default
-- ("On its own, with undo") move to it for first emails. Anyone who chose the old setting themselves keeps it. (No agent
-- sends a follow-up email today, so existing accounts' setting for those stays as it is.)
-- (undo: set mode back to 'auto_undo' for the two capabilities, here and in the function)
create or replace function public.seed_default_grants(uid uuid) returns void
language sql set search_path = public, extensions, pg_temp as $$
  insert into grants(user_id, capability, mode, undo_seconds, ceiling_cents, rate_limit) values
    (uid, 'research',          'auto',      0,   null, null),
    (uid, 'draft',             'auto',      0,   null, null),
    (uid, 'prefill',           'auto',      0,   null, null),
    (uid, 'school.add_drop',   'auto',      0,   null, null),
    (uid, 'email.follow_up',   'approve',   600, null, '{"per_thread_per_week": 2}'),
    (uid, 'email.new_contact', 'approve',   600, null, '{"per_contact_total": 1, "per_day": 10}'),
    (uid, 'submit',            'auto',      0,   null, null),  -- still requires packet_approved_at (db-enforced)
    (uid, 'spend.app_fee',     'auto',      0,   0,    null),  -- ceiling = fee envelope; 0 means ask
    (uid, 'state_fact',        'approve',   0,   null, null),  -- any new claim about the user
    (uid, 'sign',              'approve',   0,   null, null),  -- never auto
    (uid, 'spend.deposit',     'approve',   0,   null, null)
  on conflict (user_id, capability) do nothing;
$$;

update public.grants g
   set mode = 'approve', updated_at = now()
 where g.capability = 'email.new_contact'
   and g.mode = 'auto_undo'
   and not exists (
     select 1 from public.events e
      where e.user_id = g.user_id and e.action = 'controls.dial_changed' and e.capability = g.capability and e.context->>'mode' = 'auto_undo'
   );

-- nothing already on its way without a yes: back to a draft, for them to read
update public.messages
   set status = 'draft', send_after = null
 where direction = 'out' and status = 'scheduled' and approved_by_user_at is null;
