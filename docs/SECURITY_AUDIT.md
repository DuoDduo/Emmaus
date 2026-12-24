# Security audit, 24 December 2026

Baseline: `66a8504` on `main`. Fixes: branch `security-audit`. How Emmaus is protected in
general is in [SECURITY.md](SECURITY.md).

**In short:** no critical problem was found. One high, three medium and nine low findings were
fixed in code, each with a test or a check where one was possible. All are live since
24 December 2026, including the database change for the high one. This audit lowers risk; it does not
prove that Emmaus has no other weaknesses.

## Scope

| Part | What was read |
| --- | --- |
| API (`apps/api`) | Sign-in and role checks, every route file, the services that handle church data, clients for LiveKit, storage, payments, email, push and the Bible |
| Database (`supabase`) | All 26 earlier migrations: row-level security, grants, functions and triggers |
| Website (`apps/web`) | Sign-in, redirects, API client, guests, live room messages, printing and downloads, stored data |
| Phone app (`apps/mobile`) | Session storage, caches, links, guest pass, live room, notifications, Android settings |
| Delivery | GitHub workflows, `vercel.json`, environment files, git history, dependencies |

Not covered: the settings inside Supabase, LiveKit, Cloudflare, Paystack, Stripe, Brevo, Vercel
and Expo accounts; attacks on the live site; an iPhone build; load or denial-of-service tests.

## What we looked for

1. Someone from one church reaching another church's data.
2. A member doing what only a leader, pastor, admin or owner may do.
3. A stranger, or someone removed, getting into a live room.
4. Getting a paid plan without paying, or being charged a wrong price.
5. Private recordings, share links or personal details leaking.
6. Secret keys in the code, the website, the app or the logs.

## Findings

| # | Severity | Finding | Status |
| --- | --- | --- | --- |
| 1 | High | Private columns readable straight from Supabase | Fixed; migration run on 24 December 2026 |
| 2 | Medium | A guest's email was enough to pass the waiting room | Fixed |
| 3 | Medium | Removed people could come back on an old room pass | Fixed; about a second of exposure remains |
| 4 | Medium | The website could be sent elsewhere after sign-in | Fixed |
| 5 | Low | Anyone in a room could show a fake quiz on the website | Fixed |
| 6 | Low | Upload size was not checked again after the upload | Fixed |
| 7 | Low | No browser security headers | Fixed |
| 8 | Low | Payment notices stored whole, with a reusable card code | Fixed; old rows remain |
| 9 | Low | Signing out on the website kept loaded pages in memory | Fixed |
| 10 | Low | Error answers repeated what the person had typed | Fixed |
| 11 | Low | An old invitation could undo a suspension | Fixed |
| 12 | Low | Android could back up the app's data | Fixed; needs the next Android build |
| 13 | Low | Stripe renewals missed with newer Stripe versions | Fixed |
| 14 | Low | Known weaknesses in some JavaScript packages | Accepted, see below |
| 15 | Informational | No general limit on repeated requests | Open, see below |

### 1. Private columns readable straight from Supabase (High)

- **Where:** row-level security policies in `supabase/migrations`, and Supabase's default grants.
- **Impact:** Supabase's public key is in the website, as it must be. With it, and without going
  through our API, anyone could read an active church's application notes, staff review notes and
  contact details. A member could read any of their church's private share links and let anyone
  in, and read room chat without being let in. A person could also write reminders for another
  church's session. Suspended people were still allowed. Churches' other data stayed separate.
- **Reproduced:** on a throwaway database with every migration. On the live database, a request
  for the columns with a limit of zero rows was allowed; nobody's data was fetched.
- **Fix:** `20261224000200_api_only_reads.sql` takes direct access away from the browser roles,
  for today's tables and later ones. Neither app uses it: both only sign in through Supabase.
- **Checked:** the same reads and writes are refused after the migration, it can be run twice,
  the API's role still reads, and sign-up still creates a profile. A test in `test_security.py`
  fails if a table lacks row-level security or access is granted again.

### 2. A guest's email was enough to pass the waiting room (Medium)

- **Where:** `services/guests.py`.
- **Reproduce:** a guest is let in. Someone else with the link gives the same email and gets a
  working pass, with no wait, while the real guest's pass stops working.
- **Fix:** behind a waiting room, asking again means waiting again, unless the browser sends the
  private key it already holds. The website and the app now send it.
- **Side effect:** Android files made before this change do not send the key, so their guests
  wait again after leaving. A leader can let them in.

### 3. Removed people could come back on an old room pass (Medium)

- **Where:** `services/live_room.py`, `routes/webhooks.py`, `routes/members.py`.
- **Reproduce:** a LiveKit pass works for two hours. Someone who kept theirs could connect again
  after being removed, after leaving the church, or after the session ended.
- **Fix:** each time LiveKit reports an arrival, the server checks the person again and takes
  them out if they should not be there. They are not counted in attendance. Leaving the church
  also takes a person out of its live rooms.
