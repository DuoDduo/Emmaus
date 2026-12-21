# Setting up Emmaus

This guide takes you from nothing to a working Emmaus that you can sign up to.
To put it online, follow [go-live.md](go-live.md) step by step.
It uses the hosted services' free plans, so you do not need Docker.

**Time:** about 30 minutes. **Cost:** free to start.

```mermaid
flowchart LR
    s1[1. Supabase<br/>accounts + database] --> s4
    s2[2. LiveKit<br/>video and voice] --> s4
    s3[3. Cloudflare R2<br/>recordings, optional] -.-> s4
    s4[4. Fill in the .env files] --> s5[5. pnpm dev] --> s6[6. Sign up and<br/>register your church]
```

## What you sign up for

| Service | What Emmaus uses it for | Sign-up link | Needed? |
| --- | --- | --- | --- |
| Supabase | Member accounts, sign-in emails, the database | <https://supabase.com/dashboard/sign-up> | Yes |
| LiveKit Cloud | Video calls, voice rooms, livestreams, recording | <https://cloud.livekit.io> | Yes |
| Cloudflare | R2 storage for recordings | <https://dash.cloudflare.com/sign-up> | Only for recording |
| Vercel | Hosting the website and API together | <https://vercel.com/signup> | To go online |
| Brevo | Reminder and announcement emails | <https://www.brevo.com> | Optional |
| API.Bible | Scripture text in the Bible panel | <https://scripture.api.bible> | Optional |
| Paystack, Stripe | Paid plans | <https://paystack.com>, <https://stripe.com> | Optional |

## 1. Supabase (accounts and database)

1. Sign up, then **New project**. Name it `emmaus`, choose a strong database
   password (save it), and pick the region closest to your church.
2. Create the tables. Open **SQL Editor > New query**, paste the whole of
   `supabase/migrations/20261217000000_initial_schema.sql`, and press **Run**.
   Do the same with `supabase/migrations/20261217000100_row_level_security.sql`.
   Then run `supabase/migrations/20261218000000_multi_church.sql`, which lets many
   churches share Emmaus. **If your tables already have data, back up first**
   (Database > Backups): it moves existing sessions into a church called
   "My Church" at `/c/my-church` and makes its most senior person the owner.
3. Open **Authentication > URL Configuration**:
   - **Site URL:** `http://localhost:3000`
   - **Redirect URLs:** add `http://localhost:3000/**`
4. Open **Project Settings > API** and keep this page open. You need:
   - **Project URL**
   - **anon public** key (safe for the browser)
   - **service_role** key (secret: only for the API)

> Supabase's built-in email sends only a few sign-in emails per hour. That is
> fine for testing. Before inviting the whole church, add your own email sender
> in **Authentication > Emails > SMTP Settings** (for example Resend or Brevo).

## 2. LiveKit Cloud (video and voice)

1. Sign up and create a project called `emmaus`.
2. Open **Settings > API Keys** and create a key. Keep:
   - **WebSocket URL** (starts with `wss://`)
   - **API Key**
   - **API Secret** (shown once)

## 3. Cloudflare R2 (recordings, optional)

Skip this to start faster. Everything works without it except the Record button,
which will say recording is not set up yet.

1. Sign up, open **R2 Object Storage** and create a bucket named `emmaus-recordings`.
2. Open **R2 > Manage API tokens > Create API token**, with **Object Read & Write**
   on that bucket. Keep the **Access Key ID** and **Secret Access Key**.
3. Your **Account ID** is on the R2 overview page.

## 4. Fill in the settings

In the `emmaus` folder:

```powershell
Copy-Item apps/api/.env.example apps/api/.env
```

```powershell
Copy-Item apps/web/.env.example apps/web/.env.local
```

Open both files and fill them in:

