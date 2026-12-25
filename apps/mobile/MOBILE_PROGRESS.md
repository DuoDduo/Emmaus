# Emmaus mobile: progress and completion report

Branches `mobile-app` and `security-audit` are merged to `main` and live.
Expo SDK 58, React Native 0.88, Expo Router, TypeScript. Last updated: 2026-12-24.

The API is the single source of truth. Every church address is `/orgs/{slug}/...`, and the
server checks membership and role on each call. The app only decides which buttons to show.

## 1. Status of each feature

- **Complete and verified**: seen working on a phone with a real account.
- **Implemented but not fully verified**: written and type-checked; the note says what is unseen.

| Feature                                       | Status                             | Note                                                                    |
| --------------------------------------------- | ---------------------------------- | ----------------------------------------------------------------------- |
| Introduction, church home                     | Complete and verified              | Light and dark                                                          |
| Password sign-in                              | Complete and verified              |                                                                         |
| Email code sign-in                            | Blocked by external configuration  | The email template needs `{{ .Token }}`                                 |
| Sign-up, forgotten and changed password       | Implemented but not fully verified | Emails not followed end to end                                          |
| Schedule tab                                  | Implemented but not fully verified | All pages open; "I'm coming" and reminders not tried                    |
| Library and People tabs, switching church     | Complete and verified              | Two churches, each with its own people and recordings                   |
| Bible, notes and bookmarks                    | Implemented but not fully verified | Passage text loads; notes and bookmarks not tried                       |
| Finding and joining a church, registering one | Implemented but not fully verified | Register form seen, nothing submitted                                   |
| Notifications page and choices                | Implemented but not fully verified | Page seen; choices not changed                                          |
| Notification links, signed in or out          | Implemented but not fully verified | Links work with the app open and closed; signed out not tried           |
| Manage tab and audit log                      | Implemented but not fully verified | Every page opens; only making and ending a session was tried            |
| Attendance as a spreadsheet                   | Complete and verified              | Share sheet opens with the named file; nothing was sent                 |
| Live room                                     | Implemented but not fully verified | Phone and website met; see section 4                                    |
| Quizzes                                       | Implemented but not fully verified | Quiz tab opens; none was run                                            |
| Volume control, sound player, louder playback | Implemented but not fully verified | All open at 200%; loudness not judged by ear                            |
| Church and session invitations by link        | Implemented but not fully verified | Broken links explained; a real invitation not tried                     |
| Guests without an account                     | Implemented but not fully verified | Website guest let in from the phone; the app's own guest page not tried |
| Push notifications                            | Complete and verified              | Real "cancelled" notice came with the app closed; tap opened schedule   |
| Reminders on time                             | Implemented but not fully verified | Supabase timer reaches the API; no real reminder seen on a phone yet    |
| Sharing the phone's own screen                | Not implemented                    | Phones can watch a shared screen                                        |
| Billing                                       | Not implemented                    | On purpose: plans stay on the website                                   |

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

### Final check of the whole platform, later on 24 December

The results for the website, the API and the app are in `docs/release-readiness.md`. In the app:

- A silent server is given up on after 30 seconds, with "Could not reach Emmaus" and Try again.
- Nothing is asked of the server while the app is in the background. Coming back reads again.
- A screen that breaks shows a message with Try again, and is reported to the staff console.
- A saved Bible note can be changed, as on the website.
- Sign-up no longer says a church can only be registered on the website.
- Manage says that uploading and editing recordings is done on the website.

These pass the type check and are in the Android bundle. **They need a new build, and none has
been seen on a phone.** On the phone's present build, closing and opening the app again took 1.6
seconds and the person was still signed in.

## 4. Tried on a phone (Samsung Galaxy A12s, Android 13)

With the build made on 24 December 2026, signed in as an owner of two churches:

- All six tabs, every Manage page, Help, Support, Account, Find a church and Notifications open.
- Switching church changes the schedule, people and library. Back returns to the last page.
- Links open the right page with the app open or closed. An unknown church, a made-up page and
  two invalid invitations each get a clear message.
- Attendance opens the phone's share sheet with a named spreadsheet.
- A voice recording plays in the sound player.
- **Fault found and fixed:** the Loudness control was missing, because release builds renamed two
  functions it looks up. `modules/loudness/android/consumer-rules.pro` keeps them. The control
  then appeared at 200% in the next build.
- **Added:** Attendance opens past sessions, which could not be reached once they ended.
- Emmaus's own pop-up was seen on the question about deleting a session.

