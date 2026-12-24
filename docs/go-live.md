# Going live, step by step

This takes what is built and committed on `main` and puts it online, then proves it
works. Do the steps in order and tick each **Check** before moving on. Every key
stays in Vercel or Supabase: never paste one into a chat, a commit or a screenshot.

Allow about two hours. Steps 1 to 6 make Emmaus live; steps 7 to 10 switch on the
optional services (email, Scripture, payments) and can come later.

## 0. Before you start

- [ ] Accounts: Supabase, LiveKit Cloud, Vercel, GitHub (you have these).
- [ ] Get the latest code to GitHub. In the `emmaus` folder:

  ```powershell
  git push origin main
  ```

- [ ] **Check:** on <https://github.com/DuoDduo/Emmaus/commits/main> the top commit
  is the newest one in `git log --oneline -1`.

## 1. Database (Supabase)

If your Supabase project already holds real members, back it up first
(**Database > Backups**), because `20261218000000_multi_church.sql` changes roles.

1. Open the project's **SQL Editor > New query**.
2. Run every file in `supabase/migrations`, **one at a time, oldest first**: paste
   the whole file, press **Run**, wait for "Success", then the next. The order is:

   | # | File |
   | --- | --- |
   | 1 | `20261217000000_initial_schema.sql` |
   | 2 | `20261217000100_row_level_security.sql` |
   | 3 | `20261218000000_multi_church.sql` |
   | 4 | `20261221000000_notifications.sql` |
   | 5 | `20261221000100_reminder_delivery.sql` |
   | 6 | `20261221000200_bible_cache.sql` |
   | 7 | `20261221000300_live_room.sql` |
   | 8 | `20261221000400_attendance.sql` |
   | 9 | `20261221000500_platform_admin.sql` |
   | 10 | `20261221000600_billing.sql` |
   | 11 | `20261221000700_media_library.sql` |
   | 12 | `20261221000800_bible_notes.sql` |
   | 13 | `20261221000900_events.sql` |
   | 14 | `20261221001000_account_lifecycle.sql` |
   | 15 | `20261221001100_church_applications.sql` |
   | 16 | `20261221001200_plan_choice_and_recording_retention.sql` |

   Skip files you already ran before (the first three may be done). If one fails,
   stop and keep the error text: do not edit the file and run it again half-done.
   New files may be added while building continues; run them the same way, in order.
3. **Check:** in **Table Editor** you can see `organizations`, `notifications`,
   `email_outbox`, `room_messages`, `job_runs` and `payment_checkouts`.

## 2. Video (LiveKit Cloud)

1. <https://cloud.livekit.io> > your project > **Settings > Keys**: keep the
   **URL** (`wss://...`), **API key** and **API secret** for step 4.
2. The webhook is added in step 6, once you have the address.

## 3. Recordings storage (Cloudflare R2, optional)

Skip to start faster; everything except **Record** works without it.
Bucket `emmaus-recordings`, an API token with Object Read & Write, and the Account
ID (details in [setup.md](setup.md), step 3).

## 4. Hosting (Vercel)

1. **Add New > Project**, import `DuoDduo/Emmaus`. **Root Directory: leave it as the
   repository root** (`vercel.json` there runs the website at `/` and the API at
   `/api`).
2. **Settings > Environment Variables**, for Production:

   | Name | Value |
   | --- | --- |
   | `API_PREFIX` | `/api` |
   | `WEB_ORIGIN` | Your address, e.g. `https://emmaus.vercel.app` |
   | `SUPABASE_URL` | Supabase **Project URL** |
   | `SUPABASE_SERVICE_ROLE_KEY` | Supabase **service_role** key (secret) |
   | `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | Step 2 |
   | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Step 3, or leave out |
   | `R2_BUCKET` | `emmaus-recordings` |
   | `CRON_SECRET` | A long random string (make one below) |
   | `NEXT_PUBLIC_API_URL` | Your address followed by `/api` |
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase **Project URL** |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase **anon public** key (never service_role) |
   | `NEXT_PUBLIC_CONTACT_EMAIL` | Where the contact page sends people |

   A random `CRON_SECRET`:

   ```powershell
   python -c "import secrets; print(secrets.token_urlsafe(32))"
   ```

3. **Deployments > Redeploy** (or Deploy). Wait for "Ready".
4. **Check:** `https://<your address>/api/health` shows `"status": "ok"`, and
   `https://<your address>/` shows the home page.

