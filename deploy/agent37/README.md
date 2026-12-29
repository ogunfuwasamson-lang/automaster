# Production: Agent37 behind Cloudflare

How tryivyward.com runs (since the move off Vercel in November 2026), how a change reaches it, and how to set it up
again from nothing.

## What runs where

- **Agent37 instance** (always on, 2 vCPU / 4 GB, about $5–9 a month): `start.sh` starts three processes:
  - Next.js as a standalone server on `127.0.0.1:3001`, with a full Chromium for the portal runner;
  - `front.mjs` on `:3000`, the public port. It passes the visitor's real host and country on to Next only when the
    request carries `FRONT_PROXY_SECRET` from the Cloudflare worker, so nobody can set them themselves;
  - `cron.mjs`, which calls `/api/worker` every minute with `CRON_SECRET` (made new by every deploy, never set by hand).
- **Second Agent37 instance, "Ivyward forms"** (since 22 December 2026, 2 vCPU / 4 GB): fills application forms, so the
  browsers don't slow the site down. The same app with `ROLE=runner` and no scheduler.
- **Cloudflare (free)**: keeps tryivyward.com's DNS (mail forwarding and the email providers' records) and runs
  `deploy/cloudflare/worker.js`, which forwards the site to the instance with the visitor's domain and country, and
  keeps the second copy of applicants' files in the R2 bucket `ivyward-file-copies` (`docs/BACKUPS.md`).
- **Elsewhere**: Supabase (database, auth, storage), the email providers, Bachs, Composio, Meta's WhatsApp Cloud API,
  Monid, the Chrome Web Store listing and Google Search Console.

Agent37's own custom-domain feature isn't used: it takes over the whole domain's DNS (which would break email) and
needs $100 of top-ups first.

## How a change goes live

Every push to `main` runs **CI** (types, lint, tests). When it passes, **Deploy to Agent37**
(`.github/workflows/deploy-agent37.yml`) starts with the commit that was checked; when it fails, nothing goes live. An
older commit whose checks finish late is skipped, so it can't replace a newer one. To deploy without waiting, run the
workflow by hand (Actions > Deploy to Agent37 > Run workflow). The build tool is pinned in `deploy.sh`
(`agent37@0.4.1`): it holds the key to the servers, so read a new version's notes before changing it. The deploy builds the app, writes `env.production` from the `AGENT37_ENV`
secret, and updates the instance named by `AGENT37_INSTANCE_ID`. Deploys queue one at a time; when a newer commit
lands first, the older deploy can be cancelled and the newer one (which contains it) goes out instead.

After the update the deploy asks `/api/health` until the site has answered three times in a row. If it doesn't within
about four minutes the run ends red, and GitHub emails whoever pushed.

Database migrations are not applied by the deploy. Apply each new file in `supabase/migrations/` to production
yourself, in order. Build an index on a large table with `CREATE INDEX CONCURRENTLY`, one statement at a time and
outside a transaction, so the table isn't locked.

## Settings

The repository's Actions secrets:

| Secret | What it is |
|---|---|
| `AGENT37_API_KEY` | Agent37 workspace API key |
| `AGENT37_ENV` | The whole env file (`KEY=value` lines); every name is listed in `env.example` |
| `AGENT37_INSTANCE_ID` | The instance to update (printed by the first deploy) |
| `SUPABASE_SERVICE_ROLE_KEY` | The server's Supabase key (a "secret key" from Supabase > Project Settings > API keys). Wins over the line in `AGENT37_ENV`, if it works: the deploy tries it first and keeps the older one if it doesn't (to check a new one in seconds: Run workflow, tick "Only check that the saved keys work"). The line in `AGENT37_ENV` is the older kind of key, switched off on 23 December 2026, so there is nothing to fall back to: a replacement has to work. |
| `COMPOSIO_API_KEY`, `GOOGLE_PICKER_KEY`, `WHATSAPP_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, `BREVO_API_KEY`, `AWS_SES_REGION`, `AWS_SES_ACCESS_KEY_ID`, `AWS_SES_SECRET_ACCESS_KEY`, `EMAIL_PROVIDERS`, `UNOSEND_API_KEY`, `MONID_API_KEY`, `GMAIL_PUSH_TOPIC`, `GMAIL_PUSH_TOKEN` | Optional. Each replaces the same line in `AGENT37_ENV`, so one key can change without pasting the whole file again |
| `APPLE_SIGNIN_KEY`, `APPLE_PUSH_KEY` | Optional, for the iPhone app: Apple's two `.p8` files, each as one line of base64. Everything else the app needs is a plain line in the env file (`docs/APP_API.md`, "Setting it up") |
| `GOOGLE_APP_ACCOUNT`, `GOOGLE_PLAY_PUSH_TOKEN` | Optional, for the Android app: Google's service account file as one line of base64, and the word that proves a purchase notice came from Google Play. The rest are plain lines in the env file |

A secret's contents can't be read back from GitHub: keep the env file somewhere safe.

## Setting it up again from nothing

### 1. Agent37

1. In the Agent37 dashboard (workspace `95ZQqMBVk7qTOZxCnfOq`), add credit to the wallet and create an **API key**.
2. Make the environment file from `env.example`, and add `FRONT_PROXY_SECRET=` with a long random string
   (`openssl rand -hex 32`).

### 2. First deploy

Either on your computer:

```bash
export AGENT37_API_KEY=sk_live_...
bash deploy/agent37/deploy.sh          # builds, creates the instance, prints its id and public URL
```

or in GitHub: add the secrets `AGENT37_API_KEY` and `AGENT37_ENV`, then run **Deploy to Agent37** from the Actions tab.

Save the printed instance id as `AGENT37_INSTANCE_ID` (in your shell, or as a GitHub secret). From then on every
push to main updates the same instance. Open `https://ivyward-<instance-id>.agent37.app` to check the site.

