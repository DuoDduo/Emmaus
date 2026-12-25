"use client";

import {
  useConnectionState,
  useRemoteParticipants,
  useRoomContext,
} from "@livekit/components-react";
import { ConnectionState, RoomEvent } from "livekit-client";
import {
  createLeaderPosition,
  createPositionSender,
  type GuestPass,
  type LeaderPosition,
  type ScripturePosition,
} from "@emmaus/shared";
import { useOptionalChurch } from "@/features/church/church-context";
import { api } from "@/lib/api-client";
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

/** A passage on one screen. */
interface Viewing {
  reference: string;
  translation: string | undefined;
}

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
  /** The passage is on this screen, over the video. */
  onStage: boolean;
  /** Phones: the Bible tab is open under the passage, to choose another. */
  choosing: boolean;
  setChoosing: (choosing: boolean) => void;
  /** Leaders: send a passage to every screen. Throws when it did not leave this device. */
  show: (reference: string, translation?: string) => Promise<void>;
  /** Leaders: take the passage off every screen. */
  stop: () => Promise<void>;
  /** Whether this person is the one showing it, so their scrolling moves every screen. */
  presenting: boolean;
  /** What this screen has: the shared passage, or the one they stayed on after they stopped
   * following. Null when nothing is shown. */
  viewing: Viewing | null;
  /** This screen moves with the presenter. */
  following: boolean;
  /** Read on your own. The presenter and everyone else are not affected. */
  stopFollowing: () => void;
  /** Go back to where the presenter is now, and keep up with them. */
  follow: () => void;
  /** Where the presenter is in the passage. */
  leader: LeaderPosition;
  /** Presenter only: this screen moved. */
  moved: (read: () => ScripturePosition | null) => void;
  /** Leaders: how many others have it on screen, out of everyone else in the room. */
  seen: number;
  total: number;
}

const ANSWER_AFTER_MS = 400;

const Context = createContext<SharedScripture | null>(null);

/**
 * The passage a leader is showing to the room. It travels over LiveKit's data channel:
 * `bible.goto` puts it on every screen in the presenter's translation, `bible.clear`
 * takes it off, and each screen answers `bible.seen` so the leader can see it arrived.
 * Any leader (pastor, admin, owner, leader) can show or stop a passage, so an admin can
 * run the scriptures while the pastor speaks; screens ignore these messages from anyone
 * else. Whoever showed it sends it again when someone joins late, or when they change
 * translation.
 *
 * `bible.scroll` carries how far the presenter has read, and screens that follow move there.
 * Anyone can stop following and read on their own, through passage changes too. Someone who
 * came late or reconnected asks with `bible.where`; one answer serves everyone who asked.
 * Must be inside <LiveKitRoom>.
 */
