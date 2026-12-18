import { z } from "zod";
import { RECORDING_STATUSES } from "../constants";
import { DateTimeSchema, IdSchema } from "./common";

/** A recording as the API returns it. The file itself is fetched via a playback link. */
export const RecordingSchema = z.object({
  id: IdSchema,
  sessionId: IdSchema,
  sessionTitle: z.string(),
  status: z.enum(RECORDING_STATUSES),
  durationSeconds: z.number().int().nullable(),
  startedAt: DateTimeSchema,
  endedAt: DateTimeSchema.nullable(),
});

export type Recording = z.infer<typeof RecordingSchema>;

/** Body of POST /recordings (leaders only): start recording a live session. */
export const StartRecordingSchema = z.object({
  sessionId: IdSchema,
});

export type StartRecordingInput = z.infer<typeof StartRecordingSchema>;

/** Response of GET /recordings/:id/playback. */
export const PlaybackLinkSchema = z.object({
  url: z.string().url(),
  expiresAt: DateTimeSchema,
});

export type PlaybackLink = z.infer<typeof PlaybackLinkSchema>;
