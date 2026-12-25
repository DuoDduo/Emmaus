# API reference

Base URL: `http://localhost:4000` locally. All bodies are JSON.

The API is built with FastAPI, so interactive docs are always up to date at
<http://localhost:4000/docs>.

## Authentication

Every endpoint except `/health`, `/plans`, `/jobs/*` (cron secret) and `/webhooks/*` needs the member's Supabase
access token:

```http
Authorization: Bearer <access token>
```

The web app adds it automatically (`apps/web/src/lib/api-client.ts`).

## Errors

Every error has the same shape. `message` is written to be shown to people.

```json
{ "error": { "message": "This session is no longer running" } }
```

| Status | Meaning                                                             |
| ------ | ------------------------------------------------------------------- |
| 401    | Not signed in, or the sign-in expired                               |
| 403    | Signed in, but the role is not allowed                              |
| 404    | Not found                                                           |
| 409    | Not possible right now (already answered, time is up, not live...)  |
| 422    | The request did not pass validation; `issues` lists the fields      |
| 500    | Something went wrong on our side (details are logged, not returned) |

## Endpoints

Request and response shapes are Pydantic models in
[`apps/api/app/schemas`](../apps/api/app/schemas), mirrored for the web app as Zod
schemas in [`packages/shared/src/schemas`](../packages/shared/src/schemas).

### Health

| Method | Path      | Who    | Returns            |
| ------ | --------- | ------ | ------------------ |
| GET    | `/health` | Anyone | `{ status, time }` |

### Profile and members

| Method            | Path                                           | Who                                                                                              | Body              | Returns                     |
| ----------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------ | ----------------- | --------------------------- |
| GET               | `/me`                                          | Member                                                                                           |                   | `{ id, role, displayName }` |
| PATCH             | `/me`                                          | Member                                                                                           | `{ displayName }` | `{ id, role, displayName }` |
| GET               | `/members`                                     | Member (`?status=pending`: Leader)                                                               |                   | `Member[]` (alphabetical)   |
| PATCH             | `/members/:id`                                 | Pastor (not their own; pastors set member or leader, admins up to pastor, the owner up to admin) | `{ role }`        | `Member`                    |
| POST              | `/members/:id/approve`, `/members/:id/decline` | Leader                                                                                           |                   | 204                         |
| DELETE            | `/members/:id`                                 | Pastor (members and leaders), Admin (pastors), Owner (admins); anyone for themself               |                   | 204                         |
| GET, POST, DELETE | `/invitations[/:id]`                           | Pastor (pastors invite members and leaders; admins up to pastor; the owner admins too)           |                   |                             |

### Sessions

| Method | Path                   | Who    | Body / query                     | Returns                                                                                                                                                                                                                     |
| ------ | ---------------------- | ------ | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/sessions`            | Member | `?from&to` (ISO dates, optional) | `Session[]`                                                                                                                                                                                                                 |
| POST   | `/sessions`            | Leader | `CreateSessionSchema`            | `Session` (201)                                                                                                                                                                                                             |
| GET    | `/sessions/:id`        | Member |                                  | `Session`                                                                                                                                                                                                                   |
| POST   | `/sessions/:id/cancel` | Leader |                                  | 204 (only before it starts)                                                                                                                                                                                                 |
| POST   | `/sessions/:id/join`   | Member |                                  | `{ token, url }` for LiveKit. The first leader joining makes it live, records them as `startedByName`, and tells the church (in the app, and by email for people who take session emails). Later leaders join the same room |

### Quizzes

| Method | Path                              | Who                                    | Body                        | Returns                                                                                                                                                                                                                         |
| ------ | --------------------------------- | -------------------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/quizzes?sessionId=`             | Leader                                 |                             | `QuizDetail[]` (questions with answers)                                                                                                                                                                                         |
| POST   | `/quizzes`                        | Leader                                 | `CreateQuizSchema`          | `{ id, title, status }` (201)                                                                                                                                                                                                   |
| POST   | `/quizzes/questions/:id/open`     | Leader                                 |                             | `PublicQuestion` (no answer)                                                                                                                                                                                                    |
| POST   | `/quizzes/questions/:id/answers`  | Member                                 | `{ choiceIndex }`           | `{ accepted: true }` (201)                                                                                                                                                                                                      |
| POST   | `/quizzes/:id/close`              | Leader                                 |                             | 204                                                                                                                                                                                                                             |
| GET    | `/quizzes/:id/results`            | Member (after close)                   |                             | `LeaderboardEntry[]` (top 10)                                                                                                                                                                                                   |
| GET    | `/quizzes/questions/:id/results`  | Member (after the clock, plus 2 s)     |                             | `QuestionResults`: the answer, how many picked each option, the top five with their earlier place, and your own points, place and streak                                                                                        |
| GET    | `/quizzes/questions/:id/progress` | Leader                                 |                             | `{ answered }` while a question is open                                                                                                                                                                                         |
| GET    | `/quizzes/:id/standings`          | Member (after close)                   |                             | `Standings`: top ten, players, questions and your own place                                                                                                                                                                     |
| GET    | `/quizzes/:id/report`             | Member (after close); leaders any time |                             | `QuizReport`: how many attempted and passed (half or more right), everyone by name with passed or missed, who was at the session but didn't play, and a review of each question. Members get the review and their own line only |
| GET    | `/quizzes/templates`              | Leader                                 |                             | Ready-made Bible quizzes (`QuizTemplate[]`)                                                                                                                                                                                     |
| POST   | `/quizzes/from-template`          | Leader                                 | `{ sessionId, templateId }` | Copies a ready-made quiz into the session as a draft                                                                                                                                                                            |

