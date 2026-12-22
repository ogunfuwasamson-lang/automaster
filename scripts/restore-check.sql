-- run this in the live project and in a restored copy (docs/BACKUPS.md), then compare the two. read only: counts and the
-- newest row of each table that matters, no names or contents.
select 'profiles' as what, count(*) as rows, max(created_at) as newest from public.profiles
union all select 'applications', count(*), max(created_at) from public.applications
union all select 'applications signed or sent', count(*), max(updated_at) from public.applications where status in ('packet_approved', 'submitted', 'under_review', 'admitted', 'accepted')
union all select 'essay versions', count(*), max(created_at) from public.artifact_versions
union all select 'documents', count(*), max(created_at) from public.documents
union all select 'files listed in storage', count(*), max(created_at) from storage.objects
union all select 'events', count(*), max(created_at) from public.events
union all select 'credit entries', count(*), max(created_at) from public.credit_ledger
union all select 'payments', count(*), max(created_at) from public.billing_events
union all select 'jobs', count(*), max(created_at) from public.jobs
union all select 'sign-ins', count(*), max(created_at) from auth.users
order by 1;
