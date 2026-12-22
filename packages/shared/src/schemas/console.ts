/** The staff console and in-app support. Mirrors apps/api/app/schemas/console.py. */

export type StaffRole = "owner" | "admin" | "agent" | "viewer";
export type TicketStatus = "open" | "pending" | "resolved" | "closed";
export type TicketPriority = "low" | "normal" | "high" | "urgent";
export type TicketCategory =
  "question" | "problem" | "account" | "church" | "billing" | "feedback";
export type ErrorStatus = "new" | "investigating" | "resolved" | "ignored";

export const STAFF_ROLES: StaffRole[] = ["owner", "admin", "agent", "viewer"];
export const TICKET_CATEGORIES: TicketCategory[] = [
  "question",
  "problem",
  "account",
  "church",
  "billing",
  "feedback",
];

export interface TeamRef {
  id: string;
  name: string;
}

export interface StaffMember {
  profileId: string;
  displayName: string;
  email: string | null;
  role: StaffRole;
  title: string | null;
  teams: TeamRef[];
  grantedAt: string | null;
  openTickets: number;
  /** Whether they have set up an authenticator app; null if it could not be checked. */
  twoStepOn: boolean | null;
}

/** The signed-in member of staff. */
export interface StaffMe extends StaffMember {
  /** False until they enter their two-step code in this sign-in. */
  twoStepDone: boolean;
}

export type StaffInviteState = "open" | "accepted" | "revoked" | "expired";

export interface StaffInvite {
  id: string;
  email: string;
  role: StaffRole;
  title: string | null;
  teams: TeamRef[];
  invitedByName: string | null;
  createdAt: string;
  expiresAt: string;
  state: StaffInviteState;
}

/** Returned once, when the invitation is made. */
export interface StaffInviteCreated extends StaffInvite {
  link: string;
}

/** What someone opening an invitation link sees. The email is partly hidden. */
export interface StaffInvitePreview {
  email: string;
  role: StaffRole;
  title: string | null;
  invitedByName: string | null;
  state: StaffInviteState;
}

export interface Team {
  id: string;
  name: string;
  description: string | null;
  /** Each member's profile id and name. */
  members: TeamRef[];
  openTickets: number;
}

export interface SupportMessage {
  id: string;
  authorName: string;
  fromStaff: boolean;
  internal: boolean;
  body: string;
  createdAt: string;
}

/** A request as the person who sent it sees it. */
export interface SupportTicket {
  id: string;
  number: number;
  subject: string;
  category: TicketCategory;
  status: TicketStatus;
  createdAt: string;
  updatedAt: string;
  churchName: string | null;
  unread: boolean;
  messages: SupportMessage[];
}

/** A request as staff see it. */
export interface StaffTicket {
  id: string;
  number: number;
  subject: string;
  category: TicketCategory;
  status: TicketStatus;
  priority: TicketPriority;
  requesterId: string | null;
  requesterName: string;
  requesterEmail: string | null;
  orgId: string | null;
  churchName: string | null;
  assigneeId: string | null;
  assigneeName: string | null;
  teamId: string | null;
  teamName: string | null;
  page: string | null;
  createdAt: string;
  updatedAt: string;
  lastRequesterReplyAt: string | null;
  lastStaffReplyAt: string | null;
  waitingOnStaff: boolean;
  messages: SupportMessage[];
}

export interface AppErrorEntry {
  id: string;
  source: "api" | "web";
  kind: string;
  message: string;
  location: string | null;
  detail: string | null;
  occurrences: number;
  status: ErrorStatus;
  assigneeId: string | null;
  assigneeName: string | null;
  teamId: string | null;
  teamName: string | null;
  lastChurchName: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
}

export interface ConsoleOverview {
  churchesActive: number;
  churchesPending: number;
  churchesSuspended: number;
  people: number;
  peopleNewThisWeek: number;
  peopleSuspended: number;
  ticketsOpen: number;
  ticketsUnassigned: number;
  ticketsUrgent: number;
  ticketsMine: number;
  errorsNew: number;
  errorsLastDay: number;
  jobsStale: boolean;
  deletionRequests: number;
}

export interface ChurchPerson {
  profileId: string;
  displayName: string;
  email: string | null;
  role: string;
}

export interface ChurchDetail {
  id: string;
  name: string;
  slug: string;
  status: string;
  planId: string | null;
  createdAt: string;
  members: number;
  leaders: ChurchPerson[];
  sessionsLast30Days: number;
  tickets: StaffTicket[];
}

export interface PersonDetail {
  id: string;
  displayName: string;
  email: string | null;
  createdAt: string | null;
  suspendedAt: string | null;
  suspendedReason: string | null;
  deletionRequestedAt: string | null;
  staffRole: StaffRole | null;
  churches: { orgId: string; name: string; slug: string; role: string; status: string }[];
  tickets: StaffTicket[];
}
