# Audit: Emmaus before the platform transformation

> **Historical.** This audit describes Emmaus before it became a multi-church platform
> (December 2026). For what exists now, see [progress.md](progress.md) and the
> [README](../README.md).

Date: 18 December 2026. Baseline commit: `845de81`.

This records what existed before Emmaus became a multi-church platform, so we know
what to keep, what to fix and what to build. It is not updated as work continues;
progress lives in [progress.md](progress.md).

## Baseline checks

| Check | Command | Result |
| --- | --- | --- |
| Python lint and format | `pnpm lint` | Pass |
| API tests | `pnpm test` | 18 passed |
| TypeScript types | `pnpm typecheck` | Pass |
| Web production build | `pnpm build` | Pass, 12 routes |
| Version control | `git` | None until the baseline commit was made for this audit |
| Deployment config | | None (no Vercel, Render, Docker or CI files) |
| Frontend tests | | None |

Size: about 5,300 lines across 173 files. Largest file: the initial SQL migration (200 lines).

## 1. What exists

- **Monorepo** (pnpm): `apps/web` (Next.js 15, React 19, Tailwind 4, TanStack Query),
  `apps/api` (FastAPI, Pydantic, uv), `packages/shared` (Zod schemas and room messages),
  `supabase/` (two migrations and seed data).
- **Brand**: Emmaus logo, Ember-on-Linen palette with contrast-checked role tokens,
  light and dark mode, Fraunces and Figtree fonts.
- **Screens (12)**: home, schedule, library, sign-in, sign-up, profile, members (admin),
  plan a session, manage a session, quiz builder, live room, not-found.
- **API (19 endpoints)**: health, me, members, sessions (list, create, get, cancel,
  join), quizzes (list, create, open question, answer, close, results), recordings
  (list, start, stop, playback), reminders (list, create, delete), LiveKit webhook.
- **Live room**: LiveKit video, voice and livestream layouts; shared Bible reference
  over the data channel; live quiz for members and a host panel for leaders;
  recording control.

## 2. What works (verified)

- Lint, tests, type check and production build pass.
- The API starts against a real Supabase and LiveKit configuration (verified on the
  owner's machine), returns the shared error shape and rejects unsigned requests.
- Quiz scoring happens on the server (tested: 1000 to 500 points by speed, 2 s grace).
- Room tokens are signed by the API; livestream viewers cannot publish.

## 3. Partly built

| Area | State |
| --- | --- |
| Shared Bible | Only the passage *reference* syncs; there is no Scripture text. |
| Reminders | Saved, but nothing sends them (no email job). |
| Recording | Start and stop work; "ready" depends on the LiveKit webhook, which needs a public URL. |
| Livestream | Uses a LiveKit room for viewers: fine for about 100, not for thousands. |
| Waiting room | A column exists (`waiting_room`) but nothing uses it. |
| Groups | Table exists; no screens or API. |
| Recording chapters | Table exists; no screens or API. |

## 4. Missing (against the platform brief)

Multi-church tenancy, church registration and onboarding, church branding, public
marketing website, invitations, member directory, campuses and ministries screens,
events and calendar, notifications (email and in-app), chat, hand raise, participant
controls, Bible text, notes and bookmarks, media library beyond recordings, church
admin dashboard and reports, platform superadmin, subscriptions and billing, audit
logs, rate limiting, frontend tests, end-to-end tests, deployment configuration,
monitoring.

## 5. Insecure or unreliable

| Risk | Detail | Fix |
| --- | --- | --- |
| **One global church** | Every signed-in user can read every session, group and profile (`using (true)` policies). Fine for one church, a data leak for many. | Organization-scoped tables and policies. |
| **Global roles** | `profiles.role` makes a leader a leader everywhere. | Roles per organization. |
| **No rate limiting** | Sign-up, answers and joins can be hammered. | Rate limits on the API; Supabase auth limits. |
| **No audit trail** | Role changes and deletions leave no record. | `audit_logs` table written by the API. |
| **Service-role key** | The API bypasses RLS, so every query must filter by church. | One `OrgContext` dependency that every tenant route uses, plus tests. |
| **Webhook needs public URL** | Without it, sessions never end and recordings stay "processing". | Document; leader can end a session from the room. |
| **No version control** | Before this audit, no history or rollback. | Fixed: git initialised. |

## 6. Must be refactored

- Every tenant table gains `org_id`; every API route moves under `/orgs/{slug}/...`.
- Roles move from `profiles.role` to `organization_members.role`.
- `profiles.role = 'admin'` becomes a per-church role; platform staff become a
  separate, explicitly granted `platform_admins` record.
- Web routes move under `/c/[slug]/...`; the root becomes the public website.

## 7. Keep

The stack (Next.js, FastAPI, Supabase, LiveKit, R2), the layering (routes, services,
clients, schemas), the shared error shape, server-side quiz scoring, the brand and
role tokens, the design-system components, the room components, the docs set.

## 8. Must be built

See [product-spec.md](product-spec.md) for the full screen and feature inventory and
[roadmap.md](roadmap.md) for the order.