| File | Setting | Where it comes from |
| --- | --- | --- |
| `apps/api/.env` | `SUPABASE_URL` | Supabase Project URL |
| | `SUPABASE_SERVICE_ROLE_KEY` | Supabase service_role key |
| | `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | LiveKit step 2 |
| | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | R2 step 3 (or leave empty) |
| `apps/web/.env.local` | `NEXT_PUBLIC_SUPABASE_URL` | Supabase Project URL |
| | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon public key |

Never put the service_role key in the web file.

## 5. Start Emmaus

```powershell
pnpm setup
```

```powershell
pnpm dev
```

- Web app: <http://localhost:3000>
- API: <http://localhost:4000/health> (should say `"status": "ok"`)

## 6. Sign up and register your church

1. Open <http://localhost:3000/sign-up>, enter your name and email, and open the
   link in the email on the same computer.
2. Go to <http://localhost:3000/register>, choose your church's name and address
   (for example `/c/grace-chapel`). You become its **owner**.
3. In your church, open **Manage**. The setup checklist walks you through branding,
   inviting people and planning your first session. Invitations give you a link to
   send by email or WhatsApp; only that email address can use it.

Emmaus staff accounts (for the whole platform) are added only in the SQL Editor:

```sql
insert into platform_admins (profile_id)
select id from auth.users where email = 'you@example.com';
```

## Screens

| Address | Who | What it is for |
| --- | --- | --- |
| `/` | Anyone | What Emmaus is; register a church |
| `/sign-up`, `/sign-in` | Anyone | Join Emmaus, or get a sign-in link |
| `/register` | Signed in | Register a church (you become its owner) |
| `/invite/{token}` | Invited people | Accept an invitation |
| `/churches` | Signed in | Your churches |
| `/account` | Signed in | Your name, your churches, sign out |
| `/c/{church}` | Members | Church home: welcome, coming up, recordings, reminders |
| `/c/{church}/schedule` | Members | Every upcoming session; Join or Remind me |
| `/c/{church}/library` | Members | Watch recorded sessions |
| `/c/{church}/directory` | Members | People in the church (emails for pastors and up) |
| `/c/{church}/sessions/{id}` | Members | The live room: video or voice, shared Bible, quiz |
| `/c/{church}/admin` | Leaders | Overview and setup checklist |
| `/c/{church}/admin/sessions` | Leaders | Plan sessions, quizzes, recordings, end or cancel |
| `/c/{church}/admin/members` | Leaders | Approve requests (leaders); invite, roles, remove (pastors and up) |
| `/c/{church}/admin/branding` | Pastors | Logo, colour, tagline, welcome message |
| `/c/{church}/admin/settings` | Pastors | Name, details, time zone, public page, join requests |
| `/c/{church}/admin/audit` | Admins | Who changed what |

## Letting the church in from their phones

`localhost` only works on your own computer. To share Emmaus, put it online as
**one Vercel project at the repository root** (`vercel.json` runs the website at
`/` and the API at `/api`):

1. In Vercel, **Add New > Project**, import the repository and keep the **root
   directory as the repository root** (not `apps/web` or `apps/api`).
2. Add the settings (Project **Settings > Environment Variables**):
   - Every setting from `apps/api/.env`, with `API_PREFIX=/api` and `WEB_ORIGIN`
     set to your Vercel address (for example `https://emmaus.vercel.app`).
   - The `NEXT_PUBLIC_` settings from `apps/web/.env.local`, with
     `NEXT_PUBLIC_API_URL` set to your Vercel address followed by `/api`.
   - `CRON_SECRET`: a long random string (see "Background jobs" below).
3. In Supabase **URL Configuration**, change the Site URL to the Vercel address
   and add it to the Redirect URLs.
4. In LiveKit **Settings > Webhooks**, add `https://<your address>/api/webhooks/livekit`.
   This marks sessions live and ended, records attendance, and marks recordings ready.

Then share `https://<your address>/sign-up` with the church.

## Background jobs (reminders and emails)

There are no always-on workers. The database is the queue, and a scheduler calls
`/api/jobs/tick`, which sends due reminders and then queued emails (with retries).

- **Vercel Cron** (in `vercel.json`) calls it once a day; Vercel's Hobby plan allows
  no more. Vercel sends the `CRON_SECRET` setting automatically.
- **GitHub Actions** (`.github/workflows/jobs.yml`) calls it every 10 minutes. In the
  repository's **Settings > Secrets and variables > Actions**, add two secrets:
  `APP_URL` (your address, no trailing slash) and `CRON_SECRET` (the same value as
  in Vercel). Without them the workflow does nothing.

To check by hand:

```powershell
curl.exe -X POST -H "Authorization: Bearer <CRON_SECRET>" https://<your address>/api/jobs/tick
```

The platform admin page (below) shows when each job last ran and whether it failed.

## Email (Brevo, optional)

Without a key, emails are written to the API log instead of sent.

1. Sign up at <https://www.brevo.com>, then **Senders, domains & dedicated IPs** and
   verify the address (or domain) you will send from.
2. **SMTP & API > API keys > Generate a new API key**.
3. Set `BREVO_API_KEY`, `EMAIL_FROM_ADDRESS` (the verified address) and
   `EMAIL_FROM_NAME`.

