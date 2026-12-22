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
import { useChosenTranslation } from "./bible-api";
import { useIsLeader } from "./use-is-leader";
import { canLead, useRoomMessages } from "./use-room-messages";

interface SharedScripture {
  /** The passage a leader is showing to everyone right now, or null. */
  showing: string | null;
  /** The presenter's translation, which every screen follows while the passage is shown
   * ("" is the church's default). Undefined when the presenter's app did not say. */
  translation: string | undefined;
  /** Who is showing it: their name, or null when it is this person. */
  shownBy: string | null;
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
 * `bible.goto` puts it on every screen in the presenter's translation, `bible.clear`
 * takes it off, and each screen answers `bible.seen` so the leader can see it arrived.
 * Any leader (pastor, admin, owner, leader) can show or stop a passage, so an admin can
 * run the scriptures while the pastor speaks; screens ignore these messages from anyone
 * else. Whoever showed it sends it again when someone joins late, or when they change
 * translation. Must be inside <LiveKitRoom>.
 */
export function SharedScriptureProvider({ children }: { children: ReactNode }) {
  const isLeader = useIsLeader();
  const others = useRemoteParticipants();
  const [chosen] = useChosenTranslation();
  const [showing, setShowing] = useState<string | null>(null);
  const [translation, setTranslation] = useState<string | undefined>();
  const [shownBy, setShownBy] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);
  const [seenBy, setSeenBy] = useState<Set<string>>(new Set());
  // The passage this person sent, so only they send it again to people who join late.
  const mine = useRef<string | null>(null);

  const { broadcast } = useRoomMessages((message, from, sender) => {
    if (message.type === "bible.goto") {
      if (!canLead(sender)) return;
      mine.current = null;
      setShowing(message.reference);
      setTranslation(message.bible);
      setShownBy(sender?.name || "A leader");
      setHidden(false);
      // Everyone answers, other leaders too, so the count can reach "everyone".
      void broadcast({ type: "bible.seen", reference: message.reference });
    }
    if (message.type === "bible.clear") {
      if (!canLead(sender)) return;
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
      void broadcast({ type: "bible.goto", reference: mine.current, bible: chosen });
    }
  }, [otherCount, broadcast, chosen]);

  // The presenter switched translation while showing: every screen switches with them.
  const lastChosen = useRef(chosen);
  useEffect(() => {
    if (chosen === lastChosen.current) return;
    lastChosen.current = chosen;
    if (!mine.current) return;
    setTranslation(chosen);
    void broadcast({ type: "bible.goto", reference: mine.current, bible: chosen });
  }, [chosen, broadcast]);

  const show = useCallback(
    async (reference: string) => {
      await broadcast({ type: "bible.goto", reference, bible: chosen });
      mine.current = reference;
      setShowing(reference);
      setTranslation(chosen);
      setShownBy(null);
      setHidden(false);
      setSeenBy(new Set());
    },
    [broadcast, chosen],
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
    () => ({ showing, translation, shownBy, hidden, setHidden, show, stop, seen, total }),
    [showing, translation, shownBy, hidden, show, stop, seen, total],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useSharedScripture(): SharedScripture {
  const value = useContext(Context);
  if (!value) throw new Error("useSharedScripture needs <SharedScriptureProvider>");
  return value;
}
