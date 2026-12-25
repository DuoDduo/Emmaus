# Database

Postgres on Supabase. The schema is in
[`supabase/migrations`](../supabase/migrations): one file for tables, one for
security rules. Never edit a migration that has run in production; add a new one.

## Conventions

- Table and column names are `snake_case`; tables are plural.
- Every key is a `uuid`. Times are `timestamptz`, stored in UTC.
- Rules that must always hold are written as constraints in the database,
  not only in code (for example, a recording cannot have a negative length).
- The API turns rows into camelCase JSON (`starts_at` becomes `startsAt`).

## Entity relationship diagram

```mermaid
erDiagram
    profiles ||--o{ groups : "leads"
    profiles ||--o{ group_members : "belongs to"
    groups ||--o{ group_members : "has"
    groups ||--o{ sessions : "holds"
    profiles ||--o{ sessions : "hosts"
    sessions ||--o{ attendance : "records"
    profiles ||--o{ attendance : "attends"
    sessions ||--o{ recordings : "is saved as"
    recordings ||--o{ recording_chapters : "has"
    sessions ||--o{ quizzes : "runs"
    quizzes ||--|{ quiz_questions : "contains"
    quiz_questions ||--o{ quiz_answers : "receives"
    profiles ||--o{ quiz_answers : "gives"
    sessions ||--o{ reminders : "has"
    profiles ||--o{ reminders : "asks for"

    profiles {
        uuid id PK "same id as auth.users"
        text display_name
        member_role role "member | leader | admin"
        text avatar_url
        timestamptz created_at
    }
    groups {
        uuid id PK
        text name
        text description
        uuid leader_id FK
        timestamptz created_at
    }
    group_members {
        uuid group_id PK, FK
        uuid profile_id PK, FK
        timestamptz joined_at
    }
    sessions {
        uuid id PK
        uuid group_id FK "null = whole church"
        uuid host_id FK
        text title
        session_kind kind "study | voice | livestream"
        session_status status "scheduled | live | ended | cancelled"
        timestamptz starts_at
        timestamptz ends_at
        text passage
        text room_name UK "private LiveKit room"
        boolean waiting_room
    }
    attendance {
        uuid session_id PK, FK
        uuid profile_id PK, FK
        timestamptz joined_at
        timestamptz left_at
    }
    recordings {
        uuid id PK
        uuid session_id FK
        text egress_id UK
        recording_status status "recording | processing | ready | failed"
        text storage_key "R2 object key"
        int duration_seconds
        bigint size_bytes
        uuid started_by FK
        timestamptz started_at
        timestamptz ended_at
    }
    recording_chapters {
        uuid id PK
        uuid recording_id FK
        text title
        int start_seconds
    }
    quizzes {
        uuid id PK
        uuid session_id FK
        text title
        quiz_status status "draft | open | closed"
        uuid created_by FK
    }
    quiz_questions {
        uuid id PK
        uuid quiz_id FK
        smallint position
        text prompt
        jsonb options "2 to 6 strings"
        smallint correct_index "hidden from members"
        smallint time_limit_seconds "5 to 120"
        timestamptz opened_at
    }
    quiz_answers {
        uuid id PK
        uuid question_id FK
        uuid profile_id FK
        smallint choice_index
        boolean is_correct
        int points "0 to 1000"
        timestamptz answered_at
    }
    reminders {
        uuid id PK
        uuid session_id FK
        uuid profile_id FK
        reminder_channel channel "email | push"
        timestamptz remind_at
        timestamptz sent_at
    }
```

## Tables

| Table                | Purpose                                                    | Notable rules                                                |
| -------------------- | ---------------------------------------------------------- | ------------------------------------------------------------ |
| `profiles`           | One row per member, created automatically on first sign-in | Members can change their name and photo, never their role    |
| `groups`             | Bible study groups                                         |                                                              |
| `group_members`      | Who is in which group                                      | One row per member per group                                 |
| `sessions`           | Studies, voice rooms and livestreams                       | End must be after start; `room_name` is unique and private   |
| `attendance`         | Who joined a session                                       | One row per member per session                               |
| `recordings`         | Saved meetings                                             | Only one active recording per session (partial unique index) |
| `recording_chapters` | Chapter markers in a recording                             | One chapter per start time                                   |
| `quizzes`            | A quiz run in a session                                    |                                                              |
| `quiz_questions`     | Questions and the correct answer                           | `correct_index` must point at a real option                  |
| `quiz_answers`       | Members' answers, scored by the API                        | One answer per member per question                           |
| `reminders`          | "Remind me" requests                                       | One per member, session and channel                          |

