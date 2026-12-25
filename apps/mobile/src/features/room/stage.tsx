import {
  isTrackReference,
  useConnectionState,
  useDataChannel,
  useIsSpeaking,
  useLocalParticipant,
  useLocalParticipantPermissions,
  useTrackMutedIndicator,
  useTracks,
  VideoTrack,
  type TrackReferenceOrPlaceholder,
} from "@livekit/react-native";
import { ConnectionState, LocalVideoTrack, RoomEvent, Track } from "livekit-client";
import {
  ChevronDown,
  ChevronUp,
  Hand,
  Mic,
  MicOff,
  PhoneOff,
  SwitchCamera,
  UsersRound,
  Video,
  VideoOff,
  X,
  type LucideIcon,
} from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { Animated, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { errorMessage } from "@/lib/api-client";
import { fonts, palette } from "@/lib/theme";
import { useHands, useLowerHand, useSetHand } from "./api";
import { mayUse, useIsLeader, useRoomMessages } from "./messages";
import { whileStarting } from "./device-start";
import { useMicrophone } from "./microphone";

/** The room's stage is always dark, in the light theme too, like the website's. */
const WHITE = "#ffffff";
const GLASS = "rgba(255,255,255,0.1)";
const SHADE = "rgba(0,0,0,0.6)";

/** "Grace Adeyemi" -> "GA". Guests show as "Name (guest)", so the label is left out. */
export function initials(name: string): string {
  const words = name
    .replace(/\(guest\)/i, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const letters = words.length > 1 ? [words[0], words[words.length - 1]] : [words[0]];
  return (
    letters
      .map((word) => (word ? [...word][0] : ""))
      .join("")
      .toUpperCase() || "?"
  );
}

const keyOf = (track: TrackReferenceOrPlaceholder) =>
  `${track.participant.identity}:${track.source}`;

/** One person: their video, or their initials when the camera is off. Or a shared screen. */
function Tile({
  track,
  small,
  onPress,
}: {
  track: TrackReferenceOrPlaceholder;
  small?: boolean;
  onPress?: () => void;
}) {
  const { participant } = track;
  const isScreen = track.source === Track.Source.ScreenShare;
  const speaking = useIsSpeaking(participant);
  const { isMuted: videoOff } = useTrackMutedIndicator(track);
  const { isMuted: micOff } = useTrackMutedIndicator({
    participant,
    source: Track.Source.Microphone,
  });
  const name = participant.name || "Guest";
  const label = isScreen ? `${name}'s screen` : participant.isLocal ? `${name} (you)` : name;
  const video =
    track.publication?.videoTrack instanceof LocalVideoTrack
      ? track.publication.videoTrack
      : undefined;
  const facingBack = video?.mediaStreamTrack.getSettings().facingMode === "environment";
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={`${label}${isScreen ? "" : micOff ? ", muted" : ", microphone on"}`}
      accessibilityHint={onPress ? "Makes this larger or smaller" : undefined}
      onPress={onPress}
      style={[styles.tile, speaking && !isScreen && styles.speaking]}
    >
      {isTrackReference(track) && !videoOff ? (
        <VideoTrack
          trackRef={track}
          objectFit={isScreen ? "contain" : "cover"}
          mirror={participant.isLocal && !isScreen && !facingBack}
          style={StyleSheet.absoluteFill}
        />
      ) : (
        <View style={[styles.avatar, small && styles.avatarSmall]}>
          <Text style={[styles.initials, small && styles.initialsSmall]}>{initials(name)}</Text>
        </View>
      )}
      <View style={styles.name}>
        {!isScreen && micOff ? <MicOff color={WHITE} size={11} /> : null}
        <Text numberOfLines={1} style={styles.nameText}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

/** Everyone in a grid. A shared screen, or a person who is tapped, takes the stage with the
 * others in a strip below. */
export function Tiles() {
  const [size, setSize] = useState({ width: 0, height: 0 });
  // undefined: nobody has chosen, so a shared screen may take the stage. null: the grid.
  const [pinned, setPinned] = useState<string | null>();
  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { updateOnlyOn: [RoomEvent.ActiveSpeakersChanged], onlySubscribed: false },
  );
  const screen = tracks.find((track) => track.source === Track.Source.ScreenShare);
  const screenKey = screen ? keyOf(screen) : undefined;
  // A newly shared screen takes the stage even from someone who was tapped.
  useEffect(() => setPinned(undefined), [screenKey]);

  const focus = pinned === null ? undefined : (tracks.find((x) => keyOf(x) === pinned) ?? screen);
  const others = focus ? tracks.filter((track) => track !== focus) : tracks;
  const columns = others.length > 1 ? 2 : 1;
  const rows = others.length > 2 ? 2 : 1;

  return (
    <View style={styles.flex} onLayout={(event) => setSize(event.nativeEvent.layout)}>
      {focus ? (
        <>
          <View style={[styles.flex, styles.cell]}>
            <Tile track={focus} onPress={() => setPinned(null)} />
          </View>
          {others.length ? (
            <FlatList
              key="strip"
              horizontal
              data={others}
              keyExtractor={keyOf}
              style={styles.strip}
              renderItem={({ item }) => (
                <View style={styles.stripTile}>
                  <Tile track={item} small onPress={() => setPinned(keyOf(item))} />
                </View>
              )}
            />
          ) : null}
        </>
      ) : (
        <FlatList
          key={`grid-${columns}`}
          data={others}
          keyExtractor={keyOf}
          numColumns={columns}
          renderItem={({ item }) => (
            <View
              style={[
                styles.cell,
                { width: size.width / columns, height: Math.max(96, size.height / rows) },
              ]}
            >
              <Tile
                track={item}
                onPress={others.length > 1 ? () => setPinned(keyOf(item)) : undefined}
              />
            </View>
          )}
        />
      )}
    </View>
  );
}

/** Says so when the connection drops, instead of leaving frozen faces. */
export function ConnectionNote() {
  const state = useConnectionState();
  if (state === ConnectionState.Connected || state === ConnectionState.Disconnected) return null;
  return (
    <View accessibilityLiveRegion="polite" style={styles.connection}>
      <Text style={styles.nameText}>
        {state === ConnectionState.Connecting ? "Connecting…" : "Reconnecting…"}
      </Text>
    </View>
  );
}

/** Raised hands over the video, in the order they went up. Leaders can lower each one. */
export function HandsQueue({ sessionId }: { sessionId: string }) {
  const isLeader = useIsLeader();
  const { localParticipant } = useLocalParticipant();
  const hands = useHands(sessionId).data ?? [];
  const lower = useLowerHand(sessionId);
  const { nudge } = useRoomMessages();
  if (!hands.length) return null;
  return (
    <View pointerEvents="box-none" style={styles.hands}>
      {hands.slice(0, 4).map((hand, i) => (
        <View key={hand.profileId} style={styles.hand}>
          <Hand color={palette.lime} size={14} />
          <Text numberOfLines={1} style={styles.handText}>
            {i + 1}. {hand.profileId === localParticipant.identity ? "You" : hand.displayName}
          </Text>
          {isLeader ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Lower ${hand.displayName}'s hand`}
              hitSlop={10}
              onPress={() => lower.mutate(hand.profileId, { onSuccess: () => nudge("hands") })}
            >
              <X color={WHITE} size={16} />
            </Pressable>
          ) : null}
        </View>
      ))}
      {hands.length > 4 ? (
        <View style={styles.hand}>
          <Text style={styles.handText}>+{hands.length - 4}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** Same channel and emojis as the website; nothing is stored. */
const TOPIC = "emmaus.reaction";
const REACTIONS = ["🙏", "❤️", "👏", "🙌", "🔥", "😂"];
const FLOAT_MS = 4000;

interface Floating {
  id: number;
  emoji: string;
  name: string;
  left: `${number}%`;
}

function FloatingReaction({ item, onDone }: { item: Floating; onDone: (id: number) => void }) {
  const rise = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const animation = Animated.timing(rise, {
      toValue: 1,
      duration: FLOAT_MS,
      useNativeDriver: true,
    });
    animation.start(({ finished }) => finished && onDone(item.id));
    return () => animation.stop();
  }, [rise, item.id, onDone]);
  return (
    <Animated.View
      style={[
        styles.floating,
        {
          left: item.left,
          opacity: rise.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 1, 0] }),
          transform: [
            { translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [0, -180] }) },
          ],
        },
      ]}
    >
      <Text style={styles.bigEmoji}>{item.emoji}</Text>
      <Text style={styles.floatingName}>{item.name}</Text>
    </Animated.View>
  );
}

