import { useIsRecording } from "@livekit/components-react";
import {
  LiveKitRoom,
  registerGlobals,
  useRemoteParticipants,
  useRoomContext,
} from "@livekit/react-native";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useKeepAwake } from "expo-keep-awake";
import { DisconnectReason, Track, type RoomOptions } from "livekit-client";
import { Volume2 } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  BackHandler,
  AppState,
  Keyboard,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { confirm } from "@/components/dialog";
import { LoudnessControl, useLoudness } from "@/components/loudness";
import { Button, EmptyState, Screen } from "@/components/ui";
import { useChurchSlug } from "@/features/church/church-slug";
import { Problem } from "@/features/manage/parts";
import { QuestionBox, questionsKey } from "@/features/questions/question-box";
import { KIND_LABELS } from "@/features/sessions/api";
import { fonts, palette, radius, useTheme } from "@/lib/theme";
import {
  useChat,
  useEndRoom,
  useHands,
  useRefreshRoom,
  useRoomRecording,
  useWaiting,
} from "./api";
import { useGuest, useMyId } from "./guest";
import { canLead, useIsLeader, useRoomMessages, type RoomSession } from "./messages";
import { ChatPanel, PeoplePanel } from "./panels";
import { QuizHost, QuizPlay } from "./quiz";
import { isStartingDevice } from "./device-start";
import {
  BiblePanel,
  ScriptureStage,
  SharedScriptureProvider,
  useSharedScripture,
} from "./scripture";
import { ConnectionNote, Controls, HandsQueue, Tiles, useReactions } from "./stage";
import { useRoomAudio } from "./room-audio";

// LiveKit needs this once, before any room opens. This file is only loaded when someone
// opens a room, in a build that has LiveKit's native code (see app/c/[slug]/room/[id].tsx).
registerGlobals();

/** Each phone receives only the video size it shows, and cameras stop sending sizes nobody
 * watches: lighter on data and battery, as on the website. */
const ROOM_OPTIONS: RoomOptions = {
  adaptiveStream: { pixelDensity: "screen" },
  dynacast: true,
  publishDefaults: { stopMicTrackOnMute: true },
};

export interface Seat {
  token: string;
  url: string;
  startMuted: boolean;
}

const isRefusal = (error: Error) =>
  /permission|not ?allowed|security/i.test(`${error.name} ${error.message}`);

/** Plain words for the errors people actually hit when a room will not open. */
function explain(error: Error): string {
  if (/token|401|unauthorized/i.test(error.message)) {
    return "The video service turned this connection down. Go back and join again.";
  }
  return "We could not connect you to the room. Check your internet connection and try again.";
}

/**
 * The live room, the same one the website opens, so phones and computers meet in it: people
 * on top, and the Bible, chat, questions, people and quiz below. `onLeft` runs when the
 * person is out of it, by choice or not; without it the app goes back.
 */
