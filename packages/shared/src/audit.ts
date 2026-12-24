import type { OrgRole } from "./constants";

/**
 * The audit log in everyday words, for the website and the phone app. The API stores short
 * codes such as "session.deleted" (services/audit.py); nobody should ever see one. Add a
 * line here whenever the API records something new.
 */
const PHRASES: Record<string, string> = {
  "account.deletion_requested": "asked for their account to be deleted",
  "announcement.sent": "sent an announcement",
  "attendance.marked": "marked someone as present",
  "attendance.removed": "removed someone's attendance",
  "billing.amount_mismatch": "received a payment that did not match the price",
  "billing.checkout_started": "started paying for a plan",
  "billing.plan_changed": "changed the church's plan",
  "billing.renewal_off": "stopped the plan from renewing",
  "billing.renewal_on": "turned plan renewal back on",
  "campus.created": "added a campus",
  "campus.deleted": "deleted a campus",
  "campus.updated": "changed a campus",
  "church.applied": "applied to register the church",
  "church.closed": "closed the church",
  "church.created": "registered the church",
  "church.messages_updated": "changed the wording of the church's emails",
  "church.ownership_transferred": "made someone else the church's owner",
  "church.updated": "changed the church's details",
  "error.updated": "updated an error report",
  "group.created": "added a group",
  "group.deleted": "deleted a group",
  "group.member_added": "added someone to a group",
  "group.member_removed": "removed someone from a group",
  "group.updated": "changed a group",
  "invitation.accepted": "accepted an invitation",
  "invitation.created": "invited someone",
  "invitation.revoked": "cancelled an invitation",
  "media.deleted": "deleted a recording",
  "media.expired": "deleted an old recording at the end of its keeping time",
  "media.updated": "changed a recording's details",
  "media.uploaded": "added a recording",
  "member.approved": "let someone join the church",
  "member.declined": "turned down a request to join",
  "member.joined_by_session_link": "joined the church from a session link",
  "member.left": "left the church",
  "member.removed": "removed someone from the church",
  "member.requested": "asked to join the church",
  "member.role_changed": "changed someone's role",
  "platform.account_deleted": "deleted a person's account",
  "platform.church_active": "opened the church again",
  "platform.church_approved": "approved the church",
  "platform.church_deactivated": "closed the church",
  "platform.church_declined": "turned down the church's application",
  "platform.church_suspended": "paused the church",
  "platform.user_reactivated": "gave a person their account back",
  "platform.user_suspended": "paused a person's account",
  "room.admitted": "let someone in from the waiting room",
  "room.admitted_all": "let everyone in from the waiting room",
  "room.allowed_screen_share": "let someone share their screen",
  "room.allowed_to_speak": "let someone speak",
  "room.denied": "did not let someone into a session",
  "room.ended": "ended a live session",
  "room.message_deleted": "removed a chat message",
  "room.mic_policy.hosts_only": "set a session so only hosts can talk",
  "room.mic_policy.muted_on_join": "set a session so people join muted",
  "room.mic_policy.open": "set a session so everyone can talk",
  "room.muted": "muted someone",
  "room.muted_all": "muted everyone",
  "room.removed": "removed someone from a session",
  "room.stopped_screen_share": "stopped someone sharing their screen",
  "room.stopped_speaking": "stopped someone speaking",
  "series.created": "added a series",
  "series.deleted": "deleted a series",
  "session.completed": "marked a session as finished",
  "session.deleted": "deleted a session",
  "staff.added": "added someone to the Emmaus staff",
  "staff.invite_withdrawn": "cancelled a staff invitation",
  "staff.invited": "invited someone to the Emmaus staff",
  "staff.joined": "joined the Emmaus staff",
  "staff.removed": "removed someone from the Emmaus staff",
  "staff.two_step_reset": "reset a staff member's two-step sign-in",
  "staff.updated": "changed a staff member's role or teams",
  "support.updated": "updated a support request",
  "team.created": "added a staff team",
  "team.deleted": "deleted a staff team",
  "team.updated": "changed a staff team",
};

