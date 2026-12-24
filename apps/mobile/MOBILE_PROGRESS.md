# Emmaus mobile: progress and completion report

Branch: `mobile-app` (not on `main`, not pushed). Expo SDK 58, React Native 0.88, Expo Router,
TypeScript. Last updated: 2026-12-24.

The API is the single source of truth. Every church address is `/orgs/{slug}/...`, and the
server checks membership and role on each call. The app only decides which buttons to show.

## 1. Status of each feature

- **Complete and verified**: seen working on a phone with a real account.
- **Implemented but not fully verified**: written and type-checked; the note says what is unseen.

| Feature                                       | Status                             | Note                                               |
| --------------------------------------------- | ---------------------------------- | -------------------------------------------------- |
| Introduction, church home                     | Complete and verified              | Light and dark                                     |
| Password sign-in                              | Complete and verified              |                                                    |
| Email code sign-in                            | Blocked by external configuration  | The email template needs `{{ .Token }}`            |
| Sign-up, forgotten and changed password       | Implemented but not fully verified | Emails not followed end to end                     |
| Schedule tab                                  | Implemented but not fully verified | Page seen; "I'm coming" and reminders not tried    |
| Library and People tabs, switching church     | Implemented but not fully verified | Address fix in place; not seen on a phone since    |
| Bible, notes and bookmarks                    | Implemented but not fully verified | Page seen while the passage was still loading      |
| Finding and joining a church, registering one | Implemented but not fully verified | Register form seen, nothing submitted              |
| Notifications page and choices                | Implemented but not fully verified |                                                    |
| Notification links, signed in or out          | Implemented but not fully verified | Address rules tested; taps not tried on a phone    |
| Manage tab and audit log                      | Implemented but not fully verified | Opened on a phone; only making a session was tried |
| Attendance as a spreadsheet                   | Implemented but not fully verified | Share sheet not tried on a phone                   |
| Live room                                     | Implemented but not fully verified | Opened and ended; see section 4                    |
| Quizzes                                       | Implemented but not fully verified | Needs a room with several people                   |
| Volume control, sound player, louder playback | Implemented but not fully verified | Newer than the build that was tried                |
| Church and session invitations by link        | Implemented but not fully verified | Automatic opening also waits for a website release |
| Guests without an account                     | Implemented but not fully verified | Their Bible needs the API release                  |
| Push notifications                            | Blocked by external configuration  | Needs the migration, API release and Firebase      |
| Sharing the phone's own screen                | Not implemented                    | Phones can watch a shared screen                   |
| Billing                                       | Not implemented                    | On purpose: plans stay on the website              |

## 2. What changed in this round

- **Church address bug:** the router gives `[slug]` to the first tab only. The church layout now
  provides it once (`features/church/church-slug.tsx`) and no tab reads the address itself.
- **Links:** `lib/links.ts` is the one place that turns an Emmaus link into a screen. It is used
  by the notifications list, push taps and links from other apps. Pages the app lacks open on
  the website; other sites are ignored. Signed-out people sign in first, then continue.
- **Invitations and guests:** `app/invite/...`. Guests use the server's existing guest addresses
  and private key, kept in memory only. They see the Bible, chat and questions, as on the
  website, and join the same LiveKit room.
- **Spreadsheets:** `packages/shared/src/csv.ts` now serves the website and the app. The file
  goes to the app's own folder and is removed at the next one or at sign-out.
- **Push:** table `push_devices`, `/me/devices`, sending through Expo, forgetting phones that
  removed the app, and removal at sign-out. Only people who were just told in the app, in that
  church, get one. A failed push never stops a notice or an email. The app asks for permission
  only when someone turns the switch on.
- **Android settings:** invitation links, notification icon, and no access to the phone's files.

Bugs found and fixed while checking: made-up church pages such as `/c/x/constructor` were
treated as real ones in the new link code; signing out everywhere on the website would have left
phones receiving notices.

## 3. Checks run on 24 December 2026

| Check                                           | Result                     |
| ----------------------------------------------- | -------------------------- |
| App and website types                           | Pass                       |
| All API tests                                   | 365 passed, 10 new         |
| API lint and format                             | Pass                       |
| Link rules on 24 example addresses              | Pass (one-off script)      |
| App's API addresses against the server's routes | All exist (one-off script) |
| Expo package versions                           | Up to date                 |
| Android bundle, searched for secrets            | Built, 11 MB, none found   |

The app has no automated tests of its own, and no lint script.

## 4. Tried on a phone (Samsung Galaxy A12s, Android 13)

Done with an earlier build that has none of section 2's additions: introduction, sign-in, home,
Schedule, Bible page, Manage, audit log, the forms for planning a session and registering a
church. A session was created, started, joined and ended from the phone.

Not checked: camera picture, sound, chat, the Bible in the room, and a second person. App and
website use the same join address in code, but nobody has yet met across the two.

The session called "App test" is ended and still needs deleting.

## 5. Known issues

- No iPhone build has been made or tried.
- Louder recordings work on Android only, through `modules/loudness`.
- Android draws its own permission questions and share sheet. Apps cannot restyle them.
- pnpm warns that `@react-native/metro-config` is 0.89.1 where 0.88.2 is expected.

## 6. Left to do before release

1. Run the migration, then put the API and website changes live.
2. Add `{{ .Token }}` to the Magic Link email in Supabase.
3. Set up Firebase and make a new build for push notifications.
4. Try everything marked "not fully verified" on a phone, and a live room with several people.
5. Confirm the app's ID, `com.emmaus.app`. It can never change after publishing.
6. Open the store accounts, add Google Play's signing fingerprint, and prepare the listings.

The steps are in `docs/mobile.md`. The app is not ready for the stores until these are done.