export function RoomView({
  session,
  seat,
  onLeft,
}: {
  session: RoomSession;
  seat: Seat;
  onLeft?: (removed: boolean) => void;
}) {
  const [failure, setFailure] = useState<string>();
  const [connectionLost, setConnectionLost] = useState(false);
  const [note, setNote] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  // Go back only when someone leaves a room they were in, not when it never opened.
  const connected = useRef(false);
  const left = useRef(false);

  const audio = useRoomAudio(!failure);
  // Nobody touches the phone while they listen or preach: keep the screen on.
  useKeepAwake();

  // LiveKitRoom attaches again whenever one of these changes, so they must not.
  const finish = useCallback(
    (removed: boolean) => {
      if (left.current) return;
      left.current = true;
      if (onLeft) onLeft(removed);
      else router.back();
    },
    [onLeft],
  );
  const leave = useCallback(() => finish(false), [finish]);
  const onConnected = useCallback(() => {
    connected.current = true;
  }, []);
  const onDisconnected = useCallback(
    (reason?: DisconnectReason) => {
      if (!connected.current) return;
      if (reason === DisconnectReason.PARTICIPANT_REMOVED) finish(true);
      else if (reason === DisconnectReason.CLIENT_INITIATED || left.current) finish(false);
      else {
        setConnectionLost(true);
        setFailure("The live room connection ended. Return to the session to join again.");
      }
    },
    [finish],
  );
  const onError = useCallback((error: Error) => {
    // Without the camera or microphone people can still watch, listen and chat.
    if (isRefusal(error)) {
      setNote(
        "Emmaus is not allowed to use your camera or microphone. You can still watch, " +
          "listen and chat, or allow it in your phone's settings.",
      );
    } else if (!connected.current) setFailure(explain(error));
  }, []);

  if (failure) {
    return (
      <Screen edges={["top", "bottom"]}>
        <EmptyState
          title={connectionLost ? "Connection ended" : "The room did not open"}
          message={failure}
        >
          {connectionLost ? (
            <Button label="Return to session" onPress={leave} />
          ) : (
            <Button
              label="Try again"
              onPress={() => {
                setFailure(undefined);
                setAttempt((n) => n + 1);
              }}
            />
          )}
          <Button label="Go back" variant="secondary" onPress={leave} />
        </EmptyState>
      </Screen>
    );
  }

  return (
    <LiveKitRoom
      key={attempt}
      serverUrl={seat.url}
      token={seat.token}
      connect
      options={ROOM_OPTIONS}
      // Microphone publication requires an explicit press in Controls.
      audio={false}
      video={false}
      onConnected={onConnected}
      onDisconnected={onDisconnected}
      onError={onError}
    >
      <SharedScriptureProvider sessionId={session.id}>
        <Room
          session={session}
          note={note ?? audio.note}
          onNote={setNote}
          onLeave={leave}
          onResumeAudio={audio.resume}
        />
      </SharedScriptureProvider>
    </LiveKitRoom>
  );
}

type Tab = "bible" | "chat" | "questions" | "people" | "quiz";
const TABS: { id: Tab; label: string }[] = [
  { id: "bible", label: "Bible" },
  { id: "chat", label: "Chat" },
  { id: "questions", label: "Q&A" },
  { id: "people", label: "People" },
  { id: "quiz", label: "Quiz" },
];
/** Guests take part, but quizzes and the list of people are for the church. */
const GUEST_TABS = TABS.filter(({ id }) => id !== "people" && id !== "quiz");

function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setOpen(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return open;
}

