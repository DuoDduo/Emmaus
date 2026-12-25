/**
 * Following the leader's scrolling through a passage, shared by the website and the app.
 *
 * A position is which line (verse) is at the top of the screen, and how much of it has gone
 * past, from 0 to 1. Not pixels, so a phone and a large screen agree.
 */
export interface ScripturePosition {
  line: number;
  within: number;
}

const START: ScripturePosition = { line: 0, within: 0 };

/** The position at this scroll offset. `tops` is where each line starts, `end` where the
 * last one finishes. */
export function positionAt(offset: number, tops: number[], end: number): ScripturePosition {
  let line = 0;
  while (line + 1 < tops.length && tops[line + 1]! <= offset) line++;
  const top = tops[line];
  if (top === undefined) return START;
  const height = (tops[line + 1] ?? end) - top;
  const within = height > 0 ? (offset - top) / height : 0;
  return { line, within: Math.min(1, Math.max(0, within)) };
}

/** The scroll offset that puts this position at the top. */
export function offsetFor(position: ScripturePosition, tops: number[], end: number): number {
  // Before the first line there is only padding, so the start is the very top.
  if (position.line === 0 && position.within === 0) return 0;
  const line = Math.min(position.line, tops.length - 1);
  const top = tops[line];
  if (top === undefined) return 0;
  return top + position.within * ((tops[line + 1] ?? end) - top);
}

/** The leader's latest position in each passage on screen, for whoever follows it. Kept
 * outside React so that scrolling does not redraw the room. */
export function createLeaderPosition() {
  let now: { reference: string; position: ScripturePosition } | null = null;
  const listeners = new Set<() => void>();
  return {
    get: (reference: string) => (now?.reference === reference ? now.position : null),
    set(reference: string, position: ScripturePosition) {
      now = { reference, position };
      listeners.forEach((listener) => listener());
    },
    /** Another passage is shown, so everyone is at its top. */
    clear() {
      now = null;
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

export type LeaderPosition = ReturnType<typeof createLeaderPosition>;

/** Less than this much of a line is not worth telling the room about. */
const SMALLEST_MOVE = 0.04;

/**
 * Sends the presenter's position while they scroll: at most once every `waitMs`, always
 * including where they stopped, and never the same place twice. The position is only
 * measured when it is about to be sent.
 */
export function createPositionSender(
  send: (position: ScripturePosition) => Promise<unknown>,
  waitMs = 350,
) {
  let last = START;
  let measure: (() => ScripturePosition | null) | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  function flush() {
    const position = measure?.();
    measure = null;
    if (!position) return;
    if (position.line === last.line && Math.abs(position.within - last.within) < SMALLEST_MOVE) {
      return;
    }
    const before = last;
    last = position;
    send(position).catch(() => {
      // It did not leave this device, so the next move must not be taken for a repeat.
      if (last === position) last = before;
    });
    timer = setTimeout(done, waitMs);
  }
  function done() {
    timer = null;
    if (measure) flush();
  }

  return {
    moved(read: () => ScripturePosition | null) {
      measure = read;
      if (!timer) flush();
    },
    /** Another passage or presenter. `from` is where everyone already is: the top, or the
     * place the last presenter left them. */
    reset(from: ScripturePosition = START) {
      if (timer) clearTimeout(timer);
      timer = null;
      measure = null;
      last = from;
    },
  };
}
