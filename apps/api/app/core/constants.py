"""Values the web app, the API and the database must agree on.

The Literal types mirror the Postgres enums in supabase/migrations and the
TypeScript constants in packages/shared/src/constants.ts.
"""

from typing import Literal

MemberRole = Literal["member", "leader", "admin"]
SessionKind = Literal["study", "voice", "livestream"]
SessionStatus = Literal["scheduled", "live", "ended", "cancelled"]
RecordingStatus = Literal["recording", "processing", "ready", "failed"]
QuizStatus = Literal["draft", "open", "closed"]
ReminderChannel = Literal["email", "push"]

# How early a member can ask to be reminded: 10 minutes, 1 hour or 1 day.
ReminderOffsetMinutes = Literal[10, 60, 1440]

ROOM_TOKEN_TTL_SECONDS = 2 * 60 * 60  # a LiveKit join token lasts 2 hours
PLAYBACK_URL_TTL_SECONDS = 60 * 60  # a recording link lasts 1 hour
QUIZ_ANSWER_GRACE_MS = 2_000  # extra time for network delay on quiz answers
QUIZ_MAX_POINTS = 1_000  # points for a correct, instant answer

# Postgres error code for a unique constraint violation.
UNIQUE_VIOLATION = "23505"