function Room({
  session,
  note,
  onNote,
  onLeave,
  onResumeAudio,
}: {
  session: RoomSession;
  note: string | undefined;
  onNote: (text: string | undefined) => void;
  onLeave: () => void;
  onResumeAudio: () => Promise<void>;
}) {
  const room = useRoomContext();
  useEffect(() => {
    const stopCamera = () => {
      void room.localParticipant
        .setCameraEnabled(false)
        .catch(() =>
          onNote("Could not confirm the camera is off. Leave the room if it remains on."),
        );
    };
    // No phone films from the background. Android also pauses the app while it asks for
    // permission, which is not leaving it.
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "background" && !isStartingDevice()) stopCamera();
    });
    return () => {
      subscription.remove();
      stopCamera();
    };
  }, [room, onNote]);
  const t = useTheme();
  const { id } = session;
  const slug = useChurchSlug();
  const isLeader = useIsLeader();
  const guest = useGuest();
  const queryClient = useQueryClient();
  const refresh = useRefreshRoom(id);
  const { nudge } = useRoomMessages();
  const { overlay, bar } = useReactions();
  const typing = useKeyboardOpen();
  const [expanded, setExpanded] = useState(false);
  const [tab, setTab] = useState<Tab>("bible");
  const [unseen, setUnseen] = useState<Set<Tab>>(new Set());
  const { onStage, choosing, setChoosing } = useSharedScripture();
  // A shared passage gets the whole screen, down to the tabs, until another tab is wanted.
  const reading = onStage && tab === "bible" && !choosing;
  const unread = useUnreadChat(id, tab === "chat" && !expanded);
  const waiting = useWaiting(id, isLeader).data?.length ?? 0;
  const hands = useHands(id).data?.length ?? 0;
  const end = useEndRoom(id);
  const [volumeOpen, setVolumeOpen] = useState(false);
  useRoomLoudness();

  const flag = (which: Tab) => {
    if (which !== tab) setUnseen((all) => new Set(all).add(which));
  };
  function open(which: Tab) {
    Keyboard.dismiss();
    setTab(which);
    setUnseen((all) => {
      const next = new Set(all);
      next.delete(which);
      return next;
    });
  }

  // Someone else changed chat, hands or the waiting room: reload that part.
  useRoomMessages((message, sender) => {
    if (message.type === "room.refresh") {
      if (message.what === "session") {
        void queryClient.invalidateQueries({ queryKey: ["sessions", slug, id] });
      } else if (message.what === "questions") {
        void queryClient.invalidateQueries({ queryKey: questionsKey(slug, id) });
        flag("questions");
      } else {
        void refresh(message.what);
        flag(message.what === "chat" ? "chat" : "people");
      }
      return;
    }
    if (!canLead(sender)) return;
    if (message.type === "bible.goto") flag("bible");
    // A question has a time limit, so members are taken straight to it, and to the results.
    if (
      !isLeader &&
      !guest &&
      (message.type === "quiz.question" ||
        message.type === "quiz.reveal" ||
        message.type === "quiz.results")
    ) {
      setExpanded(false);
      open("quiz");
    }
  });

  const endForEveryone = () =>
    end.mutate(undefined, {
      onSuccess: onLeave,
      onError: (error) => onNote(error.message),
    });

  // Leaders can finish the session here too, so they never have to look for it.
  const askToLeave = () =>
    confirm({
      title: "Leave this room?",
      body: isLeader ? "If you only leave, the session goes on without you." : undefined,
      yes: "Leave",
      no: "Stay",
      onYes: onLeave,
      other: isLeader
        ? { label: "End session for everyone", danger: true, onPress: endForEveryone }
        : undefined,
    });

  // The phone's Back button asks first, so nobody drops out by accident.
  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      askToLeave();
      return true;
    });
    return () => back.remove();
  });

  const counts: Partial<Record<Tab, number>> = { chat: unread, people: waiting + hands };

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: palette.night }]}>
      <KeyboardAvoidingView behavior="padding" style={styles.flex}>
        <View style={styles.header}>
          <View style={styles.titles}>
            <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>
              {session.title}
            </Text>
            <Text numberOfLines={1} style={styles.kind}>
              {[KIND_LABELS[session.kind], session.passage].filter(Boolean).join(" · ")}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="How loud others sound"
            accessibilityState={{ expanded: volumeOpen }}
            hitSlop={6}
            onPress={() => setVolumeOpen(!volumeOpen)}
            style={[styles.record, volumeOpen && styles.volumeOn]}
          >
            <Volume2 color={volumeOpen ? palette.night : palette.white} size={18} />
          </Pressable>
          <RecordingControl sessionId={id} isLeader={isLeader} onNote={onNote} />
        </View>
        {volumeOpen ? (
          <View style={[styles.volume, { backgroundColor: t.surface }]}>
            <LoudnessControl kind="room" label="How loud others sound" />
            <Button
              label="Restore room sound"
              variant="secondary"
              onPress={() =>
                void onResumeAudio().then(
                  () =>
                    onNote(
                      "Audio session restarted. Check your device's sound output if you still cannot hear.",
                    ),
                  () =>
                    onNote(
                      "Audio could not restart. Check your device settings or rejoin the room.",
                    ),
                )
              }
            />
            <Text style={[styles.hint, { color: t.text2 }]}>
              Still quiet? Press your phone's volume up button while you are in the room.
            </Text>
          </View>
        ) : null}

        {/* Typing needs the space. The video stays loaded, only out of sight. */}
        <View style={[styles.stage, (expanded || reading) && styles.whole, typing && styles.gone]}>
          <Tiles />
          <HandsQueue sessionId={id} />
          {overlay}
          <ScriptureStage />
          <ConnectionNote />
        </View>
        <View>
          {note ? (
            <Pressable
              accessibilityRole="button"
              accessibilityHint="Hides this message"
              onPress={() => onNote(undefined)}
            >
              <Text accessibilityLiveRegion="polite" style={styles.note}>
                {note}
              </Text>
            </Pressable>
          ) : null}
          {bar}
          <Controls
            sessionId={id}
            hasVideo={session.kind !== "voice"}
            livestream={session.kind === "livestream"}
            expanded={expanded}
            onExpand={() => setExpanded(!expanded)}
            onLeave={askToLeave}
            onManage={
              isLeader
                ? () => {
                    setExpanded(false);
                    open("people");
                  }
                : undefined
            }
            onProblem={onNote}
          />
        </View>

        <View
          style={[
            styles.tools,
            { backgroundColor: t.bg },
            !reading && styles.half,
            expanded && styles.gone,
          ]}
        >
          <View accessibilityRole="tablist" style={styles.tabs}>
            {(guest ? GUEST_TABS : TABS).map(({ id: which, label }) => {
              const selected = which === tab;
              const count = counts[which] ?? 0;
              const isNew = !count && unseen.has(which);
              return (
                <Pressable
                  key={which}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  accessibilityLabel={
                    count ? `${label}, ${count} new` : isNew ? `${label}, new` : label
                  }
                  onPress={() => {
                    // The Bible tab folds away under a shared passage. Tap to unfold it.
                    if (which === "bible" && selected && onStage) setChoosing(!choosing);
                    else open(which);
                  }}
                  style={[styles.tab, selected && { backgroundColor: t.chip }]}
                >
                  <Text style={[styles.tabText, { color: selected ? t.text : t.text2 }]}>
                    {label}
                  </Text>
                  {count ? (
                    <Text style={[styles.count, { color: t.onAction, backgroundColor: t.action }]}>
                      {count > 99 ? "99+" : count}
                    </Text>
                  ) : isNew ? (
                    <View style={[styles.dot, { backgroundColor: t.action }]} />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
          {/* Every tab stays loaded, so the Bible keeps following and no question is missed. */}
          <Panel shown={tab === "bible" && !reading}>
            <BiblePanel initial={session.passage} />
          </Panel>
          <View style={[styles.flex, tab !== "chat" && styles.gone]}>
            <ChatPanel sessionId={id} />
          </View>
          <Panel shown={tab === "questions"}>
            <QuestionBox sessionId={id} isLeader={isLeader} onChanged={() => nudge("questions")} />
          </Panel>
          <Panel shown={tab === "people"}>
            {guest ? null : <PeoplePanel session={session} />}
            {isLeader ? (
              <>
                <Button
                  label="End session for everyone"
                  variant="danger"
                  busy={end.isPending}
                  onPress={() =>
                    confirm({
                      title: "End this session for everyone?",
                      body: "Everyone leaves the room.",
                      yes: "End session",
                      danger: true,
                      onYes: endForEveryone,
                    })
                  }
                />
                <Problem errors={[end.error]} />
              </>
            ) : null}
          </Panel>
          <Panel shown={tab === "quiz"}>
            {guest ? null : isLeader ? <QuizHost sessionId={id} /> : <QuizPlay />}
          </Panel>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Panel({ shown, children }: { shown: boolean; children: ReactNode }) {
  return (
    <ScrollView
      style={[styles.flex, !shown && styles.gone]}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.panel}
    >
      {children}
    </ScrollView>
  );
}

/** Plays everyone else as loud as this person chose, people who join later too. */
function useRoomLoudness() {
  const others = useRemoteParticipants();
  const percent = useLoudness("room");
  useEffect(() => {
    for (const person of others) {
      person.setVolume(percent / 100, Track.Source.Microphone);
      person.setVolume(percent / 100, Track.Source.ScreenShareAudio);
    }
  }, [others, percent]);
}

/** Messages from others since the Chat tab was last open in this visit. */
function useUnreadChat(sessionId: string, open: boolean): number {
  const messages = useChat(sessionId).data;
  const myId = useMyId();
  const [seen, setSeen] = useState("");
  const latest = messages?.reduce((max, m) => (m.createdAt > max ? m.createdAt : max), "") ?? "";
  useEffect(() => {
    if (open && latest > seen) setSeen(latest);
  }, [open, latest, seen]);
  if (open || !messages) return 0;
  return messages.filter((m) => m.createdAt > seen && m.profileId !== myId).length;
}

/** Leaders start and stop recording; everyone sees when the room is being recorded. */
function RecordingControl({
  sessionId,
  isLeader,
  onNote,
}: {
  sessionId: string;
  isLeader: boolean;
  onNote: (text: string | undefined) => void;
}) {
  const recording = useIsRecording();
  const { active, ready, toggle } = useRoomRecording(sessionId, isLeader);
  if (!isLeader) return recording ? <Text style={styles.recording}>● Recording</Text> : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={active ? "Stop recording" : "Record this session"}
      disabled={!ready || toggle.isPending}
      hitSlop={6}
      onPress={() =>
        toggle.mutate(undefined, {
          onSuccess: () => onNote(undefined),
          onError: (error) => onNote(error.message),
        })
      }
      style={[
        styles.record,
        active && styles.recordOn,
        (!ready || toggle.isPending) && styles.dim,
      ]}
    >
      <Text style={styles.recordText}>{active ? "■ Stop" : "● Record"}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gone: { display: "none" },
  dim: { opacity: 0.5 },
  header: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
  },
  titles: { flex: 1, minWidth: 0 },
  title: { fontFamily: fonts.display, fontSize: 18, lineHeight: 24, color: palette.white },
  kind: { fontFamily: fonts.ui, fontSize: 13, lineHeight: 18, color: "#b3bdb5" },
  recording: { fontFamily: fonts.uiSemibold, fontSize: 13, color: "#ff8a8f" },
  record: {
    minHeight: 36,
    justifyContent: "center",
    borderRadius: radius.button,
    paddingHorizontal: 14,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  volumeOn: { backgroundColor: palette.lime },
  volume: { marginHorizontal: 12, marginBottom: 8, borderRadius: radius.card, padding: 12 },
  hint: { fontFamily: fonts.ui, fontSize: 13, lineHeight: 18 },
  recordOn: { backgroundColor: "#b42318" },
  recordText: { fontFamily: fonts.uiSemibold, fontSize: 13, color: palette.white },
  stage: { flex: 0.85, paddingHorizontal: 4 },
  whole: { flex: 1 },
  note: {
    fontFamily: fonts.uiMedium,
    fontSize: 14,
    lineHeight: 20,
    color: palette.white,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  tools: {
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    overflow: "hidden",
  },
  half: { flex: 1.15 },
  tabs: { flexDirection: "row", gap: 2, paddingHorizontal: 8, paddingVertical: 8 },
  tab: {
    flex: 1,
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    borderRadius: radius.input,
  },
  tabText: { fontFamily: fonts.uiSemibold, fontSize: 13 },
  count: {
    fontFamily: fonts.uiSemibold,
    fontSize: 11,
    lineHeight: 16,
    minWidth: 16,
    textAlign: "center",
    borderRadius: 8,
    overflow: "hidden",
    paddingHorizontal: 4,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  panel: { padding: 12, paddingTop: 4, gap: 16 },
});