/** Reactions floating up over the video, and the row of buttons that sends them. */
export function useReactions() {
  const [floating, setFloating] = useState<Floating[]>([]);
  const nextId = useRef(0);
  const show = useCallback((emoji: string, name: string) => {
    const id = nextId.current++;
    const left = `${8 + Math.round(Math.random() * 70)}%` as const;
    setFloating((all) => [...all.slice(-20), { id, emoji, name, left }]);
  }, []);
  const done = useCallback(
    (id: number) => setFloating((all) => all.filter((r) => r.id !== id)),
    [],
  );
  const { send } = useDataChannel(TOPIC, (message) => {
    const emoji = new TextDecoder().decode(message.payload);
    if (REACTIONS.includes(emoji)) show(emoji, message.from?.name || "Someone");
  });

  const overlay = (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.clip]}>
      {floating.map((item) => (
        <FloatingReaction key={item.id} item={item} onDone={done} />
      ))}
    </View>
  );
  const bar = (
    <View style={styles.reactions}>
      {REACTIONS.map((emoji) => (
        <Pressable
          key={emoji}
          accessibilityRole="button"
          accessibilityLabel={`React with ${emoji}`}
          onPress={() => {
            show(emoji, "You");
            // A lost reaction is not worth an error.
            send(new TextEncoder().encode(emoji), { reliable: false, topic: TOPIC }).catch(
              () => undefined,
            );
          }}
          style={({ pressed }) => [styles.reaction, pressed && { backgroundColor: GLASS }]}
        >
          <Text style={styles.emoji}>{emoji}</Text>
        </Pressable>
      ))}
    </View>
  );
  return { overlay, bar };
}

