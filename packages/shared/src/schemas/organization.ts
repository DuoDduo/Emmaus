import { z } from "zod";
import { MEMBERSHIP_STATUSES, ORG_ROLES, ORG_STATUSES } from "../constants";
import { DateTimeSchema, IdSchema } from "./common";

/** What anyone may see about a church with a public page. */
export const PublicOrganizationSchema = z.object({
  id: IdSchema,
  slug: z.string(),
  name: z.string(),
  tagline: z.string().nullable(),
  description: z.string().nullable(),
  logoUrl: z.string().nullable(),
  brandColor: z.string().nullable(),
  allowJoinRequests: z.boolean(),
});

export type PublicOrganization = z.infer<typeof PublicOrganizationSchema>;

/** GET /public/orgs?q=: a church found by name, with where it is. */
export const ChurchSearchResultSchema = PublicOrganizationSchema.extend({
  city: z.string().nullable().optional(),
  country: z.string().nullable().optional(),
  denomination: z.string().nullable().optional(),
});

export type ChurchSearchResult = z.infer<typeof ChurchSearchResultSchema>;

/** A church as its members see it. */
export const OrganizationSchema = PublicOrganizationSchema.extend({
  welcomeMessage: z.string().nullable(),
  timezone: z.string(),
  country: z.string().nullable(),
  websiteUrl: z.string().nullable(),
  contactEmail: z.string().nullable(),
  /** Where and how to reach the church. Optional; older rows may not have them. */
  city: z.string().nullable().optional(),
  address: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  denomination: z.string().nullable().optional(),
  status: z.enum(ORG_STATUSES),
  isPublic: z.boolean(),
  createdAt: DateTimeSchema,
});

export type Organization = z.infer<typeof OrganizationSchema>;

/** GET /orgs/:slug: the church plus the caller's role in it. */
export const OrganizationViewSchema = OrganizationSchema.extend({ myRole: z.enum(ORG_ROLES) });

export type OrganizationView = z.infer<typeof OrganizationViewSchema>;

/** Body of POST /orgs: applying to bring a church to Emmaus. Staff review it. */
export interface CreateOrganizationInput {
  name: string;
  slug: string;
  timezone: string;
  country?: string;
  city: string;
  /** What the applicant does at the church, e.g. "Senior pastor". */
  applicantRole: string;
  websiteUrl?: string;
  applicationNote?: string;
  description?: string;
  contactEmail?: string;
  /** Street address where the church meets. */
  address?: string;
  phone?: string;
  denomination?: string;
  /** The plan they would like. Every church starts on Free and upgrades. */
  planId?: string;
}

/** Body of PATCH /orgs/:slug (admins). Only the fields sent change. */
export type UpdateOrganizationInput = Partial<{
  name: string;
  timezone: string;
  isPublic: boolean;
  allowJoinRequests: boolean;
  /** Optional details: send null to clear one. */
  tagline: string | null;
  description: string | null;
  welcomeMessage: string | null;
  logoUrl: string | null;
  brandColor: string | null;
  country: string | null;
  websiteUrl: string | null;
  contactEmail: string | null;
  city: string | null;
  address: string | null;
  phone: string | null;
  denomination: string | null;
}>;

export interface SlugCheck {
  slug: string;
  available: boolean;
  reason: string | null;
}

/** One of the caller's churches, for the church switcher. */
export const MyChurchSchema = z.object({
  id: IdSchema,
  slug: z.string(),
  name: z.string(),
  logoUrl: z.string().nullable(),
  brandColor: z.string().nullable(),
  role: z.enum(ORG_ROLES),
  status: z.enum(MEMBERSHIP_STATUSES),
  /** The church's own status: owners also see their pending or declined applications. */
  churchStatus: z.enum(ORG_STATUSES).default("active"),
  reviewNote: z.string().nullable().optional(),
});

export type MyChurch = z.infer<typeof MyChurchSchema>;

export interface OnboardingStep {
  key: string;
  title: string;
  description: string;
  done: boolean;
  /** Path inside the church app, e.g. "admin/branding". */
  href: string;
}

export interface Onboarding {
  steps: OnboardingStep[];
  completed: number;
  total: number;
}

export interface AuditEntry {
  id: number;
  action: string;
  actorId: string | null;
  actorName: string | null;
  targetType: string | null;
  targetId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}
