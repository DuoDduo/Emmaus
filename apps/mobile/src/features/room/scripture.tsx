import { useConnectionState, useRemoteParticipants, useRoomContext } from "@livekit/react-native";
import { ConnectionState, RoomEvent } from "livekit-client";
import { BookOpen, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react-native";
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
import {
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from "react-native";
import { Select } from "@/components/form";
import { Body, Button, Card, LoadingState, Message } from "@/components/ui";
import { JumpField } from "@/features/bible/reader-bar";
import { usePassage, usePassageAhead, useTranslations } from "@/features/bible/api";
import { useChurchSlug } from "@/features/church/church-slug";
import { errorMessage } from "@/lib/api-client";
import { fonts, radius, useTheme } from "@/lib/theme";
import { canLead, useIsLeader, useRoomMessages } from "./messages";
import { useSessionCall } from "./guest";
import { ScriptureNavigation, useScriptureStepper } from "./scripture-navigation";
import { useFollowScroll } from "./use-follow-scroll";
import {
  createLeaderPosition,
  createPositionSender,
  adjacentChapter,
  passagePosition,
  passageReference,
  scriptureLines,
  type LeaderPosition,
  type ScripturePosition,
} from "@emmaus/shared";

const NOT_SENT = "The room did not get that. Check your connection and try again.";

/** A passage on one screen. */
interface Viewing {
  reference: string;
  translation: string;
}

interface SharedScripture {
  /** The passage a leader is showing everyone right now, or null. */
  showing: string | null;
  /** The presenter's translation, which every screen follows ("" is the church's default). */
  translation: string;
  /** Who is showing it, or null when it is this person. */
  shownBy: string | null;
  /** Tucked away to see the video; it comes back with the next passage. */
  hidden: boolean;
  setHidden: (hidden: boolean) => void;
  /** The passage is on this screen, over the video. */
  onStage: boolean;
  /** The Bible tab is open under the passage, to choose another. */
  choosing: boolean;
  setChoosing: (choosing: boolean) => void;
  /** This reader's own translation. */
  chosen: string;
  choose: (id: string) => void;
  /** Leaders: put a passage on every screen, or take it off. Both throw if not sent. */
  show: (reference: string, translation?: string) => Promise<void>;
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
  /** How many others have it on screen, out of everyone else here. */
  seen: number;
  total: number;
}

const ANSWER_AFTER_MS = 400;

const Context = createContext<SharedScripture | null>(null);

export function useSharedScripture(): SharedScripture {
  const value = useContext(Context);
  if (!value) throw new Error("useSharedScripture needs <SharedScriptureProvider>");
  return value;
}

/**
 * The passage a leader is showing the room, exactly as on the website: `bible.goto` puts it
 * on every screen in the presenter's translation, `bible.clear` takes it off, and each
 * screen answers `bible.seen`. Screens ignore the first two from anyone who does not lead.
 * Whoever showed it sends it again when someone joins late or they change translation.
 * `bible.scroll` carries how far they have read, and screens that follow move there; anyone
 * can stop following and read on their own. `bible.where` asks for it after joining late.
 */
export function SharedScriptureProvider({
  children,
  sessionId,
}: {
  children: ReactNode;
  sessionId: string;
}) {
  const call = useSessionCall(sessionId);
  const callRef = useRef(call);
  callRef.current = call;
  const request = useCallback(
    (state?: { reference: string | null; translation?: string }) =>
      callRef.current<{ reference: string | null; translation: string | null }>(
        state ? "PUT" : "GET",
        "/room/scripture",
        state,
      ),
    [sessionId],
  );
  const isLeader = useIsLeader();
  const room = useRoomContext();
  const others = useRemoteParticipants();
  const [chosen, setChosen] = useState("");
  const [showing, setShowing] = useState<string | null>(null);
  const [translation, setTranslation] = useState("");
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
    setTranslation(state.translation ?? "");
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
    if (reference) setTranslation(bible ?? "");
    setShownBy(reference ? by : null);
  };

  const { broadcast } = useRoomMessages((message, person) => {
    if (message.type === "bible.goto" && canLead(person)) {
      receive(message.reference, message.bible, person?.name || "A leader");
      // Someone reading on their own has another passage on screen.
      if (onOwn.current) return;
      broadcast({ type: "bible.seen", reference: message.reference }).catch(() => undefined);
    }
    if (message.type === "bible.scroll" && canLead(person)) {
      leader.set(message.reference, { line: message.line, within: message.within });
    }
    if (message.type === "bible.where" && message.reference === mine.current) answer();
    if (message.type === "bible.clear" && canLead(person)) receive(null, undefined, "");
    if (message.type === "bible.seen" && isLeader && person) {
      if (message.reference !== mine.current) return;
      setSeenBy((all) => new Set(all).add(person.identity));
    }
  });

  const choose = useCallback((id: string) => setChosen(id), []);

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

  const total = others.length;
  const seen = others.filter((person) => seenBy.has(person.identity)).length;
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
      chosen,
      choose,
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
      chosen,
      choose,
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

/** Runs something that is sent to the room, and says plainly when it did not leave. */
function useSending() {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();
  async function run(action: () => Promise<void>) {
    // The passage appears under the keyboard, so put the keyboard away.
    Keyboard.dismiss();
    setSending(true);
    setError(undefined);
    try {
      await action();
    } catch {
      setError(NOT_SENT);
    } finally {
      setSending(false);
    }
  }
  return { sending, error, run };
}

/** A translation's short name, such as "KJV". Empty while unknown. */
function useTranslationName(id: string | undefined): string {
  const list = useTranslations(useChurchSlug()).data?.translations;
  const found = list?.find((translation) => translation.id === id);
  return found ? found.abbreviation || found.name : "";
}

/** The words themselves, exactly as the licensed provider sent them, with its copyright. */
function PassageText({
  reference,
  bible,
  onLine,
}: {
  reference: string;
  bible: string;
  /** Told where each verse is, for following the presenter. */
  onLine?: (index: number, event: LayoutChangeEvent) => void;
}) {
  const t = useTheme();
  const passage = usePassage(useChurchSlug(), reference, bible || undefined);
  if (!reference) return null;
  if (passage.isPending) return <LoadingState label="Opening the passage…" />;
  if (passage.isError) return <Message text={errorMessage(passage.error)} />;
  return (
    <>
      {scriptureLines(passage.data.text).map((line, i) => (
        <Text
          key={i}
          onLayout={onLine ? (event) => onLine(i, event) : undefined}
          style={[styles.words, { color: t.text }]}
        >
          {line.number ? (
            <Text style={[styles.small, { color: t.text2 }]}>{line.number} </Text>
          ) : null}
          {line.text}
        </Text>
      ))}
      {passage.data.copyright ? (
        <Text style={[styles.small, { color: t.text2 }]}>{passage.data.copyright}</Text>
      ) : null}
    </>
  );
}

/** The passage a leader is showing, over the video, so nobody has to find the Bible tab. */
export function ScriptureStage() {
  const t = useTheme();
  const isLeader = useIsLeader();
  const scripture = useSharedScripture();
  const { showing, translation, shownBy, seen, total, viewing, presenting, following } = scripture;
  const passage = usePassage(
    useChurchSlug(),
    viewing?.reference ?? "",
    viewing?.translation || undefined,
  );
  const scroll = useFollowScroll({ ...scripture, reference: viewing?.reference });
  usePassageAhead(useChurchSlug(), viewing?.reference, viewing?.translation || undefined);
  const name = useTranslationName(passage.data?.bibleId);
  const { sending, error, run } = useSending();
  const stepper = useScriptureStepper(translation);
  if (!showing || !viewing) return null;
  const title = passage.data?.reference || viewing.reference;

  if (scripture.hidden) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Show ${title} again`}
        onPress={() => scripture.setHidden(false)}
        style={[styles.tucked, { backgroundColor: t.surface, borderColor: t.line }]}
      >
        <BookOpen color={t.text} size={16} />
        <Text numberOfLines={1} style={[styles.tuckedText, { color: t.text }]}>
          {title}
        </Text>
        <Text style={[styles.small, { color: t.text2 }]}>Show</Text>
      </Pressable>
    );
  }

  const status = [
    presenting
      ? total === 0
        ? "Nobody else is here yet"
        : `On ${seen} of ${total} screens`
      : following
        ? `Following ${shownBy === "A leader" ? "the leader" : shownBy}`
        : showing === viewing.reference
          ? "Reading on your own"
          : `Now showing ${showing}`,
    name,
  ];
  const position = passagePosition(showing);
  const ends = {
    [-1]: !position || (!adjacentChapter(position, -1) && (position.start ?? 1) === 1),
    [1]: !position || (!position.start && !adjacentChapter(position, 1)),
  };

  async function step(direction: 1 | -1) {
    if (!position) return;
    const mode = position.end ? "range" : position.start ? "verse" : "chapter";
    const next = await stepper.step(position, mode, direction);
    if (next) await scripture.show(passageReference(next), translation);
  }

  return (
    <View style={[styles.stage, { backgroundColor: t.surface }]}>
      {/* One slim row, so the words get the space. */}
      <View style={[styles.head, { borderBottomColor: t.line }]}>
        <View style={styles.flex}>
          <Text
            accessibilityRole="header"
            accessibilityLiveRegion="polite"
            numberOfLines={1}
            style={[styles.title, { color: t.text }]}
          >
            {title}
          </Text>
          <Text
            accessibilityLiveRegion="polite"
            numberOfLines={1}
            style={[styles.small, { color: t.text2 }]}
          >
            {status.filter(Boolean).join(" · ")}
          </Text>
        </View>
        {presenting ? null : (
          <Button
            size="sm"
            variant={following ? "ghost" : "primary"}
            label={following ? "Stop following" : "Follow"}
            onPress={following ? scripture.stopFollowing : scripture.follow}
          />
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Hide the passage to see the video"
          hitSlop={8}
          onPress={() => scripture.setHidden(true)}
          style={styles.hide}
        >
          <ChevronDown color={t.text2} size={22} />
        </Pressable>
      </View>
      <ScrollView key={viewing.reference} contentContainerStyle={styles.text} {...scroll.props}>
        <PassageText
          reference={viewing.reference}
          bible={viewing.translation}
          onLine={scroll.onLine}
        />
      </ScrollView>
      {isLeader ? (
        <View style={[styles.foot, { borderTopColor: t.line }]}>
          {/* Moving the room on is for whoever is leading it now; one tap takes over. */}
          {presenting ? (
            <>
              {([-1, 1] as const).map((direction) => (
                <Pressable
                  key={direction}
                  accessibilityRole="button"
                  accessibilityLabel={direction === -1 ? "Previous passage" : "Next passage"}
                  accessibilityState={{ disabled: sending || stepper.busy || ends[direction] }}
                  disabled={sending || stepper.busy || ends[direction]}
                  onPress={() => void run(() => step(direction))}
                  style={({ pressed }) => [
                    styles.arrow,
                    {
                      borderColor: t.line,
                      opacity: sending || stepper.busy || ends[direction] || pressed ? 0.5 : 1,
                    },
                  ]}
                >
                  {direction === -1 ? (
                    <ChevronLeft color={t.text} size={20} />
                  ) : (
                    <ChevronRight color={t.text} size={20} />
                  )}
                </Pressable>
              ))}
              <Button
                size="sm"
                variant="secondary"
                label="Change"
                onPress={() => scripture.setChoosing(!scripture.choosing)}
              />
            </>
          ) : (
            <Button
              size="sm"
              variant="secondary"
              label="Lead from here"
              disabled={sending}
              onPress={() =>
                void run(() => scripture.show(viewing.reference, viewing.translation))
              }
            />
          )}
          <Button
            size="sm"
            variant="ghost"
            label="Stop"
            accessibilityHint="Stops showing the passage to everyone"
            disabled={sending}
            onPress={() => void run(scripture.stop)}
          />
          <Message text={error || stepper.error} />
        </View>
      ) : null}
    </View>
  );
}

/** The room's Bible tab. A shared passage is read over the video, never twice, so this is
 * where leaders choose what to show and where anyone looks something up for themselves. */
export function BiblePanel({ initial }: { initial: string | null }) {
  const isLeader = useIsLeader();
  const scripture = useSharedScripture();
  const { showing, onStage, chosen, translation } = scripture;
  const translations = useTranslations(useChurchSlug());
  const list = translations.data;
  const choice =
    list && list.translations.length > 1 ? (
      <Select
        label="Translation"
        value={chosen || list.defaultId}
        options={list.translations.map((x) => ({ value: x.id, label: x.name }))}
        onChange={(id) => scripture.choose(id === list.defaultId ? "" : id)}
      />
    ) : translations.isError ? (
      <Message text="Translations could not be loaded." />
    ) : null;
  return (
    <Card style={styles.panel}>
      {isLeader ? (
        <ScriptureNavigation
          initial={initial}
          showing={showing}
          presenting={scripture.presenting}
          translation={chosen}
          shared={translation}
          onPresent={scripture.show}
          translations={choice}
        >
          {(reference) =>
            // Everyone is already looking at it.
            onStage && showing === reference && translation === chosen ? null : (
              <Passage reference={reference} bible={chosen} note="Only you see this" />
            )
          }
        </ScriptureNavigation>
      ) : (
        <Reader initial={initial} translations={choice} />
      )}
    </Card>
  );
}

/** Members and guests: any passage, just for them. */
function Reader({ initial, translations }: { initial: string | null; translations: ReactNode }) {
  const { showing, viewing, onStage, hidden, follow, shownBy, chosen } = useSharedScripture();
  const [draft, setDraft] = useState("");
  const [own, setOwn] = useState<string | null>(null);
  // After a leader stops showing a passage, it stays here to read on.
  const [last, setLast] = useState(initial ?? "");
  useEffect(() => {
    if (showing) setLast(showing);
  }, [showing]);
  const tucked = hidden && !own ? viewing : null;
  return (
    <>
      {showing && (own || hidden) ? (
        <Button
          label={`Back to ${showing}`}
          onPress={() => {
            setOwn(null);
            follow();
          }}
        />
      ) : null}
      <JumpField
        label="Find a passage"
        hint="Only you see it."
        value={draft}
        onChange={setDraft}
        onGo={() => {
          setOwn(draft.trim());
          setDraft("");
          Keyboard.dismiss();
        }}
      />
      {onStage && !own ? (
        <Body muted>{`${shownBy ?? "A leader"} is showing ${showing} above.`}</Body>
      ) : (
        <>
          {tucked ? null : translations}
          <Passage
            reference={own ?? tucked?.reference ?? last}
            bible={tucked ? tucked.translation : chosen}
          />
        </>
      )}
    </>
  );
}

function Passage({ reference, bible, note }: { reference: string; bible: string; note?: string }) {
  const t = useTheme();
  return (
    <>
      <Text
        accessibilityRole="header"
        accessibilityLiveRegion="polite"
        style={[styles.title, { color: t.text }]}
      >
        {reference || "Choose a passage"}
      </Text>
      {note ? <Text style={[styles.small, { color: t.text2 }]}>{note}</Text> : null}
      <PassageText reference={reference} bible={bible} />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  words: { fontFamily: fonts.scripture, fontSize: 19, lineHeight: 31 },
  small: { fontFamily: fonts.ui, fontSize: 13, lineHeight: 18 },
  title: { fontFamily: fonts.display, fontSize: 20, lineHeight: 27 },
  tucked: {
    position: "absolute",
    top: 8,
    left: 8,
    maxWidth: "80%",
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: radius.chip,
    paddingHorizontal: 14,
  },
  tuckedText: { flexShrink: 1, fontFamily: fonts.uiSemibold, fontSize: 14 },
  stage: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, overflow: "hidden" },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderBottomWidth: 1,
    paddingLeft: 16,
    paddingRight: 4,
    paddingVertical: 4,
  },
  hide: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  text: { padding: 16, gap: 12 },
  foot: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
    borderTopWidth: 1,
    padding: 8,
  },
  arrow: {
    width: 42,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: radius.button,
  },
  panel: { padding: 16, gap: 12 },
});
