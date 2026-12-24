# Emmaus mobile: inventory and progress

Branch: `mobile-app` (not on `main`, not pushed). Expo SDK 58, React Native
0.88, Expo Router, TypeScript. Last updated: 2026-12-24.

## 1. What the platform already has (verified in code)

The API (`apps/api/app/api/routes`, about 150 routes) is the single source of truth. Every
church route is `/orgs/{slug}/...` and checks membership and role on the server
(`ctx.at_least("leader")`), with Supabase RLS underneath. The app never decides access.

| Area            | API (real, used or usable by the app)                                     | Web screen                     |
| --------------- | ------------------------------------------------------------------------- | ------------------------------ |
| Profile         | `GET/PATCH /me`, `/me/deletion-request`                                   | `/account`                     |
| Churches        | `GET /orgs/{slug}`, `GET /public/orgs?q=`, `POST /orgs/{slug}/join`       | `/churches`, `/join`           |
| Members         | `GET /orgs/{slug}/members` (pending list leaders only), approve/decline   | directory                      |
| Groups          | `/orgs/{slug}/groups`, `/campuses`, attendance and reports                | admin                          |
| Sessions        | list, detail, join (LiveKit token or "waiting"), registration, share link | schedule                       |
| Live room       | waiting room, chat, hands, mute, mic policy, speak, screen, remove, end   | room                           |
| Bible           | `/orgs/{slug}/bible/translations`, `/passage`, `/notes` CRUD              | `/bible`                       |
| Quizzes         | list, open question, answer (server-scored), standings, results           | in room                        |
| Recordings      | list, detail, signed playback link, download (leaders)                    | `/library`                     |
| Notifications   | list, unread count, read, read-all, preferences, announcements            | bell                           |
| Reminders       | `GET/POST/DELETE /orgs/{slug}/reminders` (email channel)                  | session                        |
| Study questions | per session: list, ask, vote                                              | room                           |
| Billing         | Paystack / Stripe                                                         | website only, never in the app |

Auth (Supabase, `apps/web/src/features/auth`): email + password sign-in, magic link
sign-in, sign-up with name (confirmation email), password reset by email link, sign out
on this device only. Password rules: 8+ chars, lower, upper, digit, symbol.

Design tokens: `apps/web/src/styles/globals.css` (forest/lime palette, roles, dark theme),
fonts Fraunces (headings, Scripture) and Figtree (UI). Mirrored in `src/lib/theme.ts`.

## 2. Missing backend pieces (dependencies, not faked in the app)

- **Push notifications**: no device-token table or push sender exists (`ReminderChannel`
  allows "push" but nothing sends it). Needs: a `device_tokens` table + `POST/DELETE
/me/devices`, and sending from the jobs tick via Expo Push. Until then the app shows
  in-app notifications only.
- **Email code in sign-in emails**: the Supabase "Magic Link" template must include
  `{{ .Token }}` for code sign-in (owner change in the Supabase dashboard). Same for the
  "Confirm signup" template if sign-up confirmation by code is wanted.

## 3. Risks

- Live room needs native WebRTC (`@livekit/react-native`): it cannot run in Expo Go, only
  in a development or store build. Building Android locally needs several GB of free RAM.
- `pnpm-lock.yaml` now also holds the app's packages. Web resolutions are unchanged
  (React 19.3.1, Next 15.5.31); Next gains the optional `babel-plugin-react-compiler`
  peer, which does nothing unless enabled in `next.config.ts` (it is not).
- `ANDROID_HOME` on the owner's machine points at `C:\Android\Sdk`, which does not exist;
  the SDK is in `%LOCALAPPDATA%\Android\Sdk`.

## 4. Status

Screens follow the owner's design handoff (boards M01 to M14, 390 x 844, light and dark).

| Feature                                                  | Design     | Status                         |
| -------------------------------------------------------- | ---------- | ------------------------------ |
| Opening, three introduction slides (shown once), welcome | M01        | Built                          |
| Sign in (password or 6-digit code), forgotten password   | M02        | Built                          |
| Join (individual or church), password rules and strength | M02        | Built                          |
| Find a church, ask to join, your churches                | M03        | Built                          |
| Church header, menu, five tabs, home, schedule           | M05        | Built                          |
| Session page, "I'm coming", reminders, Google Calendar   | M05        | Built                          |
| Bible with translations, notes and bookmarks             | M06        | Built                          |
| Library with private playback                            | M06        | Built                          |
| People, notifications and choices                        | M06        | Built                          |
| Account: name, password, sign out, ask for deletion      | M13        | Built                          |
| Manage tab for leaders                                   | M10 to M12 | Built                          |
| Live room and quizzes                                    | M07 to M09 | Built; see the last section    |
| Guests joining by link                                   | M14        | Not started (website)          |
| Registering a church                                     |            | Built                          |
| Push notifications                                       |            | Blocked on backend (section 2) |

Known differences from the designs: sign-in emails a code where the design shows a link.

## 5. Verified

- `tsc --noEmit` in `apps/mobile`, root `pnpm typecheck`, and the frozen lockfile: pass.
- Samsung Galaxy A12s (Android 13) over USB in Expo Go 58: introduction, sign-in and church home
  seen with a real account, in light and dark.
- Fixed after the owner's first test, not yet seen on the phone: Schedule, Bible, Library and
  People failed because the router gives the church's address to the first tab only
  (see `src/features/church/church-slug.tsx`).

## Church admin, questions, help and support (23 December 2026)

This replaces anything above that says these open the website.

- In the app: Help, Support requests, the study question box, and a Manage tab for leaders and
  above with sessions, announcements, members, groups, attendance, branding, email wording,
  settings and the audit log. Quizzes can be written there too.
- Type-checked only. Not yet tried on a phone.
- Still opens the website: some notification links.
- Not in the app: billing, and downloading attendance as a spreadsheet.

## Live room and church registration (23 December 2026)

- `features/room` and `app/c/[slug]/room/[id].tsx` use the website's API calls and room messages,
  so both meet in one LiveKit room. A passage or a quiz is only followed from someone whose room
  token says they lead.
- The room code loads only when a room opens, and never in Expo Go, where LiveKit is missing.
- Not in the app: sharing the phone's screen.
- `app/register.tsx` applies for a church on the free plan. There are no plans or prices.

## After the first test on a phone (24 December 2026)

- The first APK was installed on the Samsung A12s. Sign-in, the main pages, Manage and a live
  room opened. A session was created, started, joined and ended from the phone. Video, sound,
  chat and a second person in the room were not checked.
- Added since, and not yet seen on a phone: how loud others sound in a room, End session when a
  leader leaves, a sound player for voice sessions, louder recordings, and Emmaus's own pop-ups
  in place of Android's (`components/dialog.tsx`).
- Louder recordings use a small Android add-on in `modules/loudness`. The control stays hidden
  where the add-on is missing or the phone refuses it, such as Expo Go and iPhone.
- Android itself still draws its permission questions and share sheet. Apps cannot restyle them.
- Guests use the website, in a phone's browser too. The Bible for guests and voice recordings
  sent as sound files are API and website changes, so they start once those are live.
- Checked: types in the app and website, all 355 API tests, API lint.
