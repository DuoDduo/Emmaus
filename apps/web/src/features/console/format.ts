import type {
  ErrorStatus,
  StaffRole,
  TicketCategory,
  TicketPriority,
  TicketStatus,
} from "@emmaus/shared";

type Tone = "neutral" | "success" | "warning" | "error" | "live";

export const when = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString() : "Never";

/** "5 min ago", "3 h ago", "2 days ago": how long since. */
export function ago(iso: string | null | undefined): string {
  if (!iso) return "never";
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

export const ROLE_LABELS: Record<StaffRole, string> = {
  owner: "Owner",
  admin: "Admin",
  agent: "Agent",
  viewer: "Viewer",
};

export const ROLE_HELP: Record<StaffRole, string> = {
  owner: "Everything, including adding and removing staff",
  admin: "Acts on churches and people, hands out work and runs teams",
  agent: "Answers support requests and works on errors",
  viewer: "Can look at everything but change nothing",
};

const RANK: Record<StaffRole, number> = { viewer: 0, agent: 1, admin: 2, owner: 3 };

export const atLeast = (role: StaffRole | undefined, minimum: StaffRole) =>
  role !== undefined && RANK[role] >= RANK[minimum];

export const STATUS_LABELS: Record<TicketStatus, string> = {
  open: "Needs a reply",
  pending: "Waiting on them",
  resolved: "Resolved",
  closed: "Closed",
};

export const STATUS_TONES: Record<TicketStatus, Tone> = {
  open: "warning",
  pending: "neutral",
  resolved: "success",
  closed: "neutral",
};

export const PRIORITY_LABELS: Record<TicketPriority, string> = {
  urgent: "Urgent",
  high: "High",
  normal: "Normal",
  low: "Low",
};

export const PRIORITY_TONES: Record<TicketPriority, Tone> = {
  urgent: "error",
  high: "warning",
  normal: "neutral",
  low: "neutral",
};

export const CATEGORY_LABELS: Record<TicketCategory, string> = {
  question: "Question",
  problem: "Something isn't working",
  account: "My account",
  church: "My church",
  billing: "Plans and payments",
  feedback: "Idea or feedback",
};

export const ERROR_LABELS: Record<ErrorStatus, string> = {
  new: "New",
  investigating: "Being looked at",
  resolved: "Fixed",
  ignored: "Ignored",
};

export const ERROR_TONES: Record<ErrorStatus, Tone> = {
  new: "error",
  investigating: "warning",
  resolved: "success",
  ignored: "neutral",
};