If the address is not known until the first deploy, deploy once, then set
`WEB_ORIGIN` and `NEXT_PUBLIC_API_URL` and redeploy: `NEXT_PUBLIC_` values are
fixed at build time.

## 5. Sign-in links (Supabase Auth)

1. **Authentication > URL Configuration**: **Site URL** = your address; add
   `https://<your address>/**` to **Redirect URLs**.
2. Supabase's built-in email sends only a few sign-in emails an hour. For a real
   church, set **Authentication > Emails > SMTP Settings** to Brevo's SMTP (host
   `smtp-relay.brevo.com`, port 587, login and SMTP key from Brevo **SMTP & API**).
3. **Check:** sign up at `https://<your address>/sign-up` with your own email. The
   link arrives and opens Emmaus signed in.

## 6. Webhooks and background jobs

1. **LiveKit:** **Settings > Webhooks > Create**:
   `https://<your address>/api/webhooks/livekit`. This marks sessions live and ended,
   records attendance and finishes recordings.
2. **GitHub:** the repository's **Settings > Secrets and variables > Actions > New
   repository secret**, twice:
   - `APP_URL` = `https://<your address>` (no slash at the end)
   - `CRON_SECRET` = the same value as in Vercel
3. **Supabase:** **Integrations > Vault > Add new secret**, named `cron_secret` in small
   letters, with the same value as in Vercel. Then run
   `supabase/migrations/20261224000300_job_timer.sql` in the SQL Editor. This is what sends reminders on time, every 5 minutes.
4. **Actions > Background jobs > Run workflow**.
5. **Check:** the run is green and its log does **not** say "skipping". Also:

   ```powershell
   curl.exe -X POST -H "Authorization: Bearer <CRON_SECRET>" https://<your address>/api/jobs/tick
   ```

   answers with JSON counts, not 401.

## 7. You as Emmaus staff

In the Supabase SQL Editor, with the email you signed up with:

```sql
insert into platform_admins (profile_id, note, role)
select id, 'Founder', 'owner' from profiles where email = 'you@example.com';
```

That makes you the first owner. Everyone after you is invited from the staff console
(**Staff and teams**, then **Invite someone to the staff**): they get an email with a link,
make their Emmaus account (or sign in) with that email, and join as an owner, admin, agent
or viewer.

Staff must use two-step sign-in. The first time anyone opens the console, you included, it
shows a QR code to scan with an authenticator app (Google Authenticator, Microsoft
Authenticator, 1Password), then asks for the six-digit code each time they sign in. This is
Supabase Auth's own two-step sign-in, which is on by default, so there is nothing to turn
on. If someone loses their phone, an owner presses **Reset two-step sign-in** on their card.
If the only owner loses theirs, run this in the SQL Editor and set it up again:

```sql
delete from auth.mfa_factors
where user_id = (select id from profiles where email = 'you@example.com');
```

**Check:** `https://<your address>/platform` opens the staff console, and **System** shows
which providers are set up (yes or no, never keys).

## 8. Email (Brevo)

Verify a sender in Brevo, create an API key, then in Vercel set `BREVO_API_KEY`,
`EMAIL_FROM_ADDRESS` (the verified sender) and `EMAIL_FROM_NAME`. Redeploy.
**Check:** send an announcement from **Manage > Announcements**; it arrives within
about 10 minutes (the next job run) and `/platform` shows the job run as ok.

## 9. Scripture (API.Bible)

