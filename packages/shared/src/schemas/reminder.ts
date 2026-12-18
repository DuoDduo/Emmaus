import { z } from "zod";
import { REMINDER_CHANNELS, REMINDER_OFFSETS_MINUTES } from "../constants";
import { DateTimeSchema, IdSchema } from "./common";

/** Body of POST /reminders. */
export const CreateReminderSchema = z.object({
  sessionId: IdSchema,
  minutesBefore: z
    .number()
    .int()
    .refine((m) => (REMINDER_OFFSETS_MINUTES as readonly number[]).includes(m), {
      message: "Choose 10 minutes, 1 hour or 1 day before",
    }),
  channel: z.enum(REMINDER_CHANNELS).default("email"),
});

export type CreateReminderInput = z.infer<typeof CreateReminderSchema>;

/** A reminder as the API returns it. */
export const ReminderSchema = z.object({
  id: IdSchema,
  sessionId: IdSchema,
  channel: z.enum(REMINDER_CHANNELS),
  remindAt: DateTimeSchema,
  sentAt: DateTimeSchema.nullable(),
});

export type Reminder = z.infer<typeof ReminderSchema>;
