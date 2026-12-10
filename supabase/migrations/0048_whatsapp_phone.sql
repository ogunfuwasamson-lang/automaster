-- the number a student linked on WhatsApp is their phone on school forms too (founder, 10 dec 2026). New links save it
-- as they happen (lib/whatsapp-phone); this fills it in for accounts linked before, so the question cards stop asking
-- for a phone and the agents put the number on forms. A phone they gave themselves, or "doesn't apply", is left
-- alone. Safe to run again.
update public.profiles p
set portal_details = coalesce(p.portal_details, '{}'::jsonb) || jsonb_build_object('phone', '+' || regexp_replace(w.phone, '\D', '', 'g'))
from public.whatsapp_contacts w
where w.user_id = p.id
  and w.phone is not null
  and length(regexp_replace(w.phone, '\D', '', 'g')) between 8 and 15
  and coalesce(trim(p.portal_details ->> 'phone'), '') = ''
  and not (coalesce(p.portal_details -> '_skipped', '[]'::jsonb) ? 'phone');
