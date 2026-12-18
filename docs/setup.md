# Setting up Emmaus

This guide takes you from nothing to a working Emmaus that you can sign up to.
It uses the hosted services' free plans, so you do not need Docker.

**Time:** about 30 minutes. **Cost:** free to start.

```mermaid
flowchart LR
    s1[1. Supabase<br/>accounts + database] --> s4
    s2[2. LiveKit<br/>video and voice] --> s4
    s3[3. Cloudflare R2<br/>recordings, optional] -.-> s4
    s4[4. Fill in the .env files] --> s5[5. pnpm dev] --> s6[6. Sign up and<br/>make yourself admin]
```

## What you sign up for

| Service | What Emmaus uses it for | Sign-up link | Needed? |
| --- | --- | --- | --- |
| Supabase | Member accounts, sign-in emails, the database | <https://supabase.com/dashboard/sign-up> | Yes |
| LiveKit Cloud | Video calls, voice rooms, livestreams, recording | <https://cloud.livekit.io> | Yes |
| Cloudflare | R2 storage for recordings | <https://dash.cloudflare.com/sign-up> | Only for recording |

## 1. Supabase (accounts and database)

1. Sign up, then **New project**. Name it `emmaus`, choose a strong database
   password (save it), and pick the region closest to your church.
2. Create the tables. Open **SQL Editor > New query**, paste the whole of
   `supabase/migrations/20261217000000_initial_schema.sql`, and press **Run**.
   Do the same with `supabase/migrations/20261217000100_row_level_security.sql`.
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

## 6. Sign up, then make yourself admin

1. Open <http://localhost:3000/sign-up>, enter your name and email, and open the
   link in the email on the same computer.
2. Everyone starts as a member. Make yourself admin once, in Supabase
   **SQL Editor** (put your own email in):

   ```sql
   update profiles set role = 'admin'
   where id = (select id from auth.users where email = 'you@example.com');
   ```

3. Refresh Emmaus. The header now shows **Plan** and **Members**. From
   **Members** you can make other people leaders or admins, with no more SQL.

## Screens

| Address | Who | What it is for |
| --- | --- | --- |
| `/sign-up` | Anyone | Join with a name and email |
| `/sign-in` | Members | Get a sign-in link |
| `/` | Members | The next few sessions |
| `/schedule` | Members | Every upcoming session; Join or Remind me |
| `/sessions/:id` | Members | The live room: video or voice, shared Bible, quiz |
| `/library` | Members | Watch recorded sessions |
| `/profile` | Members | Your name, your reminders, sign out |
| `/schedule/new` | Leaders | Plan a session |
| `/schedule/:id` | Leaders | Open the room, cancel, see quizzes and recordings |
| `/schedule/:id/quiz/new` | Leaders | Write a quiz |
| `/members` | Admins | Give people the leader or admin role |

Inside the room, leaders also see **Record**, and **Run a quiz**, which shows
each question to everyone and then the results board.

## Letting the church in from their phones

`localhost` only works on your own computer. To share Emmaus, put it online:

1. **Web app** on Vercel (<https://vercel.com>): import the project and set the
   root folder to `apps/web`. Add the three `NEXT_PUBLIC_` settings, with
   `NEXT_PUBLIC_API_URL` set to the API's address from step 2.
2. **API** on Render (<https://render.com>) as a Web Service, root folder `apps/api`:
   - Build command: `pip install uv && uv sync --no-dev`
   - Start command: `uv run uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - Add every setting from `apps/api/.env`, and set `WEB_ORIGIN` to the Vercel address.
3. In Supabase **URL Configuration**, change the Site URL to the Vercel address
   and add it to the Redirect URLs.
4. In LiveKit **Settings > Webhooks**, add `https://<your API address>/webhooks/livekit`.
   This marks sessions as ended and recordings as ready.

Then share `https://<your Vercel address>/sign-up` with the church.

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