### Recordings

| Method | Path                       | Who    | Body            | Returns                                                                          |
| ------ | -------------------------- | ------ | --------------- | -------------------------------------------------------------------------------- |
| GET    | `/recordings?sessionId=`   | Member |                 | `Recording[]` (members see only ready ones)                                      |
| POST   | `/recordings`              | Leader | `{ sessionId }` | `Recording` (201); 503 if R2 is not set up                                       |
| POST   | `/recordings/:id/stop`     | Leader |                 | 204                                                                              |
| GET    | `/recordings/:id/playback` | Member |                 | `{ url, expiresAt }` (1 hour)                                                    |
| GET    | `/recordings/:id/download` | Member |                 | `{ url, expiresAt }` (1 hour). The link saves the file as "Title YYYY-MM-DD.mp4" |

### Reminders

| Method | Path             | Who          | Body                                                      | Returns                   |
| ------ | ---------------- | ------------ | --------------------------------------------------------- | ------------------------- |
| GET    | `/reminders`     | Member       |                                                           | Their unsent `Reminder[]` |
| POST   | `/reminders`     | Member       | `{ sessionId, minutesBefore: 10 \| 60 \| 1440, channel }` | `Reminder` (201)          |
| DELETE | `/reminders/:id` | Member (own) |                                                           | 204                       |

### Webhooks

| Method | Path                | Who          | Notes                                                                                                                                                  |
| ------ | ------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| POST   | `/webhooks/livekit` | LiveKit only | Checked with LiveKit's signature. Handles `room_started`, `room_finished` (ends the session only after its planned end), `egress_ended` and attendance |

### Church endpoints added for the enterprise platform

These sit under `/orgs/:slug` (the church in the URL); "Leader" means leader or above
in that church. Ids from another church answer 404.