/** What happened, to read after a name: "deleted a session". */
export const auditPhrase = (action: string): string => PHRASES[action] ?? "made a change";

/** Who did it. The system does some things by itself, such as deleting old recordings. */
export const auditActor = (entry: { actorId: string | null; actorName: string | null }) =>
  entry.actorName ?? (entry.actorId ? "Someone" : "Emmaus");

const ROLES: Record<OrgRole, string> = {
  member: "Member",
  leader: "Leader",
  pastor: "Pastor",
  admin: "Admin",
  owner: "Owner",
};

/** The church and recording details that can change, as people know them. */
const FIELDS: Record<string, string> = {
  address: "address",
  allow_join_requests: "who can ask to join",
  brand_color: "colour",
  city: "town or city",
  contact_email: "email",
  country: "country",
  denomination: "denomination",
  description: "description",
  is_public: "public page",
  logo_url: "logo",
  name: "name",
  phone: "phone",
  published: "whether members can see it",
  series_id: "series",
  speaker: "speaker",
  tagline: "tagline",
  timezone: "time zone",
  title: "title",
  website_url: "website",
  welcome_message: "welcome message",
};

const words = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
const role = (value: unknown): string => ROLES[value as OrgRole] ?? "";

/** The useful part of what was recorded, or "". Ids and codes are left out. */
export function auditDetail({ metadata }: { metadata: Record<string, unknown> }): string {
  const from = role(metadata.from);
  const to = role(metadata.to);
  if (from && to) return `from ${from} to ${to}`;
  if (role(metadata.role)) return `as ${role(metadata.role)}`;
  const name = words(metadata.title) || words(metadata.name);
  if (name) return `“${name}”`;
  if (words(metadata.reason)) return `Reason: ${words(metadata.reason)}`;
  if (!Array.isArray(metadata.fields)) return "";
  return metadata.fields
    .map((field) => FIELDS[String(field)])
    .filter(Boolean)
    .join(", ");
}

/** Topics to filter by. Each value is the start of the codes it covers, which the API
 * looks for inside each entry's code. */
export const AUDIT_TOPICS: { value: string; label: string }[] = [
  { value: "", label: "Everything" },
  { value: "member.", label: "Members" },
  { value: "invitation.", label: "Invitations" },
  { value: "session.", label: "Sessions" },
  { value: "room.", label: "Live rooms" },
  { value: "attendance.", label: "Attendance" },
  { value: "group.", label: "Groups" },
  { value: "campus.", label: "Campuses" },
  { value: "media.", label: "Recordings" },
  { value: "series.", label: "Series" },
  { value: "announcement.", label: "Announcements" },
  { value: "church.", label: "Church details" },
  { value: "billing.", label: "Plan and payments" },
];

/** The topics Emmaus staff also need, for things that belong to no church. */
export const STAFF_AUDIT_TOPICS = [
  ...AUDIT_TOPICS,
  { value: "platform.", label: "Decisions by Emmaus" },
  { value: "staff.", label: "Emmaus staff" },
  { value: "team.", label: "Staff teams" },
  { value: "support.", label: "Support requests" },
  { value: "account.", label: "Account deletion requests" },
  { value: "error.", label: "Error reports" },
];

const TARGETS: Record<string, string> = {
  app_error: "Error report",
  campus: "Campus",
  group: "Group",
  invitation: "Invitation",
  organization: "Church",
  payment: "Payment",
  plan: "Plan",
  profile: "Person",
  recording: "Recording",
  series: "Series",
  session: "Session",
  staff_invite: "Staff invitation",
  support_ticket: "Support request",
  team: "Staff team",
};

/** What kind of thing an entry is about, or "" when that is not known. */
export const auditTarget = (type: string | null): string => TARGETS[type ?? ""] ?? "";
