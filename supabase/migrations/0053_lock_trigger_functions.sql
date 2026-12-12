-- 12 Dec 2026: Supabase's security advisor flagged three SECURITY DEFINER functions that anyone, signed in or not,
-- could call through /rest/v1/rpc. All three are trigger functions: handle_new_user (auth.users insert creates the
-- profile and default grants), events_append_only (guards events) and rls_auto_enable (an event trigger that turns
-- on RLS for new public tables; made in the dashboard, so it may not exist in other databases).
-- Postgres checks EXECUTE on a trigger function only when the trigger is created, never when it fires, so the auth
-- service, the app and migrations keep working. Nobody calls them by RPC: a trigger function errors when called
-- directly anyway. Revoking keeps them off the public API. postgres and service_role keep EXECUTE.
do $$
declare f text;
begin
  foreach f in array array['public.handle_new_user()', 'public.events_append_only()', 'public.rls_auto_enable()'] loop
    if to_regprocedure(f) is not null then
      execute format('revoke execute on function %s from public, anon, authenticated', f);
    end if;
  end loop;
end $$;
