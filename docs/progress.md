# Engineering progress

The living record of what has been built. A new session should read this first, then
[scaling-plan.md](scaling-plan.md) for what comes next. Last updated: 24 December 2026.
What is ready, and what is not: [release-readiness.md](release-readiness.md).

## Current state

Emmaus is live on Vercel from the main branch, with its database on Supabase. Every
change since 21 December 2026 has gone through a pull request with automatic checks,
and all database migrations up to `20261224000300_job_timer.sql` have been run on
the production database.

- **API tests:** 391 passing, with Ruff, Prettier, TypeScript and a production build
  checked on every pull request (`.github/workflows/ci.yml`).
- **Next:** stage 1 of the [scaling plan](scaling-plan.md), getting ready for 5,000
  users. It waits on the owner's decisions listed there.

## Merged pull requests

| PR | Merged | What it added | Migration |
| --- | --- | --- | --- |
| #15 | 22 Dec 2026 | Staff console: staff roles and teams, support inbox, error log with email alerts, in-app Help and support, staff invitations, two-step sign-in for staff | `20261222000200_staff_console.sql` |
| #14 | 22 Dec 2026 | Scaling readiness: adaptive video, lighter room polling, the Checks workflow, a limit on new guests per minute | |
| #13 | 22 Dec 2026 | Live quiz game with leaderboards, ready-made quizzes, quiz report with CSV and print, member review, study question box | `20261222000100_study_questions.sql` |
| #12 | 22 Dec 2026 | Room tiles with names, readable side panel, Emmaus home link, cleaner navbar | |
| #11 | 21 Dec 2026 | Attendance by person, with guests, true time in the room and CSV downloads | `20261221001900_attendance_tracking.sql` |
| #10 | 21 Dec 2026 | Leader-controlled screen sharing and lighter recordings | |
| #9 | 21 Dec 2026 | Members can download recordings and see when each is deleted | |
| #8 | 21 Dec 2026 | Guests join without an account; hands by name; removed people can ask back in | `20261221001800_session_guests.sql` |
| #7 | 21 Dec 2026 | One saved room chat, clearer messages | |
| #6 | 21 Dec 2026 | Who started a live session, and a notice to the church when it goes live | `20261221001700_session_started_by.sql` |
| #5 | 21 Dec 2026 | Each role's tools on the pages, bottom tab bar on phones | |
| #4 | 21 Dec 2026 | Pastors and leaders manage more of the church | |
| #3 | 21 Dec 2026 | Meeting-style microphone controls | `20261221001600_session_mic_policy.sql` |
| #2 | 21 Dec 2026 | Record button in view on phones; confirmation when scripture is shown | |
| #1 | 21 Dec 2026 | Join as an individual, church search, schedule controls, session share links, password rules | `20261221001500_session_share_links.sql` |

## Known limitations

- **Live video runs on LiveKit Cloud**, billed per minute; the scaling plan moves it to
  our own servers before 5,000 users.
- **Large services** use meeting rooms, which suit about 100 viewers each; a broadcast
  mode (HLS) is planned for stage 3 of the scaling plan.
- **Background jobs** run every 5 minutes from a timer in Supabase. GitHub Actions and Vercel
  Cron are spares.
- **Plans:** no prices or payment keys are set on the live site, so every church is on Free (50
  members, 3 leaders). Staff cannot change a plan on screen: see
  [setup.md](setup.md), "Giving a church a bigger plan by hand".
- **Backups:** the Supabase free plan has no daily backups; Supabase Pro is the first
  decision in the scaling plan.
- **Room updates** arrive as LiveKit data messages, with a 60-second fallback poll; they
  are not a realtime database subscription.
- **Paystack renews by hand:** a payment buys 31 days. Stripe renews automatically.
- **Payments and API.Bible** still need a full test-mode run with live keys.
- **Not tested in a real room on phones at scale:** a load test is part of stage 1.

## History

Everything below records how the platform was built before the pull requests above,
and is kept for reference. Some of its "next" lists are now done.

### Enterprise phases (21 December 2026)

**Enterprise mandate (21 December 2026): all seven phases built and committed.**
On that day nothing had been pushed and no migration had been run on a real database.
Both have happened since.

