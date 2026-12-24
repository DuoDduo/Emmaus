# Architecture

How the parts of Emmaus talk to each other. For the folder layout, see the
[README](../README.md#project-structure).

## The big picture

```mermaid
flowchart LR
    browser([Browser])
    web[Web app<br/>Next.js]
    api[API<br/>FastAPI]
    db[(Supabase Postgres)]
    auth[Supabase Auth]
    lk[LiveKit Cloud]
    r2[(Cloudflare R2)]
    mail[Email service]

    browser --> web
    web --> auth
    web --> api
    web <--> lk
    api --> db
    api --> lk
    lk --> api
    lk --> r2
    api --> r2
    api -. reminders .-> mail
```

**Rules that keep it safe**

1. The browser holds only public keys. Secret keys (Supabase service role,
   LiveKit secret, R2 keys) live in the API.
2. The API checks the sign-in token on every request, then checks the person's role
   in that church (member, leader, pastor, admin, owner) before anything sensitive.
   Emmaus staff have their own roles (viewer, agent, admin, owner) and must also have
   entered a two-step code.
3. Browsers cannot read or write any table directly: the public key is for signing in
   only. Postgres row-level security stays on as a second lock.
4. Quiz timing and scoring happen on the server, never in the browser.
5. Recordings are private. Members get a playback link that expires in one hour.

## Signing in

Members sign in with an email and password, or with a one-time email link (magic link).
Forgotten passwords are reset by email at /reset-password.

```mermaid
sequenceDiagram
    actor M as Member
    participant W as Web app
    participant A as Supabase Auth
    participant DB as Postgres

    M->>W: Types email, presses "Email me a sign-in link"
    W->>A: signInWithOtp(email)
    A-->>M: Email with a one-time link
    M->>W: Opens the link
    W->>A: Exchanges the link for a session
    A->>DB: First time only: trigger creates a profile
    W-->>M: Signed in, home page
```

## Joining a room

```mermaid
sequenceDiagram
    actor M as Member
    participant W as Web app
    participant API as API
    participant DB as Postgres
    participant LK as LiveKit

    M->>W: Presses "Join"
    W->>API: POST /sessions/:id/join (Bearer token)
    API->>API: Check sign-in, load profile and role
    API->>DB: Session still running?
    API->>DB: Record attendance
    API->>API: Sign a 2-hour room token<br/>(leaders can manage, livestream viewers cannot publish)
    API-->>W: { token, url }
    W->>LK: Connect with token
    LK-->>W: Audio, video and data channel
    LK->>API: Webhook room_started (first person in)
    API->>DB: Session status = live
```

## The shared Bible

The leader's choice of passage reaches everyone through LiveKit's data channel.
No server round trip is needed, so it feels instant.

```mermaid
sequenceDiagram
    actor L as Leader
    participant LB as Leader's browser
    participant LK as LiveKit
    participant MB as Members' browsers

    L->>LB: Types "Luke 24:13-35", presses "Show everyone"
    LB->>LK: data message { type: "bible.goto", reference, bible }
    LK->>MB: Same message to everyone in the room
    MB->>MB: Check the sender leads, show the passage over the video in the presenter's translation, move the Bible panel
    MB->>LK: { type: "bible.seen", reference }
    LK->>LB: The leader sees "On 12 of 14 screens"
    L->>LB: Presses "Stop showing"
    LB->>LK: { type: "bible.clear" }
    LK->>MB: The passage leaves everyone's screen
```

Each member can tuck the passage away to see the video and bring it back with one tap.
The Bible tab keeps the passage for reading after it leaves the screen.

Everyone reads a shown passage in the presenter's translation, whatever they chose for
their own reading, and it switches if the presenter changes translation. Any leader,
pastor, admin or owner can show or stop a passage, so an admin can run the scriptures
while the pastor preaches. Screens check the sender's role from their LiveKit token
before accepting, and name who is showing.

## Room sound

Voices play through the browser's audio mixer (`webAudioMix` in
`features/room/room-options.ts`), so the speaker button in the room's title bar can turn
everyone up to 300% (rooms start at 150%, saved per device). If the browser holds the
sound back until a tap, a "Tap to turn on sound" button appears over the video.
Microphones keep LiveKit's automatic gain, echo cancelling and noise suppression.

