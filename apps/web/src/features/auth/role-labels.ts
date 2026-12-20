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
  leader: "Also plans sessions, runs quizzes and records.",
  pastor: "Also sees members' emails and attendance.",
  admin: "Also invites people, sets roles, branding and settings.",
  owner: "Everything, including billing and deleting the church.",
};