export function SharedScriptureProvider({
  children,
  sessionId,
  guest,
}: {
  children: ReactNode;
  sessionId: string;
  guest?: { token: string; pass: GuestPass };
}) {
  const church = useOptionalChurch();
  const path = guest
    ? `/public/session-links/${encodeURIComponent(guest.token)}/guests/${guest.pass.guestId}/scripture`
    : church?.api(`/sessions/${sessionId}/room/scripture`);
  const key = guest?.pass.key;
  const request = useCallback(
    (state?: { reference: string | null; translation?: string }) => {
      if (!path) return Promise.reject(new Error("Room is unavailable"));
      return api<{ reference: string | null; translation: string | null }>(path, {
        method: state ? "PUT" : "GET",
        headers: key ? { "X-Guest-Key": key } : undefined,
        body: state ? JSON.stringify(state) : undefined,
      });
    },
    [path, key],
  );
  const isLeader = useIsLeader();
  const room = useRoomContext();
  const others = useRemoteParticipants();
  const [chosen] = useChosenTranslation();
  const [showing, setShowing] = useState<string | null>(null);
  const [translation, setTranslation] = useState<string | undefined>();
  const [shownBy, setShownBy] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [seenBy, setSeenBy] = useState<Set<string>>(new Set());
  const [leader] = useState(createLeaderPosition);
  // Set while someone reads on their own: the passage they stayed on.
  const [held, setHeld] = useState<Viewing | null>(null);
  const onOwn = useRef(false);
  const hold = useCallback((next: Viewing | null) => {
    onOwn.current = next !== null;
    setHeld(next);
  }, []);
  // The passage came from the server, so ask the presenter how far they have read.
  const [asking, setAsking] = useState(false);
  // Track this person's presentation for translation changes and receipts.
  const mine = useRef<string | null>(null);

  // The server retains the passage when the presenter leaves. Polling also recovers missed data messages.
  const lastReference = useRef<string | null>(null);
  const lastSaved = useRef<string | null>(null);
  const revision = useRef(0);
  const writing = useRef(false);
  const refresh = useCallback(async () => {
    if (writing.current) return;
    const current = ++revision.current;
    const state = await request();
    if (current !== revision.current || writing.current) return;
    // Only a change on the server counts. An older app shows a passage by message alone, and
    // the unchanged (empty) record must not take it off the screen again.
    const saved = JSON.stringify([state.reference, state.translation]);
    if (saved === lastSaved.current) return;
    lastSaved.current = saved;
    if (lastReference.current !== state.reference) {
      if (!onOwn.current) setHidden(false);
      if (!state.reference) hold(null);
      leader.clear();
      setShownBy(state.reference ? "A leader" : null);
    }
    setAsking(true);
    lastReference.current = state.reference;
    setShowing(state.reference);
    setTranslation(state.translation ?? undefined);
  }, [request, hold, leader]);
  useEffect(() => {
    const load = () => void refresh().catch(() => undefined);
    load();
    const timer = setInterval(load, 60_000);
    // Messages may have been missed meanwhile, so take whatever the server says.
    const reload = () => {
      lastSaved.current = null;
      load();
    };
    room.on(RoomEvent.Reconnected, reload);
    return () => {
      revision.current++;
      clearInterval(timer);
      room.off(RoomEvent.Reconnected, reload);
    };
  }, [refresh, room]);

  // Shown at once from the message: a room full of people must not all ask the server.
  const receive = (reference: string | null, bible: string | undefined, by: string) => {
    revision.current++;
    mine.current = null;
    sender.reset();
    if (lastReference.current !== reference) {
      if (!onOwn.current) setHidden(false);
      leader.clear();
    }
    if (!reference) hold(null);
    lastReference.current = reference;
    setShowing(reference);
    if (reference) setTranslation(bible);
    setShownBy(reference ? by : null);
  };

  const { broadcast } = useRoomMessages((message, from, person) => {
    if (message.type === "bible.goto") {
      if (!canLead(person)) return;
      receive(message.reference, message.bible, person?.name || "A leader");
      // Someone reading on their own has another passage on screen.
      if (onOwn.current) return;
      broadcast({ type: "bible.seen", reference: message.reference }).catch(() => undefined);
    }
    if (message.type === "bible.scroll" && canLead(person)) {
      leader.set(message.reference, { line: message.line, within: message.within });
    }
    if (message.type === "bible.where" && message.reference === mine.current) answer();
    if (message.type === "bible.clear") {
      if (!canLead(person)) return;
      receive(null, undefined, "");
    }
    if (message.type === "bible.seen" && isLeader && from) {
      if (message.reference !== mine.current) return;
      setSeenBy((all) => (all.has(from) ? all : new Set(all).add(from)));
    }
  });

  const sendPosition = useCallback(
    async (position: ScripturePosition) => {
      if (!mine.current) return;
      leader.set(mine.current, position);
      await broadcast({ type: "bible.scroll", reference: mine.current, ...position });
    },
    [broadcast, leader],
  );
  const latestSend = useRef(sendPosition);
  latestSend.current = sendPosition;
  const [sender] = useState(() => createPositionSender((at) => latestSend.current(at)));
  useEffect(() => () => sender.reset(), [sender]);

  // A whole church can reconnect together, so many questions get one answer.
  const answering = useRef<ReturnType<typeof setTimeout> | null>(null);
  const answer = useCallback(() => {
    answering.current ??= setTimeout(() => {
      answering.current = null;
      const position = mine.current && leader.get(mine.current);
      if (position) latestSend.current(position).catch(() => undefined);
    }, ANSWER_AFTER_MS);
  }, [leader]);
  useEffect(
    () => () => {
      if (answering.current) clearTimeout(answering.current);
    },
    [],
  );

  const connected = useConnectionState() === ConnectionState.Connected;
  useEffect(() => {
    if (!asking || !connected || !showing) return;
    setAsking(false);
    if (mine.current) return;
    broadcast({ type: "bible.where", reference: showing }).catch(() => undefined);
  }, [asking, connected, showing, broadcast]);

  const stopFollowing = useCallback(() => {
    if (showing) hold({ reference: showing, translation });
  }, [showing, translation, hold]);
  const follow = useCallback(() => {
    hold(null);
    setHidden(false);
    if (!showing) return;
    broadcast({ type: "bible.seen", reference: showing }).catch(() => undefined);
  }, [showing, hold, broadcast]);

  // Someone joined after the passage went out. Newer apps read it from the server; this
  // reaches the older ones.
  const sent = useRef<string | undefined>(undefined);
  const count = others.length;
  const lastCount = useRef(count);
  useEffect(() => {
    const joined = count > lastCount.current;
    lastCount.current = count;
    if (!joined || !mine.current) return;
    broadcast({ type: "bible.goto", reference: mine.current, bible: sent.current }).catch(
      () => undefined,
    );
    // They start where everyone else is, not at the top.
    answer();
  }, [count, broadcast, answer]);

  const show = useCallback(
    async (reference: string, selected = chosen) => {
      if (writing.current) throw new Error("A Scripture update is already in progress");
      writing.current = true;
      revision.current++;
      try {
        await request({ reference, translation: selected });
      } finally {
        writing.current = false;
        revision.current++;
      }
      if (lastReference.current !== reference) leader.clear();
      sender.reset(leader.get(reference) ?? undefined);
      hold(null);
      mine.current = reference;
      sent.current = selected;
      lastSaved.current = JSON.stringify([reference, selected]);
      lastReference.current = reference;
      setShowing(reference);
      setTranslation(selected);
      setShownBy(null);
      setHidden(false);
      setChoosing(false);
      setSeenBy(new Set());
      await broadcast({ type: "bible.goto", reference, bible: selected }).catch(() => undefined);
    },
    [broadcast, chosen, request, sender, leader, hold],
  );

  const stop = useCallback(async () => {
    if (writing.current) throw new Error("A Scripture update is already in progress");
    writing.current = true;
    revision.current++;
    try {
      await request({ reference: null });
    } finally {
      writing.current = false;
      revision.current++;
    }
    mine.current = null;
    sender.reset();
    hold(null);
    lastSaved.current = JSON.stringify([null, null]);
    lastReference.current = null;
    setShowing(null);
    setSeenBy(new Set());
    await broadcast({ type: "bible.clear" }).catch(() => undefined);
  }, [broadcast, request, sender, hold]);

  const present = new Set(others.map((participant) => participant.identity));
  const seen = [...seenBy].filter((identity) => present.has(identity)).length;

  const total = present.size;
  const presenting = showing !== null && shownBy === null;
  const viewing = useMemo(
    () => held ?? (showing ? { reference: showing, translation } : null),
    [held, showing, translation],
  );
  const following = !presenting && held === null;
  const onStage = showing !== null && !hidden;
  const moved = sender.moved;
  const value = useMemo(
    () => ({
      showing,
      translation,
      shownBy,
      hidden,
      setHidden,
      onStage,
      choosing,
      setChoosing,
      show,
      stop,
      presenting,
      viewing,
      following,
      stopFollowing,
      follow,
      leader,
      moved,
      seen,
      total,
    }),
    [
      showing,
      translation,
      shownBy,
      hidden,
      onStage,
      choosing,
      show,
      stop,
      presenting,
      viewing,
      following,
      stopFollowing,
      follow,
      leader,
      moved,
      seen,
      total,
    ],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useSharedScripture(): SharedScripture {
  const value = useContext(Context);
  if (!value) throw new Error("useSharedScripture needs <SharedScriptureProvider>");
  return value;
}