All message types are defined once in `packages/shared/src/realtime.ts` and
listed in [api.md](api.md#room-messages).

## Recording a meeting

```mermaid
sequenceDiagram
    actor L as Leader
    participant API as API
    participant DB as Postgres
    participant LK as LiveKit Egress
    participant R2 as Cloudflare R2
    actor M as Member

    L->>API: POST /recordings { sessionId }
    API->>DB: Session is live?
    API->>LK: Start room-composite recording
    API->>DB: Insert recording (status = recording)
    Note over DB: Unique index: one active recording per session

    L->>API: POST /recordings/:id/stop
    API->>LK: Stop recording
    API->>DB: status = processing
    LK->>R2: Upload MP4
    LK->>API: Webhook egress_ended
    API->>DB: status = ready, duration, size

    M->>API: GET /recordings/:id/playback
    API->>R2: Sign a 1-hour link
    API-->>M: { url, expiresAt }
```

### Recording states

```mermaid
stateDiagram-v2
    [*] --> recording: leader presses Record
    recording --> processing: leader presses Stop
    processing --> ready: upload finished
    processing --> failed: upload failed
    recording --> failed: LiveKit error
    ready --> [*]
    failed --> [*]
```

## Running a quiz

```mermaid
sequenceDiagram
    actor L as Leader
    participant API as API
    participant DB as Postgres
    participant LK as LiveKit data channel
    actor M as Member

    L->>API: POST /quizzes (questions with correct answers)
    API->>DB: Save as draft
    L->>API: POST /quizzes/questions/:id/open
    API->>DB: opened_at = now, quiz status = open
    API-->>L: The question without the answer
    L->>LK: quiz.question message
    LK->>M: Question appears with a countdown
    M->>API: POST /quizzes/questions/:id/answers { choiceIndex }
    API->>API: In time? Correct? Score 500 to 1000 points
    API->>DB: Insert answer (one per member per question)
    L->>API: POST /quizzes/:id/close
    L->>LK: quiz.results message
    M->>API: GET /quizzes/:id/results
    API-->>M: Top 10
```

Scoring rules live in `apps/api/app/services/quiz_scoring.py` and are covered by tests.

## Session states

```mermaid
stateDiagram-v2
    [*] --> scheduled: leader schedules
    scheduled --> live: a leader opens it, or the room opens (webhook)
    live --> ended: a leader presses End
    live --> ended: the room empties after the planned end (webhook)
    live --> ended: still empty 30 minutes after the planned end (job)
    scheduled --> cancelled: leader cancels
    ended --> [*]
    cancelled --> [*]
```

An empty room before the planned end (a dropped phone, a reload, everyone stepping out)
leaves the session live, so people and guests can come back; LiveKit opens the room again
when someone joins. A session with no end time is taken to run two hours. The
`/jobs/tick` run (every 5 minutes) ends live sessions still empty 30 minutes after their
planned end.

## Background jobs

Vercel runs no always-on workers, so background work is done by one protected endpoint,
`POST /api/jobs/tick`, called with `Authorization: Bearer <CRON_SECRET>`. A timer
inside Supabase (`20261224000300_job_timer.sql`) calls it every 5 minutes. Vercel Cron, once a
day, and the GitHub Actions workflow `jobs.yml`, every few hours, are spares.
Database tables are the queue: each row has a
status, attempts, the next attempt time and the last error.

```mermaid
flowchart LR
    cron[Supabase timer, every 5 min<br/>Spares: Vercel Cron, GitHub Actions] --> tick[POST /api/jobs/tick]
    tick --> rem[Due reminders]
    tick --> out[Email outbox]
    tick --> media[Expired media]
    tick --> stale[Live sessions left empty past their end]
    rem --> out
    out --> brevo[Brevo]
    media --> r2[(R2: delete file)]
```

- **Reminders** are created when a member asks, move with the session, and are
  cancelled with it. When due, they become emails in the outbox.
- **The email outbox** sends through Brevo, retries with a cap, and uses an
  idempotency key so the same email is not queued twice.
- **Media clean-up** deletes library items past their keep date on the Free plan.

A run keeps sending until nothing is due or 40 seconds have passed, so a large church's
emails do not wait for the next run. People who left a church or are suspended get no reminder.

The staff console's overview warns when no job has run for 30 minutes.

## Help, support and errors

Anyone signed in can ask Emmaus for help from **Help and support**. Staff answer from
the support inbox in the staff console.

```mermaid
sequenceDiagram
    actor M as Member or leader
    participant A as API
    participant S as Staff console
    participant E as Email (outbox)

    M->>A: New request (subject, category, message)
    A-->>S: Shows in the inbox (unassigned)
    S->>A: Staff reply (or an internal note)
    A->>E: Email to the member with a link back
    M->>A: Reply from /support
    A->>E: Email to the assigned staff member
    M->>A: "This is sorted"
```

Unexpected errors are grouped by a fingerprint (the kind of error and where it
happened, with numbers and ids taken out). Errors come from two places:

- **The API:** the error handler records every unexpected error before answering 500.
- **Browsers and phones:** the website and the app send errors they catch to
  `POST /public/errors`, at most 10 per page and 50 new kinds an hour. The key inside an
  invitation or guest link is taken out first (`packages/shared/src/private-path.ts`).

A new error, or one marked fixed that comes back, emails owners, admins and the
Engineering team once.

## Staff sign-in and invitations

Staff sign in like everyone else, then enter a six-digit code from an authenticator
app. This uses Supabase Auth's two-step sign-in (TOTP). The API reads the `aal` claim
of the sign-in token and refuses staff tools unless it is `aal2`; only
`/platform/me` answers before that, so the console can ask for the code.

New staff are invited by email. The link (`/invite/staff/{token}`) works for 7 days;
only a hash of it is stored. The person makes an account or signs in with the invited
email, joins with the chosen role and teams, and then sets up two-step sign-in. An
owner can reset someone's two-step sign-in after a lost phone. Taking someone off the
staff ends their access at once, because every staff request checks the staff list.

## Environments

| Environment | Web and API | Database | LiveKit |
| --- | --- | --- | --- |
| Local | localhost:3000 and localhost:4000 | Supabase in Docker, or a free Supabase project | LiveKit Cloud (development keys) |
| Preview | A Vercel preview for each pull request | Whatever Vercel's Preview settings point to | Whatever Vercel's Preview settings point to |
| Production | Vercel, from the main branch (web at `/`, API at `/api`) | Supabase project in the Emmaus organization | LiveKit Cloud; stage 1 of the [scaling plan](scaling-plan.md) weighs moving to our own servers |

The database is in Ireland (AWS `eu-west-1`), so `vercel.json` runs the API beside it, in
Dublin (`dub1`). One page can need several database reads, so the distance matters.

Database changes are SQL files in `supabase/migrations/`, run in order in the Supabase
SQL Editor before the code that needs them is merged.