| Phase | Commit | What is in it |
| --- | --- | --- |
| 1 Notifications | `3a8b099` | Notification centre, preferences, announcements, email outbox, Brevo, cron |
| 2 Reminders | `2a32312` | Sent by the job; move with the session, cancel with it; church time zone |
| 3 Scripture | `3afd634` | API.Bible passages behind `BibleProvider`, 24-hour cache, in the room |
| 4 Live room | `318c930` | Waiting room enforced at join, saved chat, hand queue, mute/remove/end |
| 5 Structure | `606afd1` | Campuses, groups, attendance (LiveKit webhooks and manual), reports |
| 6 Platform admin | `1f115f4` | `/platform`: churches, accounts, suspension, audit, health, providers |
| 7 Billing | `c86e2b5` | Paystack and Stripe checkout, server-side verification, webhooks, limits |
| Formatting | `ae536c3` | Ruff and Prettier at 99 columns so code lines stay under 100 |

Checks at the end: **169 API tests pass** (up from 71; fakes for email, Bible,
LiveKit and payments; cross-church tests in every new file), ruff clean, TypeScript
clean. `next build` was **not** run (the owner's `pnpm dev` may be running).

### Decisions (made with the owner)

| Decision | Choice |
| --- | --- |
| Version control | git initialised; baseline commit before the restructure |
| Payments | Both Paystack and Stripe, behind one provider-neutral billing layer |
| Church address | Path based: `/c/{slug}` (subdomains and custom domains later) |
| Existing data | Upgraded in place by migration `20261218000000_multi_church.sql` into a first church, slug `my-church` |
| Roles | Per church: member < leader < pastor < admin < owner. Platform staff in `platform_admins`, granted only by SQL |
| Invitations | Admin gets a link to share (email, WhatsApp); only a SHA-256 hash is stored; accepting requires the invited email |

### Done

#### Database
- `supabase/migrations/20261218000000_multi_church.sql` (86 statements, parses with the
  real Postgres parser via pglast; **not yet run on a database**):
  organizations, campuses, organization_members, invitations, platform_admins,
  audit_logs, plans (free, growth, church, enterprise: limits only, prices empty),
  subscriptions, billing_events; `org_id` on groups, sessions, recordings, quizzes,
  reminders, attendance; `profiles.email` (kept in sync by trigger, hidden by RLS);
  global `profiles.role` removed; all RLS policies rewritten to be church-scoped with
  `is_org_member`, `has_org_role`, `is_platform_admin`.

#### API (`apps/api`), 33 endpoints
- `core/permissions.py` (pure role rules), `core/slugs.py`.
- `api/deps.py`: `OrgContext` + `OrgMember/OrgLeader/OrgPastor/OrgAdmin/OrgOwner`,
  `PlatformAdmin`. Every church route is under `/orgs/{org_slug}/`.
- Services: organizations (register, update, onboarding checklist from real data),
  members (directory, roles, remove/leave, join requests), invitations, audit,
  entitlements (plan limits: members, recording). Sessions, quizzes, recordings,
  reminders all filter by `org_id`. New: `POST /orgs/{slug}/sessions/{id}/end`.
- Tests: **71 passing** (`pnpm test`), lint clean. `tests/test_tenancy.py` proves church
  isolation through the real routes on an in-memory fake (`tests/fake_db.py`).

#### Web (`apps/web`), batch 1 of 3 written
- Shared types: `packages/shared/src/schemas/{organization,invitation,profile}.ts`,
  `ORG_ROLES`, `hasRole`, `SLUG_PATTERN` in constants.
- `features/church/`: api hooks, `ChurchProvider`/`useChurch`, `ChurchGate` (not a
  member: join card; pending; 404), `ChurchHeader`, `AdminNav`, `SetupChecklist`,
  `ChurchMark`, `RequireChurchRole`.
- UI: `Textarea`, `Checkbox`, `LoadingText`/`ErrorText`; `AppHeader` now generic.
- `lib/church-path.ts` (`churchHref`, `churchApi`, `safeNext`), `lib/contrast.ts`.

#### Web (phase 3, done)
- Routes: public site `app/(site)/` (landing, sign-in and sign-up with `?next=`,
  register, churches, account, invite/[token]); church app `app/c/[slug]/` behind
  `RequireSignIn` + `ChurchGate` (home, schedule, library, directory, live room);
  church admin `app/c/[slug]/(app)/admin/` (overview, sessions, plan, session page,
  quiz builder, members with invitations and join requests, branding, settings, audit).
- Every feature hook calls `/orgs/{slug}/...` through `useChurch()`; old single-church
  pages removed; old URLs redirect (next.config.ts). Seed data now creates church `grace`.

### Next exact tasks

1. Run all migrations on a fresh Supabase project (or a backed-up copy), in order,
   up to `20261221000600_billing.sql`. Then click through: register, invite, plan a
   session, wait in the waiting room, admit, chat, raise a hand, mute, end.
2. Run `pnpm --filter @emmaus/web build` once, with `pnpm dev` stopped.
3. Set `CRON_SECRET` in Vercel and the GitHub secrets `APP_URL` and `CRON_SECRET`.
4. With test keys: a Paystack payment and a Stripe payment end to end, including the
   webhooks (see setup.md, "Taking payments").
5. Self-host the two fonts (builds fail when Google Fonts times out on this network).

### Known limitations and risks

- **Unverified against live providers.** The Paystack client was written without
  access to Paystack's docs (they refused automated reading): endpoints
  `/transaction/initialize`, `/transaction/verify/:reference` and the
  `x-paystack-signature` HMAC-SHA512 check need a test-mode run. Stripe event names
  (`checkout.session.completed`, `invoice.paid`, `invoice.payment_failed`,
  `customer.subscription.deleted`) and the default API.Bible Bible id are unverified.
- **Paystack renews by hand.** A Paystack payment buys 31 days; there is no Paystack
  subscription or automatic renewal yet. Stripe renews through `invoice.paid`.
- **Stripe price must match.** The amount in `plans.prices` must equal the Stripe
  Price, or the payment is refused as a mismatch (and audited).
- **API.Bible terms.** Usage (FUMS) reporting is not sent, and the 24-hour cache
  must be checked against the licence before launch.
- **Brevo** has no idempotency key; a crash between sending and saving could send
  one email twice. The outbox makes this rare, not impossible.
- **Jobs run every 10 minutes** at best (GitHub Actions); reminders can be up to
  about 10 minutes late. Vercel Hobby alone runs them once a day.
- **Attendance duration** is first join to last leave; time away is not subtracted.
- **Room chat and hands** reload by `room.refresh` messages and a 10-second poll;
  they are not a realtime database subscription.
- **Suspension** blocks the API; a suspended person's Supabase sign-in still works
  until their token expires, but every API call answers 403.
- Livestreams use LiveKit rooms: suitable for about 100 viewers, not thousands.
- A few older files (marketing components, README tables) still have lines over 99
  characters inside long strings and Markdown tables.

### External dependencies still needed from the owner

- Run the migrations in Supabase (SQL Editor or `supabase db push`), after a backup.
- Brevo account, verified sender and API key.
- API.Bible key and the id of a translation the licence allows.
- Paystack and Stripe accounts, keys, webhook endpoints, Stripe Price ids, and the
  plan prices in `plans.prices`.
- `CRON_SECRET` (Vercel) and the GitHub Actions secrets `APP_URL`, `CRON_SECRET`.
- The first platform admin row (SQL in setup.md).
- Legal text for terms and privacy pages.

### Enterprise mandate (received 21 December 2026, built: see "Enterprise phases")

The owner's full brief covers: Brevo notifications and real reminder delivery,
API.Bible passage text, live room (waiting room, chat, hand raise, leader
controls, participant list), campuses and groups, attendance capture and
reports, platform admin area, Paystack and Stripe billing with enforced
entitlements, communication admin, tests and docs.

Constraints decided for this codebase:
- Hosting is Vercel only (Services: web at /, FastAPI at /api, API_PREFIX=/api).
  There is no Celery or Redis and Vercel runs no always-on workers. Background
  jobs run as Vercel Cron Jobs calling protected endpoints
  (e.g. POST /api/jobs/reminders with a CRON_SECRET header); the database tables
  are the queue (status, attempts, next_attempt_at, last_error), with
  idempotency keys and capped retries.
- Sign-in is passwordless (Supabase magic links), so no password-reset emails.
  Supabase auth emails go through Brevo SMTP (Supabase settings), app emails
  through the Brevo HTTP API behind a provider interface.
- Every external service sits behind an interface (EmailProvider,
  BibleProvider, PaymentProvider) with a fake used in tests.
- Keep the existing conventions: routes thin, services hold rules, OrgContext
  for every church route, org_id on every church table, RLS policies, audit log.

Suggested order (each finished end-to-end before the next):
1. Notifications core: notifications + notification_preferences + email_outbox
   tables, in-app notification center, Brevo provider, cron sender.
2. Reminder delivery on top of (1): schedule on create, move on edit, cancel on
   cancel, respect preferences and time zones.
3. API.Bible provider with caching; send verse text with bible.goto.
4. Live room: waiting room (server-side admission via LiveKit), chat (persisted,
   rate-limited), hand-raise queue, leader controls via LiveKit server API.
5. Campuses and groups (tables already exist), attendance capture (LiveKit
   participant webhooks + manual entry) and reports.
6. Platform admin area (platform_admins table exists).
7. Billing: Paystack then Stripe, webhooks into billing_events (exists),
   entitlements from plans.limits (exists).

### After the enterprise phases

| Step | Commit | What |
| --- | --- | --- |
| Go-live guide | `da0dd2c` | [go-live.md](go-live.md): steps and checks to go live |
| Media | `b663edb` | Uploads to R2, series, chapters, publishing, delete, storage limits |
| Bible notes | `40463fd` | Bible reader page, private notes and bookmarks |
| Events | `af89434` | Weekly repeats, cancel later weeks, registration with places |
| Lifecycle | `37002ca` | Hand on or close a church; account deletion carried out by staff |
| Public pages | `ed24dc5` | Features, pricing from the live plans, questions and help |

Run migrations up to `20261221001000_account_lifecycle.sql`.

Limits of this work:

- Uploads need a CORS rule on the R2 bucket (see [go-live.md](go-live.md)). An upload
  abandoned half-way leaves an item in "processing" that a leader can delete.
- Registration is a headcount: it does not limit who can join the room.
- Account deletion is done by staff from `/platform`; nothing deletes accounts
  automatically. Closing a church keeps its data.
- Not built: the quiz library and question formats beyond multiple choice, the HLS
  broadcast mode, an About page (it needs the owner's own story), custom domains.

#### Church applications and room reactions

- New churches are applications that Emmaus staff approve or decline on `/platform`;
  staff get an email for each, and the applicant is emailed the outcome. Members who run
  no church no longer see "Register a church". Run migration `20261221001100`.
- The live room has reactions (sent over LiveKit's data channel, not stored) and shows
  a clear error with "Try again" when it cannot connect, instead of leaving silently.
- Not verified in a real room yet: it needs working LiveKit keys.

#### Recording for everyone, kept 7 days on Free; choosing a plan when applying

- Every plan can record. On Free, library items are kept for 7 days: `/jobs/media` (also
  part of `/jobs/tick`, every 10 minutes) deletes the file from R2, then the item, and
  audits `media.expired`. An item whose file cannot be deleted waits for the next run.
  Leaders see "Deleted on <date>" on each item. Paid plans keep items until deleted.
- Applying for a church starts with the plans side by side to compare and choose
  (`/register?plan=growth` preselects one from the pricing page). Every church starts on
  Free; the chosen plan is shown to staff, named in the approval email, and offered
  first under Manage > Billing, which also prompts an upgrade near the member limit.
- Run migration `20261221001200`. Upgrading still needs Paystack or Stripe keys (step 10).

#### Bible translations

- Readers choose a translation in the Bible page and in the room's shared Bible. The list
  is every text translation the API.Bible key includes (GET /bibles, kept in memory for
  an hour), grouped by language, with `API_BIBLE_BIBLE_ID` (or the KJV) as the default.
  The choice is kept on the device. A translation the key does not include is refused.
- Passages stay cached per translation for 24 hours.

#### Website, plans and payments (24 December 2026)

- Pricing page rebuilt: monthly or yearly, four plans (200, 500, 2,000 and any number of
  members), then a full comparison. Storage is shown as hours of video too.
- Yearly billing, stop and restart renewal, and notices before a plan ends.
- A full library now stops new live recordings as well as uploads.
- The contact form opens a request in the staff console's inbox and emails a notice to
  emmaushq@outlook.com. Staff reply from the console; the person gets it by email.
- The home page has the video walkthrough and the Android download. Its picture is generated
  (a made-up person), with the app's real opening screen laid over the phone.
- Run migration `20261224000400`. Test payments with Paystack and Stripe are still to do.
