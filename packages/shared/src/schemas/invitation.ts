import type { PublicOrganization } from "./organization";

/** Owners are never invited; ownership is transferred. */
export const INVITABLE_ROLES = ["member", "leader", "pastor", "admin"] as const;
export type InvitableRole = (typeof INVITABLE_ROLES)[number];

export type InvitationState = "open" | "accepted" | "revoked" | "expired";

export interface CreateInvitationInput {
  email: string;
  role: InvitableRole;
}

export interface Invitation {
  id: string;
  email: string;
  role: InvitableRole;
  state: InvitationState;
  createdAt: string;
  expiresAt: string;
}

/** Returned once, when the invitation is made: the link to send. */
export interface InvitationCreated extends Invitation {
  link: string;
  /** True when Emmaus also emailed the link to the invited person. */
  emailed?: boolean;
}

/** GET /invitations/:token, before accepting. The email is masked. */
export interface InvitationPreview {
  church: PublicOrganization;
  role: InvitableRole;
  email: string;
  state: InvitationState;
}
