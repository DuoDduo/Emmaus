import { z } from "zod";
import { IdSchema } from "./schemas/common";

/**
 * Messages sent between people in a room over LiveKit data channels.
 * Every message is validated on arrival, so a bad message is dropped
 * instead of breaking the room.
 */
export const RealtimeMessageSchema = z.discriminatedUnion("type", [
  // The leader moves everyone's Bible panel to a passage.
  z.object({ type: z.literal("bible.goto"), reference: z.string().max(60) }),
  // The leader stops showing the passage: it leaves everyone's screen.
  z.object({ type: z.literal("bible.clear") }),
  // A member's panel now shows that passage. The leader counts these to know it arrived.
  z.object({ type: z.literal("bible.seen"), reference: z.string().max(60) }),
  // The leader highlights verses in the current passage.
  z.object({
    type: z.literal("bible.highlight"),
    reference: z.string().max(60),
    verses: z.array(z.number().int().positive()).max(50),
  }),
  z.object({ type: z.literal("hand.raise"), raised: z.boolean() }),
  // Every emoji the room's reaction bar offers (older apps also sent 👍).
  z.object({
    type: z.literal("reaction"),
    emoji: z.enum(["🙏", "❤️", "👏", "🙌", "🔥", "😂", "👍"]),
  }),
  // A quiz question is now open. The correct answer is never sent.
  z.object({
    type: z.literal("quiz.question"),
    questionId: IdSchema,
    prompt: z.string(),
    options: z.array(z.string()),
    timeLimitSeconds: z.number().int(),
  }),
  // The question's time is up: everyone fetches the answer and the board so far.
  z.object({ type: z.literal("quiz.reveal"), quizId: IdSchema, questionId: IdSchema }),
  // The quiz has ended: the final board and the celebration.
  z.object({ type: z.literal("quiz.results"), quizId: IdSchema }),
  z.object({ type: z.literal("recording.state"), recording: z.boolean() }),
  // Something saved on the server changed; others reload that part of the room.
  z.object({
    type: z.literal("room.refresh"),
    what: z.enum(["chat", "hands", "waiting", "session", "questions"]),
  }),
]);

export type RealtimeMessage = z.infer<typeof RealtimeMessageSchema>;
export type RealtimeMessageType = RealtimeMessage["type"];

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** Turns a message into bytes for `localParticipant.publishData`. */
export function encodeMessage(message: RealtimeMessage): Uint8Array {
  return encoder.encode(JSON.stringify(message));
}

/** Reads bytes from a data channel. Returns null for anything that is not a valid message. */
export function decodeMessage(payload: Uint8Array): RealtimeMessage | null {
  try {
    const result = RealtimeMessageSchema.safeParse(JSON.parse(decoder.decode(payload)));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
