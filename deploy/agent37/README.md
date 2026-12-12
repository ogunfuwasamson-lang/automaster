# Production: Agent37 behind Cloudflare

How tryivyward.com runs (since the move off Vercel in November 2026), how a change reaches it, and how to set it up
again from nothing.

## What runs where

- **Agent37 instance** (always on, 2 vCPU / 4 GB, about $5–9 a month): `start.sh` starts three processes:
  - Next.js as a standalone server on `127.0.0.1:3001`, with a full Chromium for the portal runner;
  - `front.mjs` on `:3000`, the public port. It passes the visitor's real host and country on to Next only when the
    request carries `FRONT_PROXY_SECRET` from the Cloudflare worker, so nobody can set them themselves;
  - `cron.mjs`, which calls `/api/worker` every minute with `CRON_SECRET`.
- **Cloudflare (free)**: keeps tryivyward.com's DNS (mail forwarding and the email providers' records) and runs
  `deploy/cloudflare/worker.js`, which forwards the site to the instance with the visitor's domain and country.
- **Elsewhere**: Supabase (database, auth, storage), the email providers, Bachs, Composio, Meta's WhatsApp Cloud API,
  Monid, the Chrome Web Store listing and Google Search Console.

Agent37's own custom-domain feature isn't used: it takes over the whole domain's DNS (which would break email) and
needs $100 of top-ups first.

## How a change goes live

Every push to `main` runs two workflows: **CI** (types, lint, tests) and **Deploy to Agent37**
(`.github/workflows/deploy-agent37.yml`). The deploy builds the app, writes `env.production` from the `AGENT37_ENV`
secret, and updates the instance named by `AGENT37_INSTANCE_ID`. Deploys queue one at a time; when a newer commit
lands first, the older deploy can be cancelled and the newer one (which contains it) goes out instead.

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
| `COMPOSIO_API_KEY`, `GOOGLE_PICKER_KEY`, `WHATSAPP_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, `BREVO_API_KEY`, `AWS_SES_REGION`, `AWS_SES_ACCESS_KEY_ID`, `AWS_SES_SECRET_ACCESS_KEY`, `EMAIL_PROVIDERS`, `UNOSEND_API_KEY`, `MONID_API_KEY`, `GMAIL_PUSH_TOPIC`, `GMAIL_PUSH_TOKEN` | Optional. Each replaces the same line in `AGENT37_ENV`, so one key can change without pasting the whole file again |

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
3. Workers & Pages > Create Worker > paste `deploy/cloudflare/worker.js`. Under Settings > Variables add
   `ORIGIN = https://ivyward-<instance-id>.agent37.app` and `FRONT_PROXY_SECRET` (same value as on the instance).
4. Add routes `tryivyward.com/*` and `www.tryivyward.com/*` to the Worker. Give `tryivyward.com` and `www` proxied
   DNS records (orange cloud) pointing anywhere, for example `AAAA 100::`.

### 4. Afterwards

- The Supabase `pg_cron` ping to `/api/worker` can stay on as a backup (jobs are locked, so a second ping is harmless).
- Meta's WhatsApp webhook points at `https://tryivyward.com/api/whatsapp/webhook`, with the same verify token as
  `WHATSAPP_VERIFY_TOKEN`.
