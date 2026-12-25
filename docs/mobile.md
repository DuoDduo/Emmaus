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
  share their own. The speaker button at the top makes everyone else louder or quieter.
  A leader who leaves is also offered **End session for everyone**.
- **Recordings:** voice sessions open in a sound player and the rest as video. On Android,
  **Loudness** plays a recording up to four times as strong as it was saved.
- **For leaders:** a Manage tab with sessions, announcements, members, groups, attendance,
  branding, settings and the audit log.
- **Also:** registering a church, help and support requests.

- **Links:** invitations to a session or a church open in the app, and a session's guests can
  join there with a name and email, no account. Notifications lead to the right page.
- **Attendance** can be saved or sent as a spreadsheet, with the same columns as the website.

Only on the website: paying for a plan, uploading recordings and editing their titles, chapters
and series, and Emmaus staff pages. Manage says so to leaders.

## Before anyone can sign in with a code

The app asks for a 6-digit code, so the sign-in email must contain one:

1. Open Supabase, then **Authentication > Email Templates > Magic Link**.
2. Paste in `supabase/templates/magic_link.html`, or add a line such as
   `Your code is {{ .Token }}`. Keep the link that is already there: the website still uses it.
3. Under **Authentication > Providers > Email**, check the code length is 6.

The **Confirm signup** email can stay as it is: the app asks new people to tap its link, then
sign in.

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

iPhones cannot install an APK; they need an Apple Developer account (TestFlight). Try the live
room with a few people before sharing the file widely.

### Give out a new version

From 0.2.0 the app looks for a newer version when it opens, and offers it in a pop-up. Older
copies cannot, so their owners need the link once more. Android always asks the person to agree
to the update; only the Play Store can install one by itself.

1. In `apps/mobile/release.json`, raise `version` and write what changed, in everyday words (at
   most five lines). The app takes its own version from this file.
2. Build it with step 4 above and try it on a phone.
3. Make a GitHub release with **both** files, named exactly `emmaus.apk` and `release.json`:
   `gh release create android-v0.3.0 emmaus.apk apps/mobile/release.json`.

Phones read `release.json` from the newest release, so nobody is told before the app is there.
Never publish one file without the other.

## Accounts needed to publish

| Account                 | Cost          | Needed for                    |
| ----------------------- | ------------- | ----------------------------- |
| Expo                    | Free to start | Building the app in the cloud |
| Google Play Console     | $25, once     | Android                       |
| Apple Developer Program | $99 a year    | iPhone and iPad               |

Before the first store build, confirm the app's ID in `app.config.ts`. It is `com.emmaus.app`
for now, and it can never change once the app is published.

`eas.json` has three kinds of build: `development` (for changing the live room), `preview` (an
Android file to share with testers) and `production` (for the stores).

## Payments stay on the website

The app has no prices, plans or buy buttons, and should not get any. Apple and Google have
their own rules and fees for selling digital services inside apps. Churches choose and pay for
plans on the website.

## Turn on notifications on phones

The code is ready on both sides, but phones only get notifications once these are done. Until
then the app says plainly that they are not available, and reminders still arrive by email and
in the app's list.

1. In Supabase, open **SQL Editor** and run
   `supabase/migrations/20261224000100_push_devices.sql`. It adds a table for phones.
2. Put the API changes live.
3. At console.firebase.google.com, create a project and add an Android app with the ID
   `com.emmaus.app`. Download `google-services.json`. Never put this file in the project folder.
4. At expo.dev, open the project, then **Environment variables**. Add a **file** variable named
   `GOOGLE_SERVICES_JSON` for the preview and production environments, and choose that file.
5. In Firebase, open **Project settings > Service accounts** and generate a new private key. At
   expo.dev, open **Credentials > Android > com.emmaus.app** and add it as the **FCM V1 service
   account key**. This key is a secret: give it to Expo only.
6. Make a new Android file. The switch then appears on the app's Notifications page, and the
   phone asks for permission only when someone turns it on.

iPhones also need the Apple Developer account, and are not set up yet.

## Links that open the app

Android opens `/invite/...` and `/guest/...` links in the app once the website serves
`/.well-known/assetlinks.json`, which comes with the next website release. Until then, or if a
link opens in the browser anyway, people can paste it under **Open it here** on the welcome page
or **Open an invitation link** on the churches page.

That file lists the signing certificate of the shared Android file. Google Play signs with its
own: after the first Play release, copy the SHA-256 fingerprint from **Play Console > App
integrity** into `apps/web/src/app/.well-known/assetlinks.json/route.ts`. iPhones need the Apple
team ID, so they open these links in the browser for now.

## Before publishing in the stores

- Confirm the app's ID and turn on notifications (above).
- Try a live room with several people, on phones and computers together.
- Prepare screenshots, a privacy policy address and the stores' privacy answers. The app uses
  the camera, microphone, name, email and what people write in church.
- Keep the store builds' keys at Expo. Losing them means the app cannot be updated.