With an earlier build, a session was created, started, joined and ended from the phone.

### Live room with a second person

A real session, "App test 2", ran from 04:57 to 05:16. A guest joined from the live website with a
made-up picture and a quiet tone.

- The guest waited, showed up on the phone and was let in. Each side saw the other's picture.
- The phone marked the guest as speaking, so the sound arrived. "Mute everyone" muted the guest.
- Chat went both ways. The guest's raised hand and question reached the phone.
- "Show everyone" put Psalm 23 over the video on the phone. The guest did not get it, because the
  live website has no guest Bible until the next release. The phone said "0 of 1 screens".
- The room stayed connected while another app was open.
- "End session for everyone" closed both sides, and the server refused to let the guest back in.
  Attendance listed the owner and the guest with their times.

Faults found and fixed, but not yet seen working (each needs the next build or release):

- **Website:** anyone whose browser refused the camera or microphone was sent out of the room and
  told to check their internet. They now stay, with a note. This affected members and guests.
- **App:** the keyboard stayed open over the room after changing tabs or showing a passage.

Not checked: whether speech from the phone is heard on the website, how loud it sounds, recording
in the room, running a quiz, the app's own guest page and real invitations.

Both test sessions, "App test" and "App test 2", were then deleted from the app, and Attendance no
longer lists them.

### Security audit

See `docs/SECURITY_AUDIT.md`. In the app: a guest who comes back shows the key they have, so they
need not wait again, and Android backups are off. Types pass; both need the next build, and neither
has been seen on a phone.

## 5. Known issues

- No iPhone build has been made or tried.
- Louder recordings work on Android only, through `modules/loudness`.
- Android draws its own permission questions and share sheet. Apps cannot restyle them.
- pnpm warns that `@react-native/metro-config` is 0.89.1 where 0.88.2 is expected.

## 6. Left to do before release

1. See a real reminder arrive on a phone, an hour before a session.
2. Add `{{ .Token }}` to the Magic Link email in Supabase.
3. Try everything marked "not fully verified" on a phone, and a live room with several people.
4. Confirm the app's ID, `com.emmaus.app`. It can never change after publishing.
5. Open the store accounts, add Google Play's signing fingerprint, and prepare the listings.

The steps are in `docs/mobile.md`. The app is not ready for the stores until these are done.

## 25 December 2026: live room microphone and sound

Built and checked by automated tests and types only. Not yet tried on a phone; it needs a new
Android build and the database updates `20261224000500` and `20261224000600` first.

- Everyone joins with the microphone and camera off. Only a press turns them on.
- Once on, the microphone stays on through a locked phone, another app or a short network drop.
  Android shows "Your microphone is on" in a notification.
- Listening carries on when the phone locks. The screen stays on while the room is open.
- The first press works after Android asks for permission.
- The passage a leader shows is saved, so people who join late see it.

## 25 December 2026: new versions announce themselves

- The app is version 0.2.0. Its number and what changed live in `apps/mobile/release.json`.
- On opening, the app reads the note beside the newest GitHub release and offers a newer version
  in a pop-up, never over a live room. The Account page shows the version and can check again.
- Built, with tests for comparing versions. The pop-up has not been seen on a phone yet.

## 25 December 2026: Bible, home, People and managing a church

The reasons are in `docs/ux-audit.md`. Checked by types, tests and a test page with pretend data;
not yet seen on a phone.

- **Bible:** "Jump to reference" is first and always in view, then the passage and translation.
  The chooser goes testament, book, chapter, verse. The last passage read opens again.
- **Live Scripture:** the page follows the presenter's scrolling. "Stop following" and "Follow".
- **Your churches and Home:** each church shows its colours and its live or next session. Home
  leads with the one session that matters now.
- **People:** leaders first, with roles, search and filters.
- **Manage:** plan a session and people waiting come first. Members has search and filters, and
  every action says what it did. Settings are in groups; owner-only actions are folded away.
- **Joining:** members go straight in once a leader starts, and see "Starting soon" before that.
  Leaders can choose to let each person in. Needs the database update
  `20261225000100_members_wait.sql` before the server is released.

## 25 December 2026: the Bible in a live session, and church logos

- A shared passage fills the screen down to the tabs, with one slim bar. The Bible tab no longer
  repeats it. See `docs/ux-audit.md`, part 4.
- Branding uploads a logo from the phone's own photo picker (`expo-image-picker`), made 512 pixels
  square first. No new permission: the picker shares only what is chosen.
- Tried on a test page with the real room and pretend people. Not yet tried on a phone.