### 3. Point tryivyward.com at it (Cloudflare)

1. In Cloudflare, **Add a site**: tryivyward.com. Cloudflare copies the existing DNS records; check the MX, `send.`
   and TXT (SPF/DKIM) records are all there.
2. At Namecheap, set the nameservers to the two Cloudflare gives you. Email keeps working throughout.
3. Workers & Pages > Create Worker > paste `deploy/cloudflare/worker.js` and press Deploy. **CI doesn't deploy it: paste
   it again whenever the file changes.** Under Settings > Variables add
   `ORIGIN = https://ivyward-<instance-id>.agent37.app` and `FRONT_PROXY_SECRET` (same value as on the instance).
4. Add routes `tryivyward.com/*` and `www.tryivyward.com/*` to the Worker. Give `tryivyward.com` and `www` proxied
   DNS records (orange cloud) pointing anywhere, for example `AAAA 100::`.

### 4. Afterwards

- **What the worker does besides forwarding**: it sends `http://` and `www.` to `https://tryivyward.com` (one address
  for every page, or search engines find each page twice); it keeps public pages at Cloudflare for five minutes (for crawlers and
  returning visitors who aren't signed in; a first visit and links with `?ref=` or `utm_` always reach the server, which
  notes where people came from), keeps build files for a year, and sets the rule that no other site may show Ivyward in
  a frame, because Agent37 writes over ours. `tests/cloudflare-worker.test.ts` covers all of it. A page it answered
  itself carries `x-ivw-cache: hit`.
- **A second machine for form filling** (optional, a monthly cost at Agent37): Actions > **Deploy to Agent37** > Run
  workflow, tick "Create the second machine". It runs the same app without the scheduler (`ROLE=runner`), later pushes
  update both, and the deploy gives the main machine its address (`RUNNER_URL`) once it has answered three times in a row
  (`healthy.sh`). If it doesn't answer, then or later, the main machine fills forms itself. To go back, delete the instance "Ivyward forms" in Agent37 and deploy again.
- **Monitoring**: `https://tryivyward.com/api/health` answers 200 when all is well, and 503 when the database doesn't
  answer or the worker hasn't run for 90 minutes. GitHub asks it every fifteen minutes (`.github/workflows/watch.yml`):
  when it isn't well four times in a row an issue is opened, which GitHub emails to everyone who watches the repository,
  and it's closed when the site is well again. An outside monitor that asks every five minutes (UptimeRobot's free plan
  is enough) notices sooner. The usual cause is the hosting balance: keep automatic top-up on in Agent37's billing page.
- **The script policy**: signed-in pages only report what it would block. After a week with no "Scripts the browser rule
  would block" under Agents and system, set `CSP_ENFORCE=1` in `AGENT37_ENV` and deploy; remove it to go back. The
  Cloudflare worker must be on its December 2026 version first, or Agent37's own rule replaces ours.
- The Supabase `pg_cron` ping to `/api/worker` can stay on as a backup (jobs are locked, so a second ping is harmless).
- Meta's WhatsApp webhook points at `https://tryivyward.com/api/whatsapp/webhook`, with the same verify token as
  `WHATSAPP_VERIFY_TOKEN`.
- The Telegram bot's webhook needs no setting up by hand: with `TELEGRAM_BOT_TOKEN` saved, the worker points it at
  `https://tryivyward.com/api/telegram/webhook` every hour. To change the token, use /revoke in @BotFather, save the new
  one and deploy.
