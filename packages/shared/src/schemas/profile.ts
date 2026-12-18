import { z } from "zod";
import { MEMBER_ROLES } from "../constants";
import { DateTimeSchema, IdSchema } from "./common";

/** The signed-in member, as GET /me returns them. */
export const MeSchema = z.object({
  id: IdSchema,
  role: z.enum(MEMBER_ROLES),
  displayName: z.string(),
});

export type Me = z.infer<typeof MeSchema>;

/** A member on the admin's members screen (GET /members). */
export const MemberSchema = MeSchema.extend({ createdAt: DateTimeSchema });

export type Member = z.infer<typeof MemberSchema>;

/** Body of PATCH /me. */
export const UpdateProfileSchema = z.object({
  displayName: z.string().trim().min(1).max(60),
});

export type UpdateProfileInput = z.infer<typeof UpdateProfileSchema>;

/** Body of PATCH /members/:id (admins only). */
export const UpdateRoleSchema = z.object({ role: z.enum(MEMBER_ROLES) });

export type UpdateRoleInput = z.infer<typeof UpdateRoleSchema>;
