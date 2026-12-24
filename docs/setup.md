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

The first Emmaus staff owner (for the whole platform) is added in the SQL Editor. Every
later member of staff is invited from the staff console:

```sql
insert into platform_admins (profile_id, note, role)
select id, 'Founder', 'owner' from profiles where email = 'you@example.com';
```

## Screens

| Address | Who | What it is for |
| --- | --- | --- |
| `/` | Anyone | What Emmaus is; register a church |
| `/sign-up`, `/sign-in` | Anyone | Join Emmaus, or sign in with a password or an email link |
| `/register` | Signed in | Register a church (you become its owner) |
| `/invite/{token}` | Invited people | Accept an invitation |
| `/join` | Signed in | Find a church by name and ask to join |
| `/churches` | Signed in | Your churches |
| `/account` | Signed in | Your name, your churches, sign out |
| `/support` | Signed in | Ask Emmaus for help and follow the replies |
| `/guest/{token}` | Anyone with a share link | Join a session as a guest, without an account |
| `/invite/staff/{token}` | Invited staff | Join the Emmaus staff |
| `/platform` | Emmaus staff | The staff console |
| `/c/{church}` | Members | Church home: welcome, coming up, recordings, reminders |
| `/c/{church}/schedule` | Members | Every upcoming session; Join or Remind me |
| `/c/{church}/library` | Members | Watch and download recordings and media |
| `/c/{church}/bible` | Members | Bible reader, notes and bookmarks |
| `/c/{church}/notifications` | Members | Notifications and preferences |
| `/c/{church}/directory` | Members | People in the church (emails for pastors and up) |
| `/c/{church}/sessions/{id}` | Members | The live room: video or voice, chat, shared Bible, quiz game, question box |
| `/c/{church}/admin` | Leaders | Overview and setup checklist |
| `/c/{church}/admin/sessions` | Leaders | Plan sessions, quizzes, recordings, end or cancel |
| `/c/{church}/admin/members` | Leaders | Approve requests (leaders); invite, roles, remove (pastors and up) |
| `/c/{church}/admin/branding` | Pastors | Logo, colour, tagline, welcome message |
| `/c/{church}/admin/settings` | Pastors | Name, details, time zone, public page, join requests |
| `/c/{church}/admin/announcements` | Leaders | Send announcements by email and in the app |
| `/c/{church}/admin/reports` | Pastors | Attendance by session and by person, with CSV downloads |
| `/c/{church}/admin/groups` | Pastors | Groups and campuses |
| `/c/{church}/admin/messages` | Pastors | The church's own greeting, signature and sender name for emails |
| `/c/{church}/admin/billing` | Admins | Plan, usage and payments |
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

- **Supabase** calls it every 5 minutes and is the one to rely on. Open **Integrations >
  Vault > Add new secret**, name it `cron_secret` (small letters), and give it the same value as
  `CRON_SECRET` in Vercel. Then run `supabase/migrations/20261224000300_job_timer.sql`.
  If your address is not `emmaus-one.vercel.app`, change `app_url` in the Vault.
- **Vercel Cron** (in `vercel.json`) calls it once a day; Vercel's Hobby plan allows
  no more. Vercel sends the `CRON_SECRET` setting automatically.
- **GitHub Actions** (`.github/workflows/jobs.yml`) is a spare. It asks for
  every 10 minutes, but GitHub has run it only every 3 to 9 hours. In the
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

1. **Prices.** The migration `20261224000400_yearly_billing.sql` sets the naira prices:
   Growth ₦30,000 a month or ₦300,000 a year, Church ₦80,000 or ₦800,000. To change one, or to
   add dollars, set the prices per currency in minor units (kobo, cents), for example:

   ```sql
   update plans
   set prices = '{"NGN": {"monthly": 3000000, "yearly": 30000000},
                  "USD": {"monthly": 2500, "yearly": 25000}}'
   where id = 'growth';
   ```

2. **Paystack** (<https://dashboard.paystack.com>): **Settings > API Keys & Webhooks**.
   Set `PAYSTACK_SECRET_KEY`, and set the webhook URL to
   `https://<your address>/api/webhooks/paystack`.
3. **Stripe** (<https://dashboard.stripe.com>):
   - Set `STRIPE_SECRET_KEY`. Nothing needs to be created in Stripe's product list: the
     amount comes from the `plans` table.
   - **Developers > Webhooks > Add endpoint**:
     `https://<your address>/api/webhooks/stripe`, with the events
     `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `invoice.paid`,
     `invoice.payment_failed`, `customer.subscription.updated` and
     `customer.subscription.deleted`. Set `STRIPE_WEBHOOK_SECRET` to its signing secret.
4. Use test keys first and pay with the providers' test cards, then switch to live keys.

A church owner pays from **Manage > Billing**, by the month or by the year. Stripe renews by
itself, and the owner can stop that. A Paystack payment covers one month or one year and is not
taken again; the owner gets an email before it ends. If a paid plan lapses (cancelled, payment
failed, or more than 3 days past its paid-until date), the free plan's limits apply until it is
renewed. Recordings are kept for 30 days after a plan ends before the free plan's 7 days apply.

### Giving a church a bigger plan by hand

Every church starts on Free: 200 members and 3 leaders. Until payments are switched on, or for a
church that pays another way, change its plan in the Supabase SQL editor. The staff console shows
a church's plan but cannot change it. Use the church's address name and one of `growth`, `church`
or `enterprise`:

```sql
insert into subscriptions (org_id, plan_id, status, current_period_end)
select id, 'church', 'active', null from organizations where slug = 'grace'
on conflict (org_id) do update
set plan_id = excluded.plan_id, status = 'active', current_period_end = null;
```

With no end date the plan does not run out by itself.

## Staff console (Emmaus staff)

Staff work from the staff console at `/platform`: an overview, the support inbox, the
error log, church applications, churches and people (suspend or reactivate, with a
reason that is audited), staff and teams, the activity log, and which services are set
up (never their keys).

- **Roles:** viewer (looks only), agent (also answers support and works errors), admin
  (also acts on churches and people and runs teams), owner (also manages staff).
- **Two-step sign-in:** every member of staff sets up an authenticator app the first
  time they open the console, then enters its code at each sign-in. Supabase Auth's
  two-step sign-in is on by default, so there is nothing to turn on.
- **Adding staff:** the first owner is added with SQL (above). After that, owners invite
  people from **Staff** by email; the link works for 7 days.
- **Lost phone:** an owner presses **Reset two-step sign-in** on that person's card. If
  the only owner loses theirs, run this in the SQL Editor and set it up again:

```sql
delete from auth.mfa_factors
where user_id = (select id from profiles where email = 'you@example.com');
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