function Control({
  icon: Icon,
  label,
  onPress,
  on,
  danger,
  disabled,
  caption,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  on?: boolean;
  danger?: boolean;
  disabled?: boolean;
  caption?: string;
}) {
  return (
    <View style={{ alignItems: "center" }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: on, disabled }}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [
          styles.control,
          on && { backgroundColor: palette.lime },
          danger && { backgroundColor: "#b42318" },
          { opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
        ]}
      >
        <Icon color={on ? palette.night : WHITE} size={20} />
      </Pressable>
      {caption ? <Text style={styles.micLabel}>{caption}</Text> : null}
    </View>
  );
}

/** Microphone, camera, hand, room for the video or the tools, and leave. */
export function Controls({
  sessionId,
  hasVideo,
  livestream,
  expanded,
  onExpand,
  onLeave,
  onManage,
  onProblem,
}: {
  sessionId: string;
  hasVideo: boolean;
  livestream: boolean;
  expanded: boolean;
  onExpand: () => void;
  onLeave: () => void;
  onManage?: () => void;
  onProblem: (text: string | undefined) => void;
}) {
  const { localParticipant, isCameraEnabled, cameraTrack } = useLocalParticipant();
  const microphone = useMicrophone(onProblem);
  const { isMicrophoneEnabled } = microphone;
  const permissions = useLocalParticipantPermissions();
  const hands = useHands(sessionId);
  const setHand = useSetHand(sessionId);
  const { nudge } = useRoomMessages();
  const [busy, setBusy] = useState(false);
  const facing = useRef<"user" | "environment">("user");
  const handUp = Boolean(hands.data?.some((h) => h.profileId === localParticipant.identity));
  const canTalk = microphone.allowed;
  const canShow = hasVideo && mayUse("camera", permissions);

  async function device(what: string, action: () => Promise<unknown>) {
    setBusy(true);
    onProblem(undefined);
    try {
      await whileStarting(action);
    } catch {
      onProblem(
        `Your ${what} did not start. Check that Emmaus is allowed to use it in your phone's ` +
          "settings, then try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  function flip() {
    const track = cameraTrack?.videoTrack;
    if (!(track instanceof LocalVideoTrack)) return;
    const next = facing.current === "user" ? "environment" : "user";
    void device("camera", async () => {
      await track.restartTrack({ facingMode: next });
      facing.current = next;
    });
  }

  return (
    <View style={styles.controls}>
      <View style={{ alignItems: "center" }}>
        <Control
          icon={isMicrophoneEnabled ? Mic : MicOff}
          label={
            !canTalk
              ? livestream
                ? "Audience microphones are unavailable"
                : "Microphone: a host must allow you to speak"
              : isMicrophoneEnabled
                ? "Turn your microphone off"
                : "Turn your microphone on"
          }
          on={isMicrophoneEnabled}
          disabled={
            busy ||
            microphone.busy ||
            ((!canTalk || !microphone.connected) && !isMicrophoneEnabled)
          }
          onPress={() => void microphone.toggle()}
        />
        <Text style={styles.micLabel}>
          {microphone.busy
            ? "Updating…"
            : isMicrophoneEnabled
              ? "Mic on"
              : !microphone.connected
                ? "Connecting"
                : canTalk
                  ? "Mic off"
                  : livestream
                    ? "Audience mic off"
                    : "Host needed"}
        </Text>
      </View>
      {canShow ? (
        <Control
          icon={isCameraEnabled ? Video : VideoOff}
          label={isCameraEnabled ? "Turn your camera off" : "Turn your camera on"}
          caption={isCameraEnabled ? "Camera on" : "Camera off"}
          on={isCameraEnabled}
          disabled={busy}
          onPress={() =>
            void device("camera", () =>
              localParticipant.setCameraEnabled(!isCameraEnabled, {
                facingMode: facing.current,
              }),
            )
          }
        />
      ) : null}
      {canShow && isCameraEnabled ? (
        <Control
          icon={SwitchCamera}
          label="Switch camera"
          caption="Switch"
          disabled={busy}
          onPress={flip}
        />
      ) : null}
      <Control
        icon={Hand}
        label={handUp ? "Lower your hand" : "Raise your hand"}
        caption={handUp ? "Lower hand" : "Raise hand"}
        on={handUp}
        disabled={setHand.isPending || hands.isPending}
        onPress={() =>
          setHand.mutate(!handUp, {
            onSuccess: () => {
              onProblem(undefined);
              nudge("hands");
            },
            onError: (error) => onProblem(errorMessage(error)),
          })
        }
      />
      {onManage ? (
        <Control
          icon={UsersRound}
          label="Manage people and microphones"
          caption="People"
          onPress={onManage}
        />
      ) : null}
      <Control
        icon={expanded ? ChevronUp : ChevronDown}
        label={expanded ? "Show the Bible, chat and other tools" : "Make the video larger"}
        caption={expanded ? "Tools" : "Expand"}
        onPress={onExpand}
      />
      <Control icon={PhoneOff} label="Leave the room" caption="Leave" danger onPress={onLeave} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  clip: { overflow: "hidden" },
  cell: { padding: 4 },
  tile: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderRadius: 14,
    borderWidth: 2,
    borderColor: "transparent",
    backgroundColor: palette.nightSurface,
  },
  speaking: { borderColor: palette.lime },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.forest,
  },
  avatarSmall: { width: 36, height: 36, borderRadius: 18 },
  initials: { fontFamily: fonts.display, fontSize: 26, color: palette.lime },
  initialsSmall: { fontSize: 14 },
  name: {
    position: "absolute",
    left: 6,
    bottom: 6,
    maxWidth: "92%",
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  nameText: { flexShrink: 1, fontFamily: fonts.uiSemibold, fontSize: 12, color: WHITE },
  strip: { flexGrow: 0, height: 84 },
  stripTile: { width: 104, height: 84, padding: 4 },
  connection: {
    position: "absolute",
    alignSelf: "center",
    bottom: 12,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
    backgroundColor: SHADE,
  },
  hands: {
    position: "absolute",
    top: 8,
    left: 8,
    right: 8,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  hand: {
    maxWidth: "70%",
    minHeight: 30,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 10,
    backgroundColor: SHADE,
  },
  handText: { flexShrink: 1, fontFamily: fonts.uiSemibold, fontSize: 13, color: WHITE },
  floating: { position: "absolute", bottom: 12, alignItems: "center" },
  bigEmoji: { fontSize: 36 },
  floatingName: {
    fontFamily: fonts.ui,
    fontSize: 12,
    color: WHITE,
    borderRadius: 999,
    overflow: "hidden",
    paddingHorizontal: 8,
    backgroundColor: SHADE,
  },
  reactions: { flexDirection: "row", justifyContent: "center", gap: 4 },
  reaction: {
    width: 44,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  emoji: { fontSize: 20 },
  controls: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingTop: 4,
    paddingBottom: 10,
  },
  micLabel: { color: WHITE, fontSize: 11, fontFamily: fonts.uiSemibold },
  control: {
    width: 46,
    height: 46,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: GLASS,
  },
});
