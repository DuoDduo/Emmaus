/** Emmaus staff screens (GET/PATCH /platform/...). */

export type ChurchStatus = "active" | "suspended" | "deactivated" | "pending" | "declined";

export interface PlatformChurch {
  id: string;
  slug: string;
  name: string;
  status: ChurchStatus;
  createdAt: string;
  members: number;
  planId: string | null;
  /** Application details, filled in when the church applied. */
  city: string | null;
  country: string | null;
  websiteUrl: string | null;
  applicantRole: string | null;
  applicationNote: string | null;
  reviewNote: string | null;
  applicantName: string | null;
  applicantEmail: string | null;
  requestedPlan: string | null;
  contactEmail?: string | null;
  address?: string | null;
  phone?: string | null;
  denomination?: string | null;
}

export interface PlatformUser {
  id: string;
  displayName: string;
  email: string | null;
  createdAt: string | null;
  suspendedAt: string | null;
  suspendedReason: string | null;
  /** Set when the person asked for their account to be deleted. */
  deletionRequestedAt: string | null;
  churches: number;
  isPlatformAdmin: boolean;
}

export interface PlatformAuditEntry {
  id: number;
  orgId: string | null;
  actorId: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface JobStatus {
  job: string;
  lastRunAt: string | null;
  ok: boolean | null;
  result: Record<string, unknown> | null;
  error: string | null;
}

export interface PlatformHealth {
  database: boolean;
  checkedAt: string;
  emailsQueued: number;
  emailsFailed: number;
  remindersOverdue: number;
  jobs: JobStatus[];
}

/** Whether a service is set up. The API never sends the keys. */
export interface ProviderStatus {
  name: string;
  configured: boolean;
  note: string;
}
