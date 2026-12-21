import { z } from "zod";
import { RECORDING_STATUSES } from "../constants";
import { DateTimeSchema, IdSchema } from "./common";

/** File types the library accepts: ones a browser can play inline. */
export const UPLOAD_TYPES = [
  "video/mp4",
  "video/webm",
  "audio/mpeg",
  "audio/mp4",
  "audio/webm",
] as const;
export const MAX_UPLOAD_BYTES = 5 * 1024 ** 3;

export const ChapterSchema = z.object({
  id: IdSchema,
  title: z.string(),
  startSeconds: z.number().int(),
});

export type Chapter = z.infer<typeof ChapterSchema>;

/** A library item: a recorded session or an uploaded file. Played via a playback link. */
export const RecordingSchema = z.object({
  id: IdSchema,
  sessionId: IdSchema.nullable(),
  sessionTitle: z.string().nullable(),
  title: z.string(),
  description: z.string().nullable(),
  speaker: z.string().nullable(),
  seriesId: IdSchema.nullable(),
  seriesTitle: z.string().nullable(),
  published: z.boolean(),
  source: z.enum(["live", "upload"]),
  contentType: z.string().nullable(),
  status: z.enum(RECORDING_STATUSES),
  durationSeconds: z.number().int().nullable(),
  sizeBytes: z.number().int().nullable(),
  startedAt: DateTimeSchema,
  endedAt: DateTimeSchema.nullable(),
  /** On plans that keep items for a limited time: deleted automatically after this. */
  expiresAt: DateTimeSchema.nullable().default(null),
});

export type Recording = z.infer<typeof RecordingSchema>;

export const RecordingDetailSchema = RecordingSchema.extend({
  chapters: z.array(ChapterSchema),
});

export type RecordingDetail = z.infer<typeof RecordingDetailSchema>;

/** Body of POST /recordings (leaders only): start recording a live session. */
export const StartRecordingSchema = z.object({
  sessionId: IdSchema,
});

export type StartRecordingInput = z.infer<typeof StartRecordingSchema>;

/** Body of PATCH /recordings/:id. seriesId null takes it out of its series. */
export const UpdateRecordingSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  speaker: z.string().trim().max(120).nullable().optional(),
  seriesId: IdSchema.nullable().optional(),
  published: z.boolean().optional(),
});

export type UpdateRecordingInput = z.infer<typeof UpdateRecordingSchema>;

/** Body of POST /recordings/uploads. */
export const StartUploadSchema = z.object({
  title: z.string().trim().min(1).max(160),
  fileName: z.string().min(1).max(200),
  contentType: z.enum(UPLOAD_TYPES),
  sizeBytes: z.number().int().positive().max(MAX_UPLOAD_BYTES),
  speaker: z.string().trim().max(120).optional(),
  description: z.string().trim().max(2000).optional(),
  seriesId: IdSchema.optional(),
  published: z.boolean().optional(),
});

export type StartUploadInput = z.infer<typeof StartUploadSchema>;

export const UploadTicketSchema = z.object({
  recording: RecordingSchema,
  uploadUrl: z.string().url(),
  expiresAt: DateTimeSchema,
});

export type UploadTicket = z.infer<typeof UploadTicketSchema>;

export const SeriesSchema = z.object({
  id: IdSchema,
  title: z.string(),
  description: z.string().nullable(),
  itemCount: z.number().int(),
});

export type Series = z.infer<typeof SeriesSchema>;

/** Response of GET /recordings/:id/playback. */
export const PlaybackLinkSchema = z.object({
  url: z.string().url(),
  expiresAt: DateTimeSchema,
});

export type PlaybackLink = z.infer<typeof PlaybackLinkSchema>;
