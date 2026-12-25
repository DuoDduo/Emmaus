"""Values the web app, the API and the database must agree on.

The Literal types mirror the Postgres enums in supabase/migrations and the
TypeScript constants in packages/shared/src/constants.ts.
"""

from typing import Literal

# Roles inside one church, lowest to highest. A person can hold different roles
# in different churches.
OrgRole = Literal["member", "leader", "pastor", "admin", "owner"]
ORG_ROLE_RANK: dict[str, int] = {"member": 0, "leader": 1, "pastor": 2, "admin": 3, "owner": 4}

OrgStatus = Literal["active", "suspended", "deactivated", "pending", "declined"]
MembershipStatus = Literal["active", "pending", "suspended"]
GroupKind = Literal["ministry", "department", "small_group"]

SessionKind = Literal["study", "voice", "livestream"]
SessionStatus = Literal["scheduled", "live", "ended", "cancelled"]
# Who may use their microphone in a session (hosts always may):
#   open           everyone joins with the mic on and can mute or unmute
#   muted_on_join  everyone joins muted and can unmute themselves
#   hosts_only     everyone joins muted and stays muted until a host lets them speak
MicPolicy = Literal["open", "muted_on_join", "hosts_only"]
RecordingStatus = Literal["recording", "processing", "ready", "failed"]
QuizStatus = Literal["draft", "open", "closed"]
ReminderChannel = Literal["email", "push"]

# How early a member can ask to be reminded: 10 minutes, 1 hour or 1 day.
ReminderOffsetMinutes = Literal[10, 60, 1440]

ROOM_TOKEN_TTL_SECONDS = 10 * 60  # Limit reuse of stale LiveKit permissions.
PLAYBACK_URL_TTL_SECONDS = 60 * 60  # a recording link lasts 1 hour
UPLOAD_URL_TTL_SECONDS = 2 * 60 * 60  # time to upload one large file
QUIZ_ANSWER_GRACE_MS = 2_000  # extra time for network delay on quiz answers
QUIZ_MAX_POINTS = 1_000  # points for a correct, instant answer

INVITATION_TTL_DAYS = 14
# Stops one account from registering churches in bulk.
MAX_CHURCHES_PER_OWNER = 5

# Postgres error code for a unique constraint violation.
UNIQUE_VIOLATION = "23505"
