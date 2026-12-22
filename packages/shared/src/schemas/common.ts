import { z } from "zod";

/** A database id. */
export const IdSchema = z.string().uuid();

/** An ISO 8601 date-time with a time zone, e.g. "2026-12-20T18:00:00+01:00". */
export const DateTimeSchema = z.string().datetime({ offset: true });

/** The body every API error response has. */
export const ApiErrorSchema = z.object({
  error: z.object({
    message: z.string(),
    /** A short machine-readable reason, e.g. "two_step_required". */
    code: z.string().optional(),
    issues: z.array(z.unknown()).optional(),
  }),
});

export type ApiErrorBody = z.infer<typeof ApiErrorSchema>;
