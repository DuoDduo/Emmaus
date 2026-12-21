import { z } from "zod";
import { MIC_POLICIES, SESSION_KINDS, SESSION_STATUSES } from "../constants";
import { DateTimeSchema, IdSchema } from "./common";
import type { PublicOrganization } from "./organization";

/** A session as the API returns it. */
export const SessionSchema = z.object({
  id: IdSchema,
  groupId: IdSchema.nullable(),
  hostId: IdSchema,
  title: z.string(),
  description: z.string().nullable().optional(),
  kind: z.enum(SESSION_KINDS),
  status: z.enum(SESSION_STATUSES),
  startsAt: DateTimeSchema,
  endsAt: DateTimeSchema.nullable(),
  passage: z.string().nullable(),
  waitingRoom: z.boolean(),
  /** Places available; null means no limit. */
  capacity: z.number().int().nullable().optional(),
  /** Shared by the weekly copies of one session. */
  recurrenceId: IdSchema.nullable().optional(),
  /** Who may use their microphone (hosts always may). */
  micPolicy: z.enum(MIC_POLICIES).default("open"),
  /** When it went live, and the name of the leader who started it (if a leader did). */
  startedAt: DateTimeSchema.nullable().optional(),
  startedByName: z.string().nullable().optional(),
});

export type Session = z.infer<typeof SessionSchema>;

/** Body of POST /sessions (leaders only). */
export const CreateSessionSchema = z
  .object({
    title: z.string().trim().min(3).max(120),
    description: z.string().trim().max(2000).optional(),
    kind: z.enum(SESSION_KINDS).default("study"),
    groupId: IdSchema.nullable().default(null),
    startsAt: DateTimeSchema,
    endsAt: DateTimeSchema.optional(),
    passage: z.string().trim().max(60).optional(),
    waitingRoom: z.boolean().default(true),
    capacity: z.number().int().min(1).max(100000).optional(),
    micPolicy: z.enum(MIC_POLICIES).default("open"),
    /** Extra weekly copies after the first (0 to 26). */
    repeatWeekly: z.number().int().min(0).max(26).optional(),
  })
  .refine((s) => !s.endsAt || new Date(s.endsAt) > new Date(s.startsAt), {
    message: "The end time must be after the start time",
    path: ["endsAt"],
  });

export type CreateSessionInput = z.infer<typeof CreateSessionSchema>;

/** Body of PATCH /sessions/:id (leaders). Only the fields sent change. */
export interface UpdateSessionInput {
  title?: string;
  description?: string;
  startsAt?: string;
  endsAt?: string;
  passage?: string;
  waitingRoom?: boolean;
  micPolicy?: (typeof MIC_POLICIES)[number];
}

/** GET/PUT/DELETE /sessions/:id/registration. */
export interface RegistrationStatus {
  capacity: number | null;
  registeredCount: number;
  registered: boolean;
  full: boolean;
}

/** GET /sessions/:id/registrations (leaders). */
export interface Registrant {
  profileId: string;
  displayName: string;
  registeredAt: string;
}

/** Query of GET /sessions. Both ends are optional; the default is "from now". */
export const SessionRangeQuerySchema = z.object({
  from: DateTimeSchema.optional(),
  to: DateTimeSchema.optional(),
});

export type SessionRangeQuery = z.infer<typeof SessionRangeQuerySchema>;

/** Response of POST /sessions/:id/join: what the browser needs to enter the room. */
export const JoinTokenSchema = z.object({
  token: z.string(),
  url: z.string().url(),
});

export type JoinToken = z.infer<typeof JoinTokenSchema>;

/** GET /sessions/:id/share-link (leaders): the link to send around. */
export interface SessionShareLink {
  url: string;
  token: string;
}

/** GET /public/session-links/:token: what a share link shows before signing in. */
export interface SessionLinkPreview {
  church: PublicOrganization;
  session: Pick<Session, "id" | "title" | "kind" | "status" | "startsAt" | "endsAt" | "passage">;
}

/** POST /session-links/:token/accept: where the person is now. `registered` is false
 * only when the session was full; they are in the church either way. */
export interface SessionLinkAccepted {
  slug: string;
  sessionId: string;
  sessionStatus: Session["status"];
  startsAt: string;
  joinedChurch: boolean;
  registered: boolean;
  full: boolean;
}
