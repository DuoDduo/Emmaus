# Release readiness

The final check of the website, the API, the database and the phone app, on 24 December 2026.
The website and API fixes below went live that day as `502983e`; the version before was
`30059db`. **The app's fixes still need a new Android file.**

## The answer

**Ready for a controlled pilot** with a few churches whose leaders you know, on the website and on
Android phones using the shared file, after the steps marked **Pilot** below.

**Not ready for a broad public launch.** What stands in the way:

1. No real service has been held with many people in a room, and no load test has been done.
2. Payments are not switched on, so no church can move to a paid plan by itself.
3. The database had no daily backups when last recorded (Supabase's free plan). Confirm this.
4. There is no iPhone build and no store listing. The app's ID is not confirmed.
5. Several journeys were checked only in code and tests, not by a person: see "Not seen working".

## Verified and working

"Seen" means watched on the live site or a real phone. "Tested" means an automated check passed.

| Area | How it was checked |
| --- | --- |
| Public pages of the live website | Seen: 24 addresses asked for. 22 opened, a made-up page gave 404, and `/reset-password` timed out once, then opened |
| Phone width, contrast, labels, headings | Measured on 11 live pages in dark mode and 3 in light mode: nothing cut off, every control named |
| Live security headers and web access rules | Seen: headers present; another website's address is not allowed in |
| Live database closed to strangers | Seen: all 42 tables refused a read with the public key |
| Church separation | Tested: cross-church tests, plus a review of the database calls on church tables that do not name the church |
| Who may do what | Reviewed: the access rule on every API route; role tests pass |
| Database structure | Tested: all 28 migrations on an empty database; row security on all 42 tables |
| Website and app against the API | Tested: every address they call exists, and every field they expect is sent |
| Live room, phone with website | Seen earlier that day: waiting room, video, chat, hands, questions, mute, end for everyone |
| Phone notices | Seen: a real "cancelled" notice arrived with the app closed, and opened the schedule |
| Background timer | Seen: the Supabase timer reached the live API and was answered |
| Signed-in pages after the release | Seen on a phone, as an owner: church home, schedule, a session, Bible, library, people, nine Manage pages and notifications. Looked at only: nothing was saved or sent |
| Staying signed in | Seen: the app was closed and opened again, still signed in, in 1.6 seconds |

## Fixed during this stage

The first five have tests that fail on the live version's code and pass now.

| Problem | Cause | Fix |
| --- | --- | --- |
| Churches with over 1,000 members or records would lose some from lists, reports and notices | Supabase answers with at most 1,000 rows and does not say so | Long lists are read page by page (`core/rows.py`) |
| Announcements to a large church could run out of time | One person at a time | People are told in batches |
| Reminders and emails waited for the next run | One batch per run | A run repeats until nothing is due or 40 seconds pass |
| A fault at LiveKit could end a live session | Any error counted as "room is empty" | Only "no such room" does |
| Someone removed kept their group places; suspended people got reminders | Not cleaned up or checked | Both are now |
| App could wait for ever on a bad network | No time limit | Gives up after 30 seconds, with Try again |
| App kept asking the server in the background | It did not know it was hidden | Stops, and reads again on return |
| A broken screen in the app had no message of ours and no report | No crash screen | A message with Try again, reported to staff |
| Website showed the browser's own words when offline | Error passed straight through | "Could not reach Emmaus. Check your internet connection." |
| Website tried refused pages again before saying so | Every error was retried | "Not allowed" and "not found" show at once |
| The error log could hold a private invitation or guest link | The page address was sent whole | The key is removed first, with a test |
| A guest was offered "Go back in" after the session ended | The page did not look again | It looks again, and then says the session is over |
| The API ran in Washington, the database is in Ireland | Vercel's default region | Set to Dublin. Seen live: a small database read answers in about 0.3 seconds |
| App said churches register "on our website", and could not change a note | Out of date; missing | Corrected; added |

## Tests and build results

| Command | Result |
| --- | --- |
| `pytest` in `apps/api` | 391 passed |
| `ruff check .` and `ruff format --check .` | Clean, 143 files |
| `tsc --noEmit` for shared, website and app | Clean |
| `pnpm test:web` | 4 passed |
| `prettier --check` on website, shared and app sources | Clean |
| `next build`, with the placeholder settings the Checks workflow uses | Passed |
| `expo export --platform android` | Passed, 11 MB; no secret keys or development addresses of ours inside |
| `expo install --check` | Up to date |
| `pip-audit` | No known problems |
| `pnpm audit --prod` | 16 notices (5 high, 11 moderate): see below |

The package notices are in `postcss` (used while building), `domutils`, `css-what` and `minimatch`
(used by the app's drawing and build tools) and `zod`. We found no place where a stranger's text
reaches the first four. `zod` reads room messages, which LiveKit keeps small. They
should be updated in ordinary upkeep.

**Could not be run:** an iPhone build, a load test, real payments, tests signed in on the live
website, and automated tests of the app, which has none.

## Security and integration status

| Service | Status |
| --- | --- |
| Sign-in (Supabase) | Working. New emails must be confirmed. Six-digit code sign-in in the app waits on the email template |
| Live rooms (LiveKit) | Working. Unsigned messages to the live webhook are refused |
| Scripture (API.Bible) | Working: passages were seen in the app |
| Recordings (Cloudflare R2) | Playback seen in the app. Recording inside a room was not tried in this check |
| Phone notices (Expo, Firebase) | Working on Android. Not set up for iPhone |
| Email (Brevo) | Sending is tested in code. No email was followed to an inbox in this check |
| Payments (Paystack, Stripe) | **Not set up on the live site**: both addresses answer "not set up", and no plan has a price |

Earlier security findings and fixes are in [SECURITY_AUDIT.md](SECURITY_AUDIT.md).

## Unfinished features

**Limits of the code**

- Staff can see a church's plan but not change it on screen. The step by hand is in
  [setup.md](setup.md), "Giving a church a bigger plan by hand".
- The app cannot upload or edit recordings, chapters and series, or share the phone's own screen.
- Paystack payments last one month and do not renew by themselves.
- A livestream is a room, suited to about 100 viewers. That figure is an estimate, not a test.
- The staff console lists the newest 500 churches.

**Waiting on settings outside the code**

- Payment keys and prices; the sign-in code email; iPhone notices; store accounts.

**Not seen working by a person**

- Sign-up, forgotten password and invitation emails, followed from start to finish.
- A real reminder. One is due at 15:45 on 24 December for the Thursday Bible Study.
- A quiz run live, recording in a room, and sound from the phone heard on the website.
- Finding, joining and registering a church from the app.
- This stage's app changes, which need a new build.

## Manual actions required

| When | What |
| --- | --- |
| Pilot | Make a new Android file, so phones get this stage's app fixes |
| Pilot | Move each pilot church with over 200 members or 3 leaders to a bigger plan by hand |
| Pilot | Turn on database backups, or export the database before the pilot |
| Pilot | Hold one practice service with 5 to 10 people on phones and computers, including a quiz and a recording |
| Pilot | Follow one sign-up, one forgotten password and one invitation email to the end |
| Pilot | Set each church's time zone in Manage, then Settings, or notices show the wrong hour |
| Soon | Supabase, Email Templates, Magic Link: paste in `supabase/templates/magic_link.html` |
| Soon | Supabase, URL Configuration: check the live address is listed. This could not be seen from here |
| Before launch | Payment keys, prices and webhooks, first with test cards |
| Before launch | Load test at the size you expect, and decide on LiveKit's plan |
| Before launch | Confirm `com.emmaus.app`, open the store accounts, make and try an iPhone build |

There are no new database changes in this release.