### Added for the enterprise platform (migrations `20261221000000` to `20261221000600`)

Every church table carries `org_id`; the API filters on it in every query.

| Table or change                                                                                                              | Purpose                                                | Notable rules                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `notifications`                                                                                                              | In-app notices per person per church                   | Members read their own (RLS)                                                                      |
| `notification_preferences`                                                                                                   | Email reminders and announcements on or off            | One row per person per church                                                                     |
| `email_outbox`                                                                                                               | Emails waiting to send; the queue for the email job    | Unique `idempotency_key`; retries with backoff, 5 attempts                                        |
| `reminders.minutes_before`, `cancelled_at`                                                                                   | Reminders move and cancel with their session           | Due index skips sent and cancelled ones                                                           |
| `bible_passages`                                                                                                             | Cached API.Bible passages (24 hours)                   | API only                                                                                          |
| `room_admissions`                                                                                                            | Waiting room: waiting, admitted, denied, removed       | One row per person per session                                                                    |
| `room_messages`                                                                                                              | Saved room chat                                        | 1 to 500 characters; leaders can remove                                                           |
| `hand_raises`                                                                                                                | The raised-hand queue                                  | One row per person per session                                                                    |
| `attendance.source`, `duration_seconds`, `marked_by`, `note`                                                                 | Online (LiveKit) or marked by a leader                 | Manual marks are audited                                                                          |
| `attendance.last_joined_at`, `visits`; `session_guests.joined_at`, `left_at`, `last_joined_at`, `duration_seconds`, `visits` | Time in the room across visits, for members and guests | `last_joined_at` is set only while someone is in the room; the session ending closes everyone out |
| `group_members.role`                                                                                                         | Member or leader of a group                            |                                                                                                   |
| `profiles.suspended_at`, `suspended_reason`                                                                                  | Platform staff suspend an account                      | The API refuses suspended accounts                                                                |
| `job_runs`                                                                                                                   | Each background job run and its result                 | For the platform health page                                                                      |
| `payment_checkouts`                                                                                                          | One row per payment attempt                            | Unique `reference`; `paid` only after the provider confirms                                       |

`billing_events` (from the multi-church migration) stores each payment webhook once:
`unique (provider, provider_event_id)`.

## Indexes

| Index                                                | Why                                          |
| ---------------------------------------------------- | -------------------------------------------- |
| `sessions (starts_at)`                               | The schedule is always sorted by start time  |
| `sessions (group_id)`                                | Showing a group's sessions                   |
| `recordings (session_id)`                            | Recordings of a session                      |
| `recordings (session_id) where status = 'recording'` | Unique: stops two recordings running at once |
| `quizzes (session_id)`                               | Quizzes of a session                         |
| `reminders (remind_at) where sent_at is null`        | The reminder job's only query                |

## Security (row-level security)

The API uses the service role and checks permissions in code. Since
`20261224000200_api_only_reads.sql`, people using the public key have no access to any
table. The rules below stay on as a second lock, in case a table is ever opened again.

| Table                                 | Members can read                       | Members can write              |
| ------------------------------------- | -------------------------------------- | ------------------------------ |
| `profiles`                            | Everyone's name and photo              | Their own name and photo       |
| `groups`, `group_members`, `sessions` | All                                    | Nothing (API only)             |
| `recordings`                          | Only `ready` ones (leaders: all)       | Nothing                        |
| `recording_chapters`                  | All                                    | Nothing                        |
| `attendance`                          | Their own (leaders: all)               | Nothing                        |
| `quizzes`                             | Not drafts (leaders: all)              | Nothing                        |
| `quiz_questions`                      | All columns **except** `correct_index` | Nothing                        |
| `quiz_answers`                        | Their own (leaders: all)               | Nothing (API scores and saves) |
| `reminders`                           | Their own                              | Their own                      |

## Local data

