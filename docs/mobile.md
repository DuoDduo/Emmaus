# The Emmaus mobile app

The app lives in `apps/mobile` (Expo SDK 58, React Native, TypeScript). It uses the same
accounts, API and data as the website, so nothing has to be moved or copied. The website does
not depend on it and deploys exactly as before.

## What the app does today

- **Opening:** the logo draws itself in, then three introduction pages (the first time only)
  and a welcome page: join your church, sign in, or bring your church.
- **Accounts:** create an account (as an individual or for a church), sign in with a password
  or an email code, forgotten password, change password, sign out here or everywhere, ask
  for the account to be deleted.
- **Churches:** find a church by name and ask to join, see requests that are waiting, switch
  church.
- **Inside a church:** Home, Schedule, Bible, Library and People: the same five pages as the
  website on a phone. Also "I'm coming", email reminders, notifications and their settings.
- **Live rooms:** video, voice, raised hands, reactions, chat, questions, a shared Bible
  passage, quizzes, the waiting room and a leader's controls. It is the same room as on the
  website, so phones and computers meet in it. Phones can watch a shared screen but cannot
  share their own.
- **For leaders:** a Manage tab with sessions, announcements, members, groups, attendance,
  branding, settings and the audit log.
- **Also:** registering a church, help and support requests.

Only on the website: paying for a plan, downloading attendance as a spreadsheet, and
invitation links.

## Before anyone can sign in with a code

The app asks for a 6-digit code, so the sign-in email must contain one:

1. Open Supabase, then **Authentication > Email Templates > Magic Link**.
2. Add a line such as `Your code is {{ .Token }}` and keep the link that is already there: the
   website still uses it.
3. Under **Authentication > Providers > Email**, check the code length is 6.

Password sign-in works without this change.

## See it on your phone or computer

1. In `apps/mobile`, copy `.env.example` to `.env` and fill in the two Supabase values. They are
   the same public values as in `apps/web/.env.local`. Never put the service role key here:
   everything in this file ends up inside the app.
2. From `apps/mobile`, run `npx expo start --go`.
3. **On a phone:** install **Expo Go** from the app store and scan the code shown.
   **On an Android emulator:** press `a`.

If the emulator stops at "Downloading 99%", run `adb reverse tcp:8081 tcp:8081` and open
`exp://127.0.0.1:8081` in Expo Go. On this computer `ANDROID_HOME` points to a folder that does
not exist; it should be `%LOCALAPPDATA%\Android\Sdk`.

## Make an Android file to share (APK)

An APK is a file people download and install, using the same live accounts and data as the
website. It also has the live room, which Expo Go cannot open. Expo builds it in the cloud.

1. Create a free account at expo.dev.
2. From `apps/mobile`, run `pnpm dlx eas-cli login`, then `pnpm dlx eas-cli init`.
3. Send the public settings to Expo:
   `pnpm dlx eas-cli env:push --environment preview --path .env`.
4. Run `pnpm dlx eas-cli build --profile preview --platform android`. When it finishes it gives a
   link. Anyone with an Android phone can open it, download the file and install it. Android asks
   them to allow installing from their browser the first time.

People do not get updates by themselves: send a new link after each new build. iPhones cannot
install an APK; they need an Apple Developer account (TestFlight). Try the live room with a few
people before sharing the file widely.

## Accounts needed to publish

| Account | Cost | Needed for |
| --- | --- | --- |
| Expo | Free to start | Building the app in the cloud |
| Google Play Console | $25, once | Android |
| Apple Developer Program | $99 a year | iPhone and iPad |

Before the first store build, confirm the app's ID in `app.config.ts`. It is `com.emmaus.app`
for now, and it can never change once the app is published.

`eas.json` has three kinds of build: `development` (for changing the live room), `preview` (an
Android file to share with testers) and `production` (for the stores).

## Payments stay on the website

The app has no prices, plans or buy buttons, and should not get any. Apple and Google have
their own rules and fees for selling digital services inside apps. Churches choose and pay for
plans on the website.

## What comes next

- **Phase 2: the live room.** Built, but not yet tried with real people on a phone. That needs
  the test build above.
- **Phase 3: push notifications.** The API has nowhere to keep a phone's address yet. It needs a
  table for devices, a route to register and remove one, and sending from the existing reminders
  job. Until then, reminders arrive by email and in the app's notification list.
- **Phase 4: the stores.** Icons, screenshots, privacy answers, testers, then review.
