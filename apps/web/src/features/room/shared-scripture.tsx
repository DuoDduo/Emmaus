"use client";

import { useRemoteParticipants } from "@livekit/components-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useIsLeader } from "./use-is-leader";
import { useRoomMessages } from "./use-room-messages";

interface SharedScripture {
  /** The passage a leader is showing to everyone right now, or null. */
  showing: string | null;
  /** This person tucked the passage away to see the video; it comes back on the next one. */
  hidden: boolean;
  setHidden: (hidden: boolean) => void;
  /** Leaders: send a passage to every screen. Throws when it did not leave this device. */
  show: (reference: string) => Promise<void>;
  /** Leaders: take the passage off every screen. */
  stop: () => Promise<void>;
  /** Leaders: how many others have it on screen, out of everyone else in the room. */
  seen: number;
  total: number;
}

const Context = createContext<SharedScripture | null>(null);

/**
 * The passage a leader is showing to the room. It travels over LiveKit's data channel:
 * `bible.goto` puts it on every screen, `bible.clear` takes it off, and each screen
 * answers `bible.seen` so the leader can see it arrived. Whoever showed it sends it
 * again when someone joins late. Must be inside <LiveKitRoom>.
 */
export function SharedScriptureProvider({ children }: { children: ReactNode }) {
  const isLeader = useIsLeader();
  const others = useRemoteParticipants();
  const [showing, setShowing] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);
  const [seenBy, setSeenBy] = useState<Set<string>>(new Set());
  // The passage this person sent, so only they send it again to people who join late.
  const mine = useRef<string | null>(null);

  const { broadcast } = useRoomMessages((message, from) => {
    if (message.type === "bible.goto") {
      mine.current = null;
      setShowing(message.reference);
      setHidden(false);
      // Everyone answers, other leaders too, so the count can reach "everyone".
      void broadcast({ type: "bible.seen", reference: message.reference });
    }
    if (message.type === "bible.clear") {
      mine.current = null;
      setShowing(null);
    }
    if (message.type === "bible.seen" && isLeader && from) {
      if (message.reference !== mine.current) return;
      setSeenBy((all) => (all.has(from) ? all : new Set(all).add(from)));
    }
  });

  // Someone joined after the passage went out: send it again so they get it too.
  const otherCount = others.length;
  const lastCount = useRef(otherCount);
  useEffect(() => {
    const joined = otherCount > lastCount.current;
    lastCount.current = otherCount;
    if (joined && mine.current) {
      void broadcast({ type: "bible.goto", reference: mine.current });
    }
  }, [otherCount, broadcast]);

  const show = useCallback(
    async (reference: string) => {
      await broadcast({ type: "bible.goto", reference });
      mine.current = reference;
      setShowing(reference);
      setHidden(false);
      setSeenBy(new Set());
    },
    [broadcast],
  );

  const stop = useCallback(async () => {
    await broadcast({ type: "bible.clear" });
    mine.current = null;
    setShowing(null);
    setSeenBy(new Set());
  }, [broadcast]);

  const present = new Set(others.map((participant) => participant.identity));
  const seen = [...seenBy].filter((identity) => present.has(identity)).length;

  const total = present.size;
  const value = useMemo(
    () => ({ showing, hidden, setHidden, show, stop, seen, total }),
    [showing, hidden, show, stop, seen, total],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useSharedScripture(): SharedScripture {
  const value = useContext(Context);
  if (!value) throw new Error("useSharedScripture needs <SharedScriptureProvider>");
  return value;
}
