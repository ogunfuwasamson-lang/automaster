# Gmail push notifications: setup

With push on, Gmail tells Ivyward as soon as mail arrives in a connected inbox, and that applicant's inbox check runs
at once. Inboxes with a live watch are then polled only every 6 hours, as the safety net Google advises. Without
push, inboxes are polled as before (every 5 minutes for applicants a school or sponsor may write to soon, hourly for
the rest). Code: `src/lib/gmail-push.ts`, `src/app/api/mail/push/route.ts`.

## Steps (about 10 minutes)

1. Run `supabase/migrations/0044_gmail_push.sql` in the Supabase SQL editor (it adds `watch_expires_at` and
   `watch_error` to `mail_accounts`).
2. In Google Cloud, open the project that holds Ivyward's Gmail OAuth client (the one `GOOGLE_CLIENT_ID` belongs to)
   and enable the **Cloud Pub/Sub API**.
3. Pub/Sub > Topics > **Create topic**, for example `ivyward-gmail`. Its full name is
   `projects/<PROJECT_ID>/topics/ivyward-gmail`.
4. On the topic, **Permissions** > Add principal `gmail-api-push@system.gserviceaccount.com` with the role
   **Pub/Sub Publisher**. (If your organisation restricts sharing by domain, add an exception for this account.)
5. Make a secret token:

   ```bash
   openssl rand -hex 32
   ```

6. On the topic, **Create subscription**: delivery type **Push**, endpoint
   `https://<your app address>/api/mail/push?token=<the token>`, acknowledgement deadline 30 seconds, the default
   retry policy.
7. Set these on the host and redeploy:

   ```
   GMAIL_PUSH_TOPIC=projects/<PROJECT_ID>/topics/ivyward-gmail
   GMAIL_PUSH_TOKEN=<the token>
   ```

   On Agent37, save each as its own GitHub Actions secret (Settings > Secrets and variables > Actions) with those
   names: the deploy workflow puts them in the app's environment over whatever `AGENT37_ENV` holds. Then re-run
   "Deploy to Agent37" (or push to main). On Vercel, add them under the project's Environment Variables.

Ivyward's own setup (8 Dec 2026): project `automaster-512613` (the "automaster" project, which holds the
"automaster web" OAuth client and has the Gmail API on), Pub/Sub API enabled, topic
`projects/automaster-512613/topics/ivyward-gmail` with `gmail-api-push@system.gserviceaccount.com` as Pub/Sub
Publisher. The push subscription and `GMAIL_PUSH_TOKEN` are made by the founder (the token is a secret).

New connections get a watch straight away; every inbox already connected gets one at the next daily renewal
(00:00 UTC). Watches are renewed when two days or less are left (Gmail stops after 7).

## Checking it

```sql
select count(*) filter (where watch_expires_at > now()) as watched,
       count(*) filter (where watch_error is not null) as refused
from public.mail_accounts where status = 'active';
```

`watch_error` says why Gmail refused a watch.

Only inboxes connected through Ivyward's own Google app can be watched. Gmail takes a watch only on a topic in the
Google project that owns the app the inbox signed in with, and an inbox connected through Composio signed in with
Composio's app (project `quick-keel-416609`): Gmail answers "Invalid topicName does not match
projects/quick-keel-416609/topics/*" (seen 8 Dec 2026, when every connected inbox was a Composio one). The daily pass
skips those inboxes (`watchable` in lib/gmail-push-rules), and they stay on polling. Push reaches applicants once they
connect through Ivyward's own Google app, which needs Google's verification for read access first.
