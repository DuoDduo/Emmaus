import { z } from "zod";
import { MEMBERSHIP_STATUSES, ORG_ROLES } from "../constants";
import { DateTimeSchema, IdSchema } from "./common";
import { MyChurchSchema } from "./organization";

/** GET /me: who is signed in, and the churches they belong to. */
export const MeSchema = z.object({
  id: IdSchema,
  displayName: z.string(),
  email: z.string().nullable(),
  isPlatformAdmin: z.boolean(),
  churches: z.array(MyChurchSchema),
});

export type Me = z.infer<typeof MeSchema>;

/** A person in a church's directory. `email` is only filled in for pastors and above. */
export const MemberSchema = z.object({
  id: IdSchema,
  displayName: z.string(),
  role: z.enum(ORG_ROLES),
  status: z.enum(MEMBERSHIP_STATUSES),
  joinedAt: DateTimeSchema,
  email: z.string().nullable(),
});

export type Member = z.infer<typeof MemberSchema>;

/** Body of PATCH /me. */
export const UpdateProfileSchema = z.object({
  displayName: z.string().trim().min(1).max(60),
});

export type UpdateProfileInput = z.infer<typeof UpdateProfileSchema>;

/** Body of PATCH /orgs/:slug/members/:id (admins). */
export const UpdateRoleSchema = z.object({ role: z.enum(ORG_ROLES) });

export type UpdateRoleInput = z.infer<typeof UpdateRoleSchema>;
