# Engineering progress

The living record of the platform transformation. A new session should read this
first, then [roadmap.md](roadmap.md). Last updated: 18 December 2026.

## Current phase

**Phase 3 (foundation) complete.** Next: phase 4 onwards (see "Next exact tasks").

- Baseline commit: `845de81`. Work since then is **not yet committed**.
- Checks at the end of phase 3: API lint clean, **71 API tests pass**, TypeScript clean,
  web production build passes (22 routes), no source line over 100 characters.

## Decisions (made with the owner)

| Decision | Choice |
| --- | --- |
| Version control | git initialised; baseline commit before the restructure |
| Payments | Both Paystack and Stripe, behind one provider-neutral billing layer |
| Church address | Path based: `/c/{slug}` (subdomains and custom domains later) |
| Existing data | Upgraded in place by migration `20261218000000_multi_church.sql` into a first church, slug `my-church` |
| Roles | Per church: member < leader < pastor < admin < owner. Platform staff in `platform_admins`, granted only by SQL |
| Invitations | Admin gets a link to share (email, WhatsApp); only a SHA-256 hash is stored; accepting requires the invited email |

## Done

### Database
- `supabase/migrations/20261218000000_multi_church.sql` (86 statements, parses with the
  real Postgres parser via pglast; **not yet run on a database**):
  organizations, campuses, organization_members, invitations, platform_admins,
  audit_logs, plans (free, growth, church, enterprise: limits only, prices empty),
  subscriptions, billing_events; `org_id` on groups, sessions, recordings, quizzes,
  reminders, attendance; `profiles.email` (kept in sync by trigger, hidden by RLS);
  global `profiles.role` removed; all RLS policies rewritten to be church-scoped with
  `is_org_member`, `has_org_role`, `is_platform_admin`.

### API (`apps/api`), 33 endpoints
- `core/permissions.py` (pure role rules), `core/slugs.py`.
- `api/deps.py`: `OrgContext` + `OrgMember/OrgLeader/OrgPastor/OrgAdmin/OrgOwner`,
  `PlatformAdmin`. Every church route is under `/orgs/{org_slug}/`.
- Services: organizations (register, update, onboarding checklist from real data),
  members (directory, roles, remove/leave, join requests), invitations, audit,
  entitlements (plan limits: members, recording). Sessions, quizzes, recordings,
  reminders all filter by `org_id`. New: `POST /orgs/{slug}/sessions/{id}/end`.
- Tests: **71 passing** (`pnpm test`), lint clean. `tests/test_tenancy.py` proves church
  isolation through the real routes on an in-memory fake (`tests/fake_db.py`).

### Web (`apps/web`), batch 1 of 3 written
- Shared types: `packages/shared/src/schemas/{organization,invitation,profile}.ts`,
  `ORG_ROLES`, `hasRole`, `SLUG_PATTERN` in constants.
- `features/church/`: api hooks, `ChurchProvider`/`useChurch`, `ChurchGate` (not a
  member: join card; pending; 404), `ChurchHeader`, `AdminNav`, `SetupChecklist`,
  `ChurchMark`, `RequireChurchRole`.
- UI: `Textarea`, `Checkbox`, `LoadingText`/`ErrorText`; `AppHeader` now generic.
- `lib/church-path.ts` (`churchHref`, `churchApi`, `safeNext`), `lib/contrast.ts`.

### Web (phase 3, done)
- Routes: public site `app/(site)/` (landing, sign-in and sign-up with `?next=`,
  register, churches, account, invite/[token]); church app `app/c/[slug]/` behind
  `RequireSignIn` + `ChurchGate` (home, schedule, library, directory, live room);
  church admin `app/c/[slug]/(app)/admin/` (overview, sessions, plan, session page,
  quiz builder, members with invitations and join requests, branding, settings, audit).
- Every feature hook calls `/orgs/{slug}/...` through `useChurch()`; old single-church
  pages removed; old URLs redirect (next.config.ts). Seed data now creates church `grace`.

## Next exact tasks

1. Run the new migration on a real Supabase project and click through: register,
   invite, accept, plan a session, join the room. Fix what that finds.
2. Docs: README structure and diagrams, architecture (tenancy), database (new tables,
   RLS), api (new endpoints). setup.md already covers running the migration.
3. Self-host the two fonts (builds fail when Google Fonts times out on this network).
4. Phase 6 live: waiting room, chat, hand raise, participant controls.
5. Phase 7: Bible text provider, notes; phase 8 media; phase 9 church admin extras
   (groups, campuses, reports); phase 10 platform admin; phase 11 billing (Paystack, Stripe).
6. Email provider for invitations and reminders; rate limiting.

## Known limitations and risks

- The migration has only been syntax-checked. Run it on a copy or a fresh Supabase
  project first; it drops `profiles.role`.
- No email sending yet: invitations are links the admin shares; reminders are saved
  but not sent.
- No rate limiting yet on sign-up, join requests and quiz answers.
- Livestreams use LiveKit rooms: suitable for about 100 viewers, not thousands.
- The development machine ran out of memory (about 0.3 GB free of 16 GB) during this
  phase; close unused apps before builds.

## External dependencies still needed from the owner

- Run the new migration in Supabase (SQL Editor), after a backup.
- Paystack and Stripe accounts and keys (billing phase).
- An email provider (for invitations and reminders): e.g. Resend or Brevo SMTP.
- API.Bible key for Scripture text.
- Legal text for terms and privacy pages.