Get a key at <https://scripture.api.bible>, choose a translation your licence
allows, then set `API_BIBLE_KEY` and `API_BIBLE_BIBLE_ID`. Redeploy.
**Check:** in a session room, open the Bible panel at a passage: the verses and the
copyright line appear.

## 10. Payments (Paystack, Stripe)

Use **test keys first**. Full steps are in [setup.md](setup.md), "Taking payments":
prices in `plans.prices`, `PAYSTACK_SECRET_KEY`, `STRIPE_SECRET_KEY`,
`STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICES`, and the webhook URLs
`/api/webhooks/paystack` and `/api/webhooks/stripe`.
**Check:** as a church owner, **Manage > Billing > Upgrade**, pay with the provider's
test card. Back in Emmaus the plan shows as changed, and the audit log has
`billing.plan_changed`. Only then switch to live keys.

## 11. Before real churches rely on it

- **Supabase Pro** ($25 a month): the free plan pauses a project after a week without
  use and keeps no backups. Pro never pauses and keeps daily backups for 7 days.
- **Vercel Pro** ($20 a month): the free plan stops a site for 30 days when a limit is
  reached. On Pro, background jobs can run from Vercel itself: in `vercel.json` change
  the cron schedule to `"*/10 * * * *"` and the GitHub job in
  `.github/workflows/jobs.yml` can be switched off. Keep the daily schedule on the free
  plan, which refuses anything more often.
- **Checks**: `.github/workflows/ci.yml` runs the API tests and lint and the website's
  formatting, types and build on every pull request. Merge only when they are green.
- **Room traffic**: rooms send changes to everyone at once over LiveKit, so the browser
  only re-reads chat, raised hands and questions once a minute as a safety net, and
  LiveKit sends each phone only the video size it shows (`features/room/room-options.ts`).
- **Growing past the first churches**: [scaling-plan.md](scaling-plan.md) sets out what
  to change, and what it costs, at 5,000, 25,000, 100,000, 250,000 and 1 million users.

## Proving it is live: the full walk-through

Do this once, with two people (or two browsers, one a private window):

| # | Who | Do | You should see |
| --- | --- | --- | --- |
| 1 | You | Register a church at `/register` | The church admin with a setup checklist |
| 2 | You | **Manage > Members > Invite** a second email | A link to share |
| 3 | Friend | Open the link, sign in | They are a member of the church |
| 4 | You | **Manage > Sessions > New**, starting in 15 minutes | It is in their schedule |
| 5 | Friend | **Remind me** (email, 10 minutes) | The reminder email arrives on time |
| 6 | You | Open the session room | It goes live |
| 7 | Friend | Join | "Waiting to be let in" |
| 8 | You | **People > Admit** | They are in, with video |
| 9 | Both | Chat, raise a hand, open the Bible panel | All of it shows on both screens |
| 10 | You | **Record**, stop after a minute | It appears in **Library** minutes later (R2 only) |
| 11 | You | **End for everyone** | Both are out; attendance shows both of you |
| 12 | You | **Manage > Attendance** | The session with two people |

If every row matches, Emmaus is live.

## If a step fails

| What you see | Likely cause |
| --- | --- |
| `/api/health` is 404 | Vercel Root Directory is not the repo root, or `API_PREFIX` is not `/api` |
| Pages say they cannot reach the API | `NEXT_PUBLIC_API_URL` is wrong; fix it and **redeploy** |
| The API answers 500 on everything | A Supabase or LiveKit setting is missing; Vercel **Logs** names it |
| CORS error in the browser console | `WEB_ORIGIN` is not exactly your address (no trailing slash) |
| Sign-in link opens localhost | Supabase **Site URL** still says localhost (step 5) |
| Jobs workflow says "skipping" | The GitHub secrets are missing or misnamed (step 6) |
| Jobs answer 401 | `CRON_SECRET` differs between Vercel and GitHub |
| A session never goes live or ends | The LiveKit webhook URL is missing or wrong (step 6) |
| A migration fails | Keep the error, run nothing more, and share that text |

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
