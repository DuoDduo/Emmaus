/**
 * Values that the web app, the API and the database must agree on.
 * The enum lists mirror the Postgres enums in supabase/migrations.
 */

export const MEMBER_ROLES = ["member", "leader", "admin"] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];

export const SESSION_KINDS = ["study", "voice", "livestream"] as const;
export type SessionKind = (typeof SESSION_KINDS)[number];

export const SESSION_STATUSES = ["scheduled", "live", "ended", "cancelled"] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];

export const RECORDING_STATUSES = ["recording", "processing", "ready", "failed"] as const;
export type RecordingStatus = (typeof RECORDING_STATUSES)[number];

export const QUIZ_STATUSES = ["draft", "open", "closed"] as const;
export type QuizStatus = (typeof QUIZ_STATUSES)[number];

export const REMINDER_CHANNELS = ["email", "push"] as const;
export type ReminderChannel = (typeof REMINDER_CHANNELS)[number];

/** How early a member can ask to be reminded: 10 minutes, 1 hour or 1 day. */
export const REMINDER_OFFSETS_MINUTES = [10, 60, 1440] as const;

/** A LiveKit join token is valid for 2 hours. */
export const ROOM_TOKEN_TTL_SECONDS = 2 * 60 * 60;

/** A recording playback link expires after 1 hour. */
export const PLAYBACK_URL_TTL_SECONDS = 60 * 60;

/** Extra time allowed for network delay when a quiz answer arrives. */
export const QUIZ_ANSWER_GRACE_MS = 2_000;

/** Points for a correct, instant answer. Slower correct answers earn less. */
export const QUIZ_MAX_POINTS = 1_000;