| Method              | Path                                                     | Who             | Notes                                                                                                                                                                                                                                                   |
| ------------------- | -------------------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET                 | `/notifications?unread=`                                 | Member          | Their own notifications                                                                                                                                                                                                                                 |
| GET                 | `/notifications/unread-count`                            | Member          | `{ count }`                                                                                                                                                                                                                                             |
| POST                | `/notifications/:id/read`, `/notifications/read-all`     | Member          | 204                                                                                                                                                                                                                                                     |
| POST                | `/me/devices`                                            | Signed in       | `{ token, platform }`: send notices to this phone                                                                                                                                                                                                       |
| DELETE              | `/me/devices/:id`, `/me/devices`                         | Signed in       | Stop for one phone, or all                                                                                                                                                                                                                              |
| GET, PATCH          | `/notification-preferences`                              | Member          | Email reminders, announcements                                                                                                                                                                                                                          |
| POST                | `/announcements`                                         | Leader          | In-app to every member, email unless opted out                                                                                                                                                                                                          |
| PATCH               | `/sessions/:id`                                          | Leader          | Moving the start moves its reminders                                                                                                                                                                                                                    |
| POST                | `/sessions/:id/join`                                     | Member          | `{ status: "admitted", token, url }` or `{ status: "waiting", reason }`, where `reason` is `not_started` (no leader has started it; members then go straight in) or `approval` (a leader must let them in: `membersWait` is on, or they were taken out) |
| GET                 | `/bible/passage?ref=`                                    | Member          | Text and copyright from API.Bible (503 if not set up)                                                                                                                                                                                                   |
| GET                 | `/orgs/{slug}/bible/translations`                        | Member          | Translations the API.Bible key includes, default first; pass an `id` as `?bible=` to `/bible/passage`                                                                                                                                                   |
| GET                 | `/sessions/:id/room/waiting`                             | Leader          | People waiting to be let in                                                                                                                                                                                                                             |
| POST                | `/sessions/:id/room/waiting/:profileId/admit` or `/deny` | Leader          | Audited                                                                                                                                                                                                                                                 |
| POST                | `/sessions/:id/room/waiting/admit-all`                   | Leader          | `{ admitted }`                                                                                                                                                                                                                                          |
| GET, POST           | `/sessions/:id/room/messages`                            | Admitted member | Chat; 5 messages per 10 s, then 429                                                                                                                                                                                                                     |
| DELETE              | `/sessions/:id/room/messages/:messageId`                 | Leader          | Removes a message                                                                                                                                                                                                                                       |
| GET                 | `/sessions/:id/room/hands`                               | Admitted member | Raised hands, oldest first                                                                                                                                                                                                                              |
| PUT                 | `/sessions/:id/room/hand`                                | Admitted member | `{ raised }`                                                                                                                                                                                                                                            |
| POST                | `/sessions/:id/room/hands/:profileId/lower`              | Leader          |                                                                                                                                                                                                                                                         |
| POST                | `/sessions/:id/room/participants/:profileId/mute`        | Leader          | Mutes their microphone in LiveKit                                                                                                                                                                                                                       |
| POST                | `/sessions/:id/room/participants/:profileId/remove`      | Leader          | Disconnects and keeps them out                                                                                                                                                                                                                          |
| POST                | `/sessions/:id/room/end`                                 | Leader          | Closes the LiveKit room, ends the session                                                                                                                                                                                                               |
| GET                 | `/campuses`                                              | Member          |                                                                                                                                                                                                                                                         |
| POST, PATCH, DELETE | `/campuses[/:id]`                                        | Admin           | Limited by the plan's `campuses`                                                                                                                                                                                                                        |
| GET                 | `/groups`, `/groups/:id/members`                         | Member          |                                                                                                                                                                                                                                                         |
| POST, PATCH, DELETE | `/groups[/:id]`, `/groups/:id/members[/:profileId]`      | Pastor          | Audited                                                                                                                                                                                                                                                 |
| GET, POST           | `/sessions/:id/attendance`                               | Leader          | Who came (members and guests, joined, time in the room, still in the room) and expected members who did not; mark present by hand (audited)                                                                                                             |
| DELETE              | `/sessions/:id/attendance/:profileId`                    | Leader          | Audited                                                                                                                                                                                                                                                 |
| GET                 | `/reports/attendance?since&until`                        | Pastor          | Counts from attendance rows, guest visits included (default 30 days)                                                                                                                                                                                    |
| GET                 | `/reports/attendance/people?since&until`                 | Pastor          | Each active member: came, of how many held for them, rate, missed in a row, last came; and every guest who came                                                                                                                                         |
| GET                 | `/reports/attendance/people/:profileId?since&until`      | Pastor          | One member's sessions over the period and whether they came                                                                                                                                                                                             |
| GET                 | `/billing`                                               | Admin           | Plan, status, limits in force, usage, providers                                                                                                                                                                                                         |
| POST                | `/billing/checkout`                                      | Owner           | `{ planId, provider, currency, period }` (`monthly` or `yearly`) gives `{ reference, url }`                                                                                                                                                             |
| POST                | `/billing/checkout/:reference/confirm`                   | Admin           | Asks the provider; only then changes the plan                                                                                                                                                                                                           |
| PUT                 | `/billing/renewal`                                       | Owner           | `{ renew }`. Stops or restarts automatic renewal                                                                                                                                                                                                        |