- **Remaining:** they may be in the room for about a second. It relies on LiveKit's webhook, which
  attendance already needs.

### 4. The website could be sent elsewhere after sign-in (Medium)

- **Where:** `safeNext` in `apps/web/src/lib/church-path.ts`.
- **Reproduce:** `/sign-in?next=/\evil.example`. Browsers read `\` as `/`, so a real Emmaus link
  could end on a copy of Emmaus that asks for a password.
- **Fix:** the browser's own reading of the address now decides. The tests in `apps/web/tests`
  try the known tricks, and run on every pull request.

### 5 to 13

- **5. Fake quiz.** `quiz-panel.tsx` and `room-sidebar.tsx` now accept quiz messages from leaders
  only, as the app already did. Real answers and scores were always decided by the server.
- **6. Upload size.** The real size is checked against the plan when an upload completes. A file
  over the limit is deleted.
- **7. Headers.** `next.config.ts` stops other sites from framing Emmaus, limits camera and
  microphone to Emmaus itself, and stops browsers from guessing file types. A full script policy
  is not set: it needs changes to how Next.js pages are served.
- **8. Payment notices.** Only the fields needed to trace a payment are kept in `billing_events`.
  Rows saved earlier keep everything; the owner may choose to clear them.
- **9. Signing out.** The website forgets everything it loaded when the person changes.
- **10. Error answers.** A refused form now says which field and why, without the text typed.
- **11. Suspension.** No screen suspends a membership today, so this could not yet be used.
- **12. Android backup.** Sign-in was already in encrypted storage. Backups are now off entirely.
- **13. Stripe.** Since 31 March 2025, Stripe can put the subscription in another place in an
  invoice. Both places are read, so a renewal is not missed and a failed payment is noticed.

### 14. Packages with known weaknesses (Low, accepted)

The API's Python packages have none (`pip-audit`). The JavaScript audit lists 5 high and 11
moderate, none critical:

| Package | Where it is used | Why it is accepted for now |
| --- | --- | --- |
| `postcss` | Inside Next.js, building our own styles | Reads no text from users. Forcing another version could break the Vercel install |
| `minimatch` | Expo's build tools | Never runs on a phone |
| `css-what`, `domutils` | Inside `react-native-svg` | Only our own drawings are read |
| `zod` | Checks messages in a live room | Someone in the room could send odd messages, but LiveKit limits their size. The fix is a major upgrade |

Look again at each Expo or Next.js upgrade, and plan the `zod` upgrade as its own change.

### 15. No general limit on repeated requests (Informational)

Room chat, new guests and error reports have their own limits. Church search, share-link
previews and sending invitations do not. A rate limit in Vercel's firewall for `/api/public/*`
and `/api/orgs/*/invitations` is the simplest answer. It is an account setting, so it was left
to the owner.

## Checked and found sound

- Every one of the API's private routes refuses a missing, made-up or expired sign-in (tested
  one by one). Only health, plans, public pages, webhooks, jobs and two invitation previews are
  open, and webhooks and jobs check a signature or a secret.
- Church routes share one check of membership and role. Every service read filters by church.
  Another church's ids answer "not found".
- Staff pages need a staff role and two-step sign-in.
- Prices come from the server. A plan changes only after the provider confirms the payment.
  Webhooks are signed, and repeats are skipped.
- Recordings are private, with links that end after an hour.
- Invitation links and guest keys are stored only as hashes.
- Emails, printed reports and spreadsheets escape what people typed.
- The app keeps its session in encrypted storage, opens only known pages from links, and clears
  its data, spreadsheets and phone registration at sign-out.
- No secret was found in the code or the git history.

The code was already tidy: thin routes, one service per area, no loose types and no debug
printing. So there was no broad rewrite, only the changes the findings needed.

## Known and accepted

- A leader can mute or remove people with a higher role inside a room.
- A share link lets a signed-in person join the church. This is how it is meant to work.
- An upload link still works for up to two hours after the upload completes.
- Changing plan does not stop an earlier Stripe subscription. Cancel it in Stripe by hand.
- GitHub Actions are pinned to version tags, not to exact commits.
- The phone app has no automated tests or lint script of its own.

## Checks run

| Check | Result |
| --- | --- |
| API tests | 381 passed, 16 of them new |
| New tests on the old code | The tests for findings 1, 2, 3, 6, 8, 10, 11 and 13 fail there |
| Ruff lint and format, Prettier | Pass |
| Types: website, app, shared | Pass |
| Website redirect tests | 2 passed |
| All migrations on a throwaway Postgres | Pass |
| `pip-audit` | None found |
| Website production build | Pass; the headers were seen on the running build |
| Expo doctor | 20 of 20 passed |

Seen on the live site after release: direct database reads refused, private routes and a forged
webhook turned away, and the security headers present.

Not checked: signed-in website pages since the release; a real LiveKit
arrival being turned away (tested with a stand-in); findings 5 and 9 in a browser; real payments.
