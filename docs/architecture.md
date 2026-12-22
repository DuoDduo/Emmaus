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
2. The API checks the member's sign-in token on every request, then checks
   their role (member, leader, admin) before anything sensitive.
3. Postgres row-level security is a second lock: even with the public key,
   a member can only read what the rules allow.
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
    A->>DB: First time only: trigger creates a profile (role = member)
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
    scheduled --> live: first person joins (webhook)
    live --> ended: room closes (webhook)
    scheduled --> cancelled: leader cancels
    ended --> [*]
    cancelled --> [*]
```

## Reminders (next step)

Members save reminders now (`POST /reminders`). The sender is the next piece:
a job that runs every minute, finds unsent reminders that are due (there is an
index for exactly this query), emails them, and sets `sent_at`.

```mermaid
flowchart LR
    cron[Every minute] --> find[Find reminders where<br/>remind_at <= now and sent_at is null]
    find --> send[Send email]
    send --> mark[Set sent_at]
```

## Environments

| Environment | Web | Database | LiveKit |
| --- | --- | --- | --- |
| Local | localhost:3000 | Supabase in Docker | LiveKit Cloud (dev project) |
| Staging | staging.emmaus.ourchurch.org | Supabase project (staging) | LiveKit Cloud (staging) |
| Production | emmaus.ourchurch.org | Supabase project (production) | LiveKit Cloud (production) |

`emmaus.ourchurch.org` is a placeholder until the church's domain is confirmed.