### Other endpoints added

| Method    | Path                                                                             | Who       | Notes                                       |
| --------- | -------------------------------------------------------------------------------- | --------- | ------------------------------------------- |
| GET       | `/plans`                                                                         | Anyone    | Public plans with limits and prices         |
| GET, POST | `/jobs/tick`, `/jobs/reminders`, `/jobs/emails`, `/jobs/media`, `/jobs/sessions` | Scheduler | `Authorization: Bearer <CRON_SECRET>`       |
| POST      | `/webhooks/paystack`                                                             | Paystack  | `x-paystack-signature` checked; stored once |
| POST      | `/webhooks/stripe`                                                               | Stripe    | `Stripe-Signature` checked; stored once     |
| GET       | `/platform/churches?q=`, `/platform/users?q=`                                    | Staff     | Every church or account                     |
| PATCH     | `/platform/churches/:id`                                                         | Staff     | `{ status, reason }`, audited               |
| PATCH     | `/platform/users/:id`                                                            | Staff     | `{ suspended, reason }`, audited            |
| GET       | `/platform/audit`, `/platform/health`, `/platform/providers`                     | Staff     | Providers show booleans only                |

The LiveKit webhook also handles `participant_joined` and `participant_left`, which
record attendance. A suspended account gets 403 from every endpoint.

## Room messages