`pnpm db:reset` rebuilds the database and loads [`supabase/seed.sql`](../supabase/seed.sql):
one leader (`leader@emmaus.test`), one group and three upcoming sessions.

### Added after the enterprise phases (`20261221000700` to `20261221001000`)

| Table or change                                        | Purpose                                                                                                  | Notable rules                                                                                                                                                      |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `media_series`                                         | Named series in the library                                                                              | Unique title per church (any case)                                                                                                                                 |
| `recordings` + title, speaker, series, published       | Recorded or uploaded                                                                                     | Published, ready only                                                                                                                                              |
| `bible_notes`                                          | Personal notes and bookmarks                                                                             | Readable only by their writer                                                                                                                                      |
| `sessions.capacity`, `recurrence_id`                   | Places, and weekly series                                                                                |                                                                                                                                                                    |
| `sessions.share_token`                                 | The secret part of a session's share link                                                                | Unique; one per session, shown to leaders only by the API                                                                                                          |
| `sessions.mic_policy`                                  | Who may use their microphone: `open`, `muted_on_join` or `hosts_only`                                    | Hosts are never held back                                                                                                                                          |
| `sessions.started_by`, `started_by_name`, `started_at` | Who opened a live session first, and when                                                                | Set once, when it goes live; shown on schedule cards                                                                                                               |
| `sessions.members_wait`                                | A leader lets each member in too. Off by default: active members go straight in once the session is live | Guests are not affected                                                                                                                                            |
| `sessions.allow_guests`, `session_guests`              | Guests: people who join one session from its share link with a name and email, no account                | Never members; the API keeps only a hash of each guest's key; same waiting room, chat (`room_messages.guest_id`, `guest_name`) and raised hands (`hand_raised_at`) |
| `session_registrations`                                | Who said they are coming                                                                                 | One per person per session                                                                                                                                         |
| `profiles.deletion_requested_at`                       | Account deletion requests                                                                                | Staff delete from `/platform`                                                                                                                                      |

### Church applications (`20261221001100`)

`org_status` gains `pending` and `declined`. `organizations` gains `city`,
`applicant_role`, `application_note`, `review_note`, `reviewed_at` and `reviewed_by`.

### Plan choice and recording retention (`20261221001200`)

The Free plan gains recording, 5 GB of storage and `recording_retention_days: 7`. A plan
without that key keeps library items until a leader deletes them. `organizations` gains
`requested_plan`, the plan chosen when applying (every church starts on Free).

### Yearly billing and plan sizes (`20261224000400`)

Adds `billing_period`, sets the first naira prices, and resizes the plans: Free 200 members and
2 GB, Growth 500 and 25 GB, Church 2,000 and 100 GB, Enterprise any number and 500 GB. An hour of
recorded video takes about 0.55 GB, and an hour of sound about 0.03 GB.

### Question box (`20261222000100`)

| Table                    | What it holds                    | Notes                                                                                                                                        |
| ------------------------ | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `session_questions`      | Questions sent in for a study    | `profile_id` or `guest_id`; `author_name` is empty when asked without a name; `status` is `open`, `answered` or `hidden`; `votes` is a count |
| `session_question_votes` | One vote per person per question | `voter` is a profile id or `guest_<id>`                                                                                                      |

Row-level security is on with no policies, so only the API reads and writes them.

### Staff console (`20261222000200`)

| Table                                       | What it holds                                 | Notes                                                               |
| ------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------- |
| `platform_admins.role`, `title`, `added_by` | Each staff member's role                      | `owner`, `admin`, `agent` or `viewer`; existing staff became owners |
| `staff_teams`, `staff_team_members`         | Teams and who is on them                      | Starts with Support, Church success, Billing and Engineering        |
| `staff_invites`                             | Email invitations to join the staff           | Only a hash of each link is kept; links work for 7 days             |
| `support_tickets`                           | Requests from members, leaders and applicants | Numbered from 1001; status, priority, category, assignee, team      |
| `support_messages`                          | The conversation                              | `internal` notes are never shown to the requester                   |
| `app_errors`                                | Unexpected errors, grouped by a fingerprint   | Count, first and last seen, status, assignee, team                  |

Row-level security is on with no policies, so only the API reads and writes them.