## Scripture text (API.Bible, optional)

Without a key, the Bible panel shows the reference but not the verses.

1. Sign up at <https://scripture.api.bible> and create an app to get a key.
2. Choose a translation your licence allows. List them with:

   ```powershell
   curl.exe -H "api-key: <your key>" https://rest.api.bible/v1/bibles
   ```

3. Set `API_BIBLE_KEY` and `API_BIBLE_BIBLE_ID` (the `id` of your translation).
   The default id in `.env.example` has not been checked against your licence.

Passages are cached for 24 hours in the `bible_passages` table. Read API.Bible's
terms for your plan (copyright notices, caching and usage reporting) before launch:
Emmaus shows the copyright line it receives but does not send usage reports yet.

## Taking payments (Paystack and Stripe, optional)

Each provider is switched on by its secret key. Nothing is charged until you set
prices, and a plan changes only after the API has checked the payment with the
provider itself.

1. **Prices.** In the Supabase SQL editor, set the monthly price per currency in
   minor units (kobo, cents). For example ₦15,000 and $20 a month for Growth:

   ```sql
   update plans set prices = '{"NGN": {"monthly": 1500000}, "USD": {"monthly": 2000}}'
   where id = 'growth';
   ```

2. **Paystack** (<https://dashboard.paystack.com>): **Settings > API Keys & Webhooks**.
   Set `PAYSTACK_SECRET_KEY`, and set the webhook URL to
   `https://<your address>/api/webhooks/paystack`.
3. **Stripe** (<https://dashboard.stripe.com>):
   - Create one recurring monthly **Price** per plan, at the same amount as in the
     `plans` table, and set `STRIPE_PRICES`, for example
     `{"growth":"price_123","church":"price_456"}`.
   - Set `STRIPE_SECRET_KEY`.
   - **Developers > Webhooks > Add endpoint**:
     `https://<your address>/api/webhooks/stripe`, with the events
     `checkout.session.completed`, `invoice.paid`, `invoice.payment_failed` and
     `customer.subscription.deleted`. Set `STRIPE_WEBHOOK_SECRET` to its signing secret.
4. Use test keys first and pay with the providers' test cards, then switch to live keys.

A church owner pays from **Manage > Billing**. If a paid plan lapses (cancelled,
payment failed, or more than 3 days past its paid-until date), the free plan's limits
apply until it is renewed. Paystack payments here are one month at a time; there is
no automatic Paystack renewal yet.

## Platform admin (Emmaus staff)

Staff see every church and account at `/platform`: suspend or reactivate them (a
reason is required and audited), read the whole audit log, check job health and see
which services are set up (never their keys). Staff are added only with SQL:

```sql
insert into platform_admins (profile_id, note)
select id, 'Founder' from profiles where email = 'you@example.com';
```

## If something goes wrong

| What you see | What to do |
| --- | --- |
| The API stops at start-up and names a setting | That line in `apps/api/.env` is empty or misspelled |
| The web page says `Missing NEXT_PUBLIC_...` | Fill in `apps/web/.env.local`, then restart `pnpm dev` |
| "We could not find a member with that email" | Use **Join** first; sign-in is for people who have joined |
| No sign-in email arrives | Check spam; the free Supabase email is limited per hour |
| A white page with error 500 after building | Stop `pnpm dev`, delete `apps/web/.next`, start it again |
| `EACCES` when starting on a port | Windows reserves some ports; check with `netsh interface ipv4 show excludedportrange protocol=tcp` |
| Record says "not set up yet" | Add the R2 settings (step 3) and restart the API |
| Reminder emails never arrive | Check job runs at `/platform`; set `CRON_SECRET` and the GitHub secrets |
| The Bible panel says Scripture is not set up | Add `API_BIBLE_KEY` and restart the API |
| "Payments are not set up on this server" | Add that provider's secret key |
| "No NGN price is set for the Growth plan yet" | Set `plans.prices` (see "Taking payments") |

**Uploads from the Library page** go from the browser straight to R2, so the bucket
needs a CORS rule. In the bucket's **Settings > CORS policy**, add (your own address):

```json
[
  {
    "AllowedOrigins": ["https://<your address>", "http://localhost:3000"],
    "AllowedMethods": ["GET", "PUT", "HEAD"],
    "AllowedHeaders": ["Content-Type"],
    "MaxAgeSeconds": 3600
  }
]
```