Sent between browsers over LiveKit's data channel, defined in
[`packages/shared/src/realtime.ts`](../packages/shared/src/realtime.ts).
Each is checked with Zod when it arrives; anything invalid is ignored.
"Leader or above" means the sender's room token says leader, pastor, admin or owner
(the API writes the role into the token's metadata); screens ignore `bible.goto` and
`bible.clear` from anyone else.

| Type              | Sent by         | Fields                                                                        | Effect                                                                                                                                                                       |
| ----------------- | --------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bible.goto`      | Leader or above | `reference`, `bible` (optional translation id, `""` for the church's default) | The passage appears over the video on everyone's screen in the presenter's translation, and their Bible panel moves to it. Sent again when the presenter changes translation |
| `bible.clear`     | Leader or above |                                                                               | Takes the passage off everyone's screen                                                                                                                                      |
| `bible.seen`      | Member          | `reference`                                                                   | Tells the leader that passage is now on this person's screen; the leader sees how many people have it. The leader sends `bible.goto` again when someone joins late           |
| `bible.highlight` | Leader          | `reference`, `verses`                                                         | Highlights verses                                                                                                                                                            |
| `hand.raise`      | Anyone          | `raised`                                                                      | Shows a raised hand                                                                                                                                                          |
| `reaction`        | Anyone          | `emoji` (🙏 ❤️ 👏 🙌 🔥 😂 👍)                                                | Shows a reaction                                                                                                                                                             |
| `quiz.question`   | Leader          | `questionId`, `prompt`, `options`, `timeLimitSeconds`                         | Opens a question for everyone (never includes the answer)                                                                                                                    |
| `quiz.reveal`     | Leader          | `quizId`, `questionId`                                                        | Shows the answer and the leaderboard after a question                                                                                                                        |
| `quiz.results`    | Leader          | `quizId`                                                                      | Ends the quiz with the podium and celebration                                                                                                                                |
| `recording.state` | Leader          | `recording`                                                                   | Shows or hides the recording indicator                                                                                                                                       |
| `room.refresh`    | Anyone          | `what`: `chat`, `hands`, `waiting`, `session` or `questions`                  | Others reload that part from the API                                                                                                                                         |

### Added after the enterprise phases

| Method              | Path                                    | Who          | Notes                                                    |
| ------------------- | --------------------------------------- | ------------ | -------------------------------------------------------- |
| GET                 | `/recordings?sessionId&seriesId`        | Member       | Members see ready, published items only                  |
| GET                 | `/recordings/:id`                       | Member       | With its chapters                                        |
| PATCH               | `/recordings/:id`                       | Leader       | Title, speaker, description, series, published (audited) |
| DELETE              | `/recordings/:id`                       | Leader       | Deletes the R2 file, then the item (audited)             |
| POST                | `/recordings/uploads`                   | Leader       | Title, file name, type and size; gives `uploadUrl`       |
| POST                | `/recordings/:id/complete`              | Leader       | Checks the file is in R2, then marks it ready            |
| POST, DELETE        | `/recordings/:id/chapters[/:chapterId]` | Leader       | Chapter markers                                          |
| GET                 | `/series`                               | Member       | With item counts                                         |
| POST, PATCH, DELETE | `/series[/:id]`                         | Leader       | Deleting a series keeps its items                        |
| GET, POST           | `/bible/notes`                          | Member       | Your own notes; no `body` makes a bookmark               |
| PATCH, DELETE       | `/bible/notes/:id`                      | Member (own) | Private, even from leaders                               |
| POST                | `/sessions`                             | Leader       | Also `capacity` and `repeatWeekly` (0 to 26 extra weeks) |
| POST                | `/sessions/:id/cancel?following=true`   | Leader       | Also cancels the later weeks                             |
| GET, PUT, DELETE    | `/sessions/:id/registration`            | Member       | Places; PUT answers 409 when full                        |
| GET                 | `/sessions/:id/registrations`           | Leader       | Who is coming                                            |
| POST                | `/transfer-ownership`                   | Owner        | `{ profileId, confirmName }`; you become admin           |
| POST                | `/close`                                | Owner        | `{ confirmName, reason }`; deactivates the church        |

Outside a church: `GET, POST, DELETE /me/deletion-request` (your own account) and
`DELETE /platform/users/:id` (staff, only after the person asked).

### Church applications

`POST /orgs` is now an application: it also needs `city` and `applicantRole`
(`websiteUrl`, `applicationNote` optional). The church starts as `pending` and every
church route answers 403 until staff approve it; churches registered by staff open at
once. One application may wait at a time per person. `GET /me` lists the owner's
pending or declined churches with `churchStatus` and `reviewNote`.

| Method | Path                             | Who   | Notes                                  |
| ------ | -------------------------------- | ----- | -------------------------------------- |
| POST   | `/platform/churches/:id/approve` | Staff | Opens the church; emails the owner     |
| POST   | `/platform/churches/:id/decline` | Staff | `{ reason }`; emailed to the applicant |

### Joining as an individual, and session share links

`GET /orgs/:slug/sessions` now leaves out finished (`ended`) sessions as well as
cancelled ones, so a session marked complete leaves the schedule.

| Method | Path                           | Who       | Notes                                                                                                                                                                 |
| ------ | ------------------------------ | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/public/contact`              | Anyone    | The contact form. Opens a request in the staff inbox and emails a notice                                                                                              |
| GET    | `/public/orgs?q=`              | Anyone    | Churches with a public page whose name matches (two letters at least, 20 at most)                                                                                     |
| GET    | `/public/logos/:orgId/:name`   | Anyone    | A church's uploaded logo                                                                                                                                              |
| PUT    | `/orgs/:slug/logo`             | Pastor+   | The body is the picture itself: PNG, JPEG or WebP, 1 MB at most. Returns the church                                                                                   |
| DELETE | `/orgs/:slug/logo`             | Pastor+   | Removes the logo. Returns the church                                                                                                                                  |
| POST   | `/sessions/:id/complete`       | Leader    | Before it starts or while live; drops unsent reminders quietly (audited)                                                                                              |
| DELETE | `/sessions/:id`                | Leader    | For good; 409 while live or if it has recordings; tells people with a reminder (audited)                                                                              |
| GET    | `/sessions/:id/share-link`     | Leader    | `{ url, token }`; each session, and each week of a series, has its own                                                                                                |
| GET    | `/public/session-links/:token` | Anyone    | The church's public card and the session (no room name)                                                                                                               |
| POST   | `/session-links/:token/accept` | Signed in | Joins the church as a member if needed (plan limit applies, suspended people refused), then registers for the session; a full session still lets them into the church |

The share link opens `/invite/session/:token` in the web app. `sessions.share_token`
is added by `supabase/migrations/20261221001500_session_share_links.sql`.

### Microphone settings (host controls)

Each session has `micPolicy`, chosen when it is planned (`POST /sessions`) and changeable
with `PATCH /sessions/:id` or live from the room: `open` (everyone can talk),
`muted_on_join` (people join muted and can unmute) or `hosts_only` (people join muted and
stay muted until a host lets them speak). Hosts are every leader of the church (leader,
pastor, admin, owner) and the session's host; they are never held back. `POST /sessions/:id/join` answers `startMuted`,
and under `hosts_only` a guest's LiveKit token leaves out the microphone, so LiveKit
itself stops them unmuting.

| Method | Path                                                | Who    | Notes                                                                                                                                             |
| ------ | --------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/sessions/:id/room/mute-all`                       | Leader | Mutes every guest; `{ muted }` (audited)                                                                                                          |
| PUT    | `/sessions/:id/room/mic-policy`                     | Leader | `{ micPolicy }`; saved, and applied to everyone in the room (audited)                                                                             |
| POST   | `/sessions/:id/room/participants/:profileId/speak`  | Leader | `{ allowed }`; lets one guest use their mic under `hosts_only`, or stops them (audited)                                                           |
| POST   | `/sessions/:id/room/participants/:profileId/screen` | Leader | `{ allowed }`; lets one member or guest share their screen in a Bible study, or stops them (audited). Hosts always can; nobody else joins able to |

`room.refresh` also takes `what: "session"`, so other leaders reload the session after a
change. The column is added by `supabase/migrations/20261221001600_session_mic_policy.sql`.

### Guests (no account)

When a leader turns on `allowGuests` for a session, people can join it from its share link
with a name and an email. They never become church members; to become one they create an
account. The guest's private key comes back once and is sent as the `X-Guest-Key` header.

| Method    | Path                                                                      | Who    | Notes                                                                                                                                                                                               |
| --------- | ------------------------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST      | `/public/session-links/:token/guests`                                     | Anyone | `{ name, email }`. Returns `{ guestId, key, status, displayName }`. The same email asking again gets a new key and, behind a waiting room, waits again unless it sends the old one in `X-Guest-Key` |
| POST      | `/public/session-links/:token/guests/:guestId/join`                       | Guest  | LiveKit token once a leader lets them in, else `waiting`                                                                                                                                            |
| GET, POST | `/public/session-links/:token/guests/:guestId/messages`                   | Guest  | Room chat                                                                                                                                                                                           |
| GET       | `/public/session-links/:token/guests/:guestId/hands`                      | Guest  | Raised hands                                                                                                                                                                                        |
| GET       | `/public/session-links/:token/guests/:guestId/bible/passage?ref=`         | Guest  | Passage text, once let in                                                                                                                                                                           |
| GET       | `/public/session-links/:token/guests/:guestId/bible/translations`         | Guest  | Translations, once let in                                                                                                                                                                           |
| PUT       | `/public/session-links/:token/guests/:guestId/hand`                       | Guest  | `{ raised }`                                                                                                                                                                                        |
| GET, POST | `/public/session-links/:token/guests/:guestId/questions`                  | Guest  | The study's question box; `{ body, anonymous }`                                                                                                                                                     |
| PUT       | `/public/session-links/:token/guests/:guestId/questions/:questionId/vote` | Guest  | `{ voted }`                                                                                                                                                                                         |

In the room a guest's identity is `guest_<id>` and their name shows as "Name (guest)". The
leader routes for the waiting room, hands, mute, "let speak" and remove take a member's
profile id or a guest's `guest_<id>`. Removing someone (member or guest) takes them out of the
room; if they ask to join again they wait until a leader lets them back in.

### Question box for a study

Questions people send in for the person leading a study, kept apart from the chat. Anyone in
the session can ask (three a minute), with or without their name, and vote for questions
they also want answered. Leaders mark them answered, open them again or hide them.

| Method | Path                                       | Who          | Notes                                                      |
| ------ | ------------------------------------------ | ------------ | ---------------------------------------------------------- |
| GET    | `/sessions/:id/questions`                  | Member       | Waiting first, then by votes. Hidden ones only for leaders |
| POST   | `/sessions/:id/questions`                  | Member       | `{ body, anonymous }` (3 to 500 characters)                |
| PUT    | `/sessions/:id/questions/:questionId/vote` | Member       | `{ voted }`                                                |
| PATCH  | `/sessions/:id/questions/:questionId`      | Leader       | `{ status }`: `open`, `answered` or `hidden`               |
| DELETE | `/sessions/:id/questions/:questionId`      | Member (own) | Only while it is still waiting                             |

The tables come from `supabase/migrations/20261222000100_study_questions.sql`.

### Staff console

Emmaus staff have a role: **viewer** (reads everything), **agent** (also answers support
requests and works on errors), **admin** (also acts on churches and people, gives work to
others, runs teams and reviews applications) and **owner** (also adds, changes and removes
staff). There is always at least one owner. Suspending churches and people and reviewing
applications need an admin; deleting an account needs an owner.

Every staff route needs two-step sign-in: the Supabase access token must carry
`aal: "aal2"`, which it does once the person enters a code from their authenticator app.
Without it the API answers 403 with `error.code` `two_step_required`. Only `/platform/me`
works before that, and says `twoStepDone: false` so the console can ask for the code.

| Method              | Path                                                          | Who       | Notes                                                                                                                                            |
| ------------------- | ------------------------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET                 | `/platform/me`                                                | Staff     | Your role, title, teams and `twoStepDone` (works before two-step)                                                                                |
| GET                 | `/platform/overview`                                          | Staff     | Counts for the overview, including late background jobs                                                                                          |
| GET                 | `/platform/staff`                                             | Staff     | Everyone on the staff, with teams, open requests and `twoStepOn`                                                                                 |
| GET                 | `/platform/staff/invites`                                     | Staff     | Invitations not yet accepted or withdrawn                                                                                                        |
| POST                | `/platform/staff/invites`                                     | Owner     | `{ email, role, title?, teamIds }`; emails a link that works for 7 days and returns it once. Inviting the same email again replaces the old link |
| DELETE              | `/platform/staff/invites/:id`                                 | Owner     | Withdraw an invitation                                                                                                                           |
| POST                | `/platform/staff/:profileId/reset-two-step`                   | Owner     | Removes their authenticator app (lost phone); not your own                                                                                       |
| POST                | `/platform/staff`                                             | Owner     | `{ email, role, title?, teamIds }`; adds an existing account straight away (the console uses invitations)                                        |
| PATCH, DELETE       | `/platform/staff/:profileId`                                  | Owner     | Role, title, teams; removing puts their work back in the queue                                                                                   |
| GET                 | `/platform/teams`                                             | Staff     | With members and open requests                                                                                                                   |
| POST, PATCH, DELETE | `/platform/teams[/:id]`                                       | Admin     | Deleting keeps its requests and errors, without a team                                                                                           |
| GET                 | `/platform/support?view=&status=&priority=&q=`                | Staff     | `view`: mine, unassigned, teams, all. Urgent first                                                                                               |
| GET                 | `/platform/support/:id`                                       | Staff     | With internal notes                                                                                                                              |
| POST                | `/platform/support/:id/messages`                              | Agent     | `{ body, internal }`; a reply emails the requester and takes an unassigned request                                                               |
| PATCH               | `/platform/support/:id`                                       | Agent     | Status, priority, category, team; giving it to someone else needs an admin                                                                       |
| GET                 | `/platform/errors?status=`, `/platform/errors/:id`            | Staff     | Grouped errors from the API and browsers                                                                                                         |
| PATCH               | `/platform/errors/:id`                                        | Agent     | `{ status, assigneeId, teamId }`                                                                                                                 |
| GET                 | `/platform/churches/:id/detail`, `/platform/users/:id/detail` | Staff     | Leaders, churches and their support requests                                                                                                     |
| GET                 | `/staff-invites/:token`                                       | Anyone    | What a staff invitation is for; the email is masked                                                                                              |
| POST                | `/staff-invites/:token/accept`                                | Signed in | Joins the staff; the signed-in email must be the invited one                                                                                     |

### Help and support (anyone signed in)

| Method    | Path                            | Notes                                                                       |
| --------- | ------------------------------- | --------------------------------------------------------------------------- |
| GET, POST | `/support/tickets`              | Your requests; `{ subject, category, body, orgSlug?, page? }`, five an hour |
| GET       | `/support/tickets/:id`          | Without staff notes; marks staff replies as read                            |
| POST      | `/support/tickets/:id/messages` | `{ body }`; opens a resolved request again                                  |
| POST      | `/support/tickets/:id/resolve`  | Mark your own request as sorted                                             |
| POST      | `/public/errors`                | No sign-in. An error the browser caught; floods are dropped                 |

Unexpected server errors are recorded the same way. A new error, or one marked fixed that
comes back, emails owners, admins and the Engineering team once.
