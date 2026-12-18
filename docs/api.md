# API reference

Base URL: `http://localhost:4000` locally. All bodies are JSON.

The API is built with FastAPI, so interactive docs are always up to date at
<http://localhost:4000/docs>.

## Authentication

Every endpoint except `/health` and `/webhooks/*` needs the member's Supabase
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

| Status | Meaning |
| --- | --- |
| 401 | Not signed in, or the sign-in expired |
| 403 | Signed in, but the role is not allowed |
| 404 | Not found |
| 409 | Not possible right now (already answered, time is up, not live...) |
| 422 | The request did not pass validation; `issues` lists the fields |
| 500 | Something went wrong on our side (details are logged, not returned) |

## Endpoints

Request and response shapes are Pydantic models in
[`apps/api/app/schemas`](../apps/api/app/schemas), mirrored for the web app as Zod
schemas in [`packages/shared/src/schemas`](../packages/shared/src/schemas).

### Health

| Method | Path | Who | Returns |
| --- | --- | --- | --- |
| GET | `/health` | Anyone | `{ status, time }` |

### Profile and members

| Method | Path | Who | Body | Returns |
| --- | --- | --- | --- | --- |
| GET | `/me` | Member | | `{ id, role, displayName }` |
| PATCH | `/me` | Member | `{ displayName }` | `{ id, role, displayName }` |
| GET | `/members` | Admin | | `Member[]` (alphabetical) |
| PATCH | `/members/:id` | Admin (not their own) | `{ role }` | `Member` |

### Sessions

| Method | Path | Who | Body / query | Returns |
| --- | --- | --- | --- | --- |
| GET | `/sessions` | Member | `?from&to` (ISO dates, optional) | `Session[]` |
| POST | `/sessions` | Leader | `CreateSessionSchema` | `Session` (201) |
| GET | `/sessions/:id` | Member | | `Session` |
| POST | `/sessions/:id/cancel` | Leader | | 204 (only before it starts) |
| POST | `/sessions/:id/join` | Member | | `{ token, url }` for LiveKit. A leader joining makes it live |

### Quizzes

| Method | Path | Who | Body | Returns |
| --- | --- | --- | --- | --- |
| GET | `/quizzes?sessionId=` | Leader | | `QuizDetail[]` (questions with answers) |
| POST | `/quizzes` | Leader | `CreateQuizSchema` | `{ id, title, status }` (201) |
| POST | `/quizzes/questions/:id/open` | Leader | | `PublicQuestion` (no answer) |
| POST | `/quizzes/questions/:id/answers` | Member | `{ choiceIndex }` | `{ accepted: true }` (201) |
| POST | `/quizzes/:id/close` | Leader | | 204 |
| GET | `/quizzes/:id/results` | Member (after close) | | `LeaderboardEntry[]` (top 10) |

### Recordings

| Method | Path | Who | Body | Returns |
| --- | --- | --- | --- | --- |
| GET | `/recordings?sessionId=` | Member | | `Recording[]` (members see only ready ones) |
| POST | `/recordings` | Leader | `{ sessionId }` | `Recording` (201); 503 if R2 is not set up |
| POST | `/recordings/:id/stop` | Leader | | 204 |
| GET | `/recordings/:id/playback` | Member | | `{ url, expiresAt }` (1 hour) |

### Reminders

| Method | Path | Who | Body | Returns |
| --- | --- | --- | --- | --- |
| GET | `/reminders` | Member | | Their unsent `Reminder[]` |
| POST | `/reminders` | Member | `{ sessionId, minutesBefore: 10 \| 60 \| 1440, channel }` | `Reminder` (201) |
| DELETE | `/reminders/:id` | Member (own) | | 204 |

### Webhooks

| Method | Path | Who | Notes |
| --- | --- | --- | --- |
| POST | `/webhooks/livekit` | LiveKit only | Checked with LiveKit's signature. Handles `room_started`, `room_finished`, `egress_ended` |

## Room messages

Sent between browsers over LiveKit's data channel, defined in
[`packages/shared/src/realtime.ts`](../packages/shared/src/realtime.ts).
Each is checked with Zod when it arrives; anything invalid is ignored.

| Type | Sent by | Fields | Effect |
| --- | --- | --- | --- |
| `bible.goto` | Leader | `reference` | Everyone's Bible panel moves to the passage |
| `bible.highlight` | Leader | `reference`, `verses` | Highlights verses |
| `hand.raise` | Anyone | `raised` | Shows a raised hand |
| `reaction` | Anyone | `emoji` (🙏 ❤️ 🙌 👍 🔥) | Shows a reaction |
| `quiz.question` | Leader | `questionId`, `prompt`, `options`, `timeLimitSeconds` | Opens a question for everyone (never includes the answer) |
| `quiz.results` | Leader | `quizId` | Shows the results board |
| `recording.state` | Leader | `recording` | Shows or hides the recording indicator |
