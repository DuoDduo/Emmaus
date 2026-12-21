import type { OrgRole } from "@emmaus/shared";

/** How each church role is named on screen. */
export const ROLE_LABELS: Record<OrgRole, string> = {
  member: "Member",
  leader: "Leader",
  pastor: "Pastor",
  admin: "Admin",
  owner: "Owner",
};

/** One line on what each role can do, for role pickers. */
export const ROLE_DESCRIPTIONS: Record<OrgRole, string> = {
  member: "Joins sessions, answers quizzes, watches recordings.",
  leader: "Also plans sessions, records, sends announcements and approves join requests.",
  pastor: "Also invites people, sets member and leader roles, branding and settings.",
  admin: "Also makes pastors, manages campuses and sees the audit log.",
  owner: "Everything, including billing and deleting the church.",
};
