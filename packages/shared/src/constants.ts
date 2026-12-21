/**
 * Values that the web app, the API and the database must agree on.
 * The enum lists mirror the Postgres enums in supabase/migrations.
 */

/** Roles inside one church, lowest to highest. Roles are per church, not global. */
export const ORG_ROLES = ["member", "leader", "pastor", "admin", "owner"] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

/** True if `role` is `minimum` or higher. Mirrors apps/api/app/core/permissions.py. */
export function hasRole(role: OrgRole, minimum: OrgRole): boolean {
  return ORG_ROLES.indexOf(role) >= ORG_ROLES.indexOf(minimum);
}

export const MEMBERSHIP_STATUSES = ["active", "pending", "suspended"] as const;
export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];

export const ORG_STATUSES = [
  "active",
  "suspended",
  "deactivated",
  /** Applied, waiting for Emmaus staff to review. */
  "pending",
  /** Application turned down; the reason is in reviewNote. */
  "declined",
] as const;
export type OrgStatus = (typeof ORG_STATUSES)[number];

/** A church address: /c/{slug}. Must match the database check. */
export const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;

export const SESSION_KINDS = ["study", "voice", "livestream"] as const;
export type SessionKind = (typeof SESSION_KINDS)[number];

/** Who may use their microphone in a session. Hosts (every leader of the church and the
 * session's host) always may. */
export const MIC_POLICIES = ["open", "muted_on_join", "hosts_only"] as const;
export type MicPolicy = (typeof MIC_POLICIES)[number];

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
