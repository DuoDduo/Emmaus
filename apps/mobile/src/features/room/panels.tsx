import { MIC_POLICIES, type ChatMessage, type MicPolicy } from "@emmaus/shared";
import {
  useLocalParticipant,
  useLocalParticipantPermissions,
  useParticipants,
} from "@livekit/react-native";
import type { Participant } from "livekit-client";
import { MicOff, SendHorizontal } from "lucide-react-native";
import { useRef, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { confirm } from "@/components/dialog";
import { Select } from "@/components/form";
import { Body, Button, Card, LoadingState, Message } from "@/components/ui";
import { Line, Problem, Section } from "@/features/manage/parts";
import { formatTime, MIC_LABELS } from "@/features/sessions/api";
import { errorMessage } from "@/lib/api-client";
import { fonts, radius, useTheme } from "@/lib/theme";
import {
  useChat,
  useDecide,
  useDeleteChat,
  useHands,
  useLowerHand,
  useMuteAll,
  usePersonAction,
  useSendChat,
  useSetMicPolicy,
  useWaiting,
} from "./api";
import { useMyId } from "./guest";
import { isHost, mayUse, useIsLeader, useRoomMessages, type RoomSession } from "./messages";

const MAX_LENGTH = 500;

/** The room's chat. Messages are saved on the server, so people who join late see them. */
export function ChatPanel({ sessionId }: { sessionId: string }) {
  const t = useTheme();
  const isLeader = useIsLeader();
  const myId = useMyId();
  const chat = useChat(sessionId);
  const post = useSendChat(sessionId);
  const remove = useDeleteChat(sessionId);
  const { nudge } = useRoomMessages();
  const [draft, setDraft] = useState("");
  const list = useRef<FlatList<ChatMessage>>(null);
  const body = draft.trim();
  const error = post.error ?? remove.error ?? chat.error;

  function submit() {
    if (!body || post.isPending) return;
    post.mutate(body, {
      onSuccess: () => {
        setDraft("");
        nudge("chat");
      },
    });
  }

  function ask(message: ChatMessage) {
    confirm({
      title: `Remove ${message.displayName}'s message?`,
      yes: "Remove",
      danger: true,
      onYes: () => remove.mutate(message.id, { onSuccess: () => nudge("chat") }),
    });
  }

  return (
    <View style={styles.chat}>
      <FlatList
        ref={list}
        data={chat.data ?? []}
        keyExtractor={(message) => message.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.messages}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
        ListEmptyComponent={
          chat.isPending ? (
            <LoadingState label="Loading messages…" />
          ) : chat.isSuccess ? (
            <Body muted>No messages yet. Say hello, or share a thought on the passage.</Body>
          ) : undefined
        }
        renderItem={({ item }) => {
          const mine = item.profileId === myId;
          return (
            <View style={[styles.message, mine && styles.mine]}>
              <View style={styles.by}>
                <Text style={[styles.author, { color: t.text }]}>
                  {mine ? "You" : item.displayName}
                </Text>
                <Text style={[styles.time, { color: t.text2 }]}>{formatTime(item.createdAt)}</Text>
                {isLeader && !mine ? (
                  <Pressable accessibilityRole="button" hitSlop={10} onPress={() => ask(item)}>
                    <Text style={[styles.time, styles.remove, { color: t.text2 }]}>Remove</Text>
                  </Pressable>
                ) : null}
              </View>
              <Text
                selectable
                style={[
                  styles.bubble,
                  { color: t.text, backgroundColor: mine ? t.chip : t.panel },
                ]}
              >
                {item.body}
              </Text>
            </View>
          );
        }}
      />
      <Message text={error ? errorMessage(error) : undefined} />
      <View style={styles.compose}>
        <TextInput
          accessibilityLabel="Message"
          placeholder="Write a message"
          placeholderTextColor={t.text2}
          value={draft}
          onChangeText={setDraft}
          multiline
          maxLength={MAX_LENGTH}
          style={[
            styles.input,
            { color: t.text, borderColor: t.line, backgroundColor: t.surface },
          ]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Send"
          accessibilityState={{ disabled: !body || post.isPending }}
          disabled={!body || post.isPending}
          onPress={submit}
          style={[
            styles.send,
            { backgroundColor: t.action, opacity: !body || post.isPending ? 0.4 : 1 },
          ]}
        >
          <SendHorizontal color={t.onAction} size={20} />
        </Pressable>
      </View>
    </View>
  );
}

/** A leader's microphone controls: mute everyone at once, and choose who may talk. */
function MicControls({ session }: { session: RoomSession }) {
  const muteAll = useMuteAll(session.id);
  const setPolicy = useSetMicPolicy(session.id);
  const { nudge } = useRoomMessages();
  const [note, setNote] = useState<string>();
  const [attempted, setAttempted] = useState<MicPolicy>();
  const policy = session.micPolicy ?? "open";

  function choose(next: MicPolicy) {
    if (next === policy) return;
    setAttempted(next);
    setNote(undefined);
    setPolicy.mutate(next, {
      onSuccess: () => {
        nudge("session");
        setNote(`Now: ${MIC_LABELS[next].label.toLowerCase()}.`);
      },
    });
  }

  return (
    <Card style={styles.card}>
      <Select
        label="Who can talk"
        hint={MIC_LABELS[policy].help}
        value={policy}
        disabled={setPolicy.isPending}
        onChange={choose}
        options={MIC_POLICIES.filter((value) => value !== "muted_on_join" || value === policy).map(
          (value) => ({ value, label: MIC_LABELS[value].label }),
        )}
      />
      <Button
        label="Mute everyone"
        icon={MicOff}
        size="sm"
        variant="secondary"
        busy={muteAll.isPending}
        onPress={() => {
          setNote(undefined);
          muteAll.mutate(undefined, {
            onSuccess: ({ muted }) =>
              setNote(
                muted === 0
                  ? "Nobody else had their microphone on."
                  : `Muted ${muted} ${muted === 1 ? "person" : "people"}.`,
              ),
          });
        }}
      />
      <Message tone="ok" text={note} />
      <Problem errors={[muteAll.error, setPolicy.error]} />
      {setPolicy.isError && attempted ? (
        <Button
          label="Retry applying policy"
          variant="secondary"
          onPress={() => setPolicy.mutate(attempted)}
        />
      ) : null}
    </Card>
  );
}

/** Why a member's microphone is off, and how to ask to speak. */
function MicNotice({ session }: { session: RoomSession }) {
  const permissions = useLocalParticipantPermissions();
  if (session.micPolicy !== "hosts_only" || mayUse("microphone", permissions)) return null;
  return (
    <Card style={styles.card}>
      <Body>Only hosts can talk right now. Raise your hand, and a host can let you speak.</Body>
    </Card>
  );
}

/** Who is waiting, whose hand is up, and who is here, with a leader's controls. */
export function PeoplePanel({ session }: { session: RoomSession }) {
  const isLeader = useIsLeader();
  const people = useParticipants();
  const { localParticipant } = useLocalParticipant();
  const waiting = useWaiting(session.id, isLeader);
  const decide = useDecide(session.id);
  const hands = useHands(session.id).data ?? [];
  const lower = useLowerHand(session.id);
  const act = usePersonAction(session.id);
  const { nudge } = useRoomMessages();
  const [open, setOpen] = useState<string>();

  const lowerHand = (profileId: string) =>
    lower.mutate(profileId, { onSuccess: () => nudge("hands") });

  /** What a leader may allow or stop for someone who is not a host. */
  function permits(person: Participant | undefined) {
    if (!person || isHost(session, person)) return [];
    const all: { label: string; action: "speak" | "screen"; allowed: boolean }[] = [];
    if (session.kind !== "livestream") {
      const can = mayUse("microphone", person.permissions);
      all.push({
        label: can ? "Revoke mic access" : "Allow mic access",
        action: "speak",
        allowed: !can,
      });
    }
    if (session.kind === "study") {
      const can = mayUse("screen", person.permissions);
      all.push({
        label: can ? "Stop screen share" : "Let share screen",
        action: "screen",
        allowed: !can,
      });
    }
    return all;
  }

  return (
    <>
      {isLeader && waiting.data?.length ? (
        <Section
          title={`Waiting to join (${waiting.data.length})`}
          action={{
            label: "Admit all",
            onPress: () => decide.mutate({ profileId: "all", admit: true }),
          }}
        >
          <Card style={styles.list}>
            {waiting.data.map((person, i) => (
              <Line
                key={person.profileId}
                title={person.displayName}
                last={i === waiting.data.length - 1}
              >
                <Button
                  label="Admit"
                  size="sm"
                  accessibilityHint={person.displayName}
                  disabled={decide.isPending}
                  onPress={() => decide.mutate({ profileId: person.profileId, admit: true })}
                />
                <Button
                  label="Deny"
                  size="sm"
                  variant="ghost"
                  accessibilityHint={person.displayName}
                  disabled={decide.isPending}
                  onPress={() => decide.mutate({ profileId: person.profileId, admit: false })}
                />
              </Line>
            ))}
          </Card>
        </Section>
      ) : null}

      {isLeader ? <MicControls session={session} /> : <MicNotice session={session} />}
      <Problem errors={[decide.error, act.error, lower.error, waiting.error]} />

      {hands.length ? (
        <Section title="Raised hands">
          <Card style={styles.list}>
            {hands.map((hand, i) => (
              <Line
                key={hand.profileId}
                title={`${i + 1}. ${hand.displayName}`}
                last={i === hands.length - 1}
              >
                {isLeader
                  ? permits(people.find((p) => p.identity === hand.profileId))
                      .filter((permit) => permit.allowed)
                      .map(({ label, action, allowed }) => (
                        <Button
                          key={action}
                          label={label}
                          size="sm"
                          variant="secondary"
                          disabled={act.isPending}
                          onPress={() =>
                            act.mutate(
                              { profileId: hand.profileId, action, allowed },
                              { onSuccess: () => lowerHand(hand.profileId) },
                            )
                          }
                        />
                      ))
                  : null}
                {isLeader ? (
                  <Button
                    label="Lower"
                    size="sm"
                    variant="ghost"
                    accessibilityHint={hand.displayName}
                    disabled={lower.isPending}
                    onPress={() => lowerHand(hand.profileId)}
                  />
                ) : null}
              </Line>
            ))}
          </Card>
        </Section>
      ) : null}

      <Section title={`In the room (${people.length})`}>
        <Card style={styles.list}>
          {people.map((person, i) => {
            const profileId = person.identity;
            const name = person.name || "Guest";
            const isMe = profileId === localParticipant.identity;
            return (
              <Line
                key={profileId}
                title={isMe ? `${name} (you)` : name}
                detail={
                  !person.permissions
                    ? "Microphone status unavailable"
                    : !mayUse("microphone", person.permissions)
                      ? "Speaking access blocked"
                      : person.isSpeaking
                        ? "Speaking"
                        : person.isMicrophoneEnabled
                          ? "Mic on"
                          : "Mic off"
                }
                last={i === people.length - 1}
              >
                {isLeader && !isMe ? (
                  open === profileId ? (
                    <>
                      {permits(person).map(({ label, action, allowed }) => (
                        <Button
                          key={action}
                          label={label}
                          size="sm"
                          variant="secondary"
                          disabled={act.isPending}
                          onPress={() => act.mutate({ profileId, action, allowed })}
                        />
                      ))}
                      {person.isMicrophoneEnabled ? (
                        <Button
                          label="Mute"
                          size="sm"
                          variant="secondary"
                          disabled={act.isPending}
                          onPress={() => act.mutate({ profileId, action: "mute" })}
                        />
                      ) : null}
                      <Button
                        label="Remove"
                        size="sm"
                        variant="danger"
                        disabled={act.isPending}
                        onPress={() =>
                          confirm({
                            title: `Remove ${name} from this session?`,
                            body:
                              "They leave the room now. If they ask to join again, they wait " +
                              "until a leader lets them back in.",
                            yes: "Remove",
                            danger: true,
                            onYes: () => act.mutate({ profileId, action: "remove" }),
                          })
                        }
                      />
                      <Button
                        label="Close"
                        size="sm"
                        variant="ghost"
                        onPress={() => setOpen(undefined)}
                      />
                    </>
                  ) : (
                    <Button
                      label="Manage"
                      size="sm"
                      variant="ghost"
                      accessibilityHint={name}
                      onPress={() => setOpen(profileId)}
                    />
                  )
                ) : null}
              </Line>
            );
          })}
        </Card>
      </Section>
    </>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 12 },
  list: { gap: 0, paddingVertical: 4 },
  chat: { flex: 1, paddingHorizontal: 12, paddingBottom: 8, gap: 8 },
  messages: { gap: 12, paddingVertical: 8, flexGrow: 1, justifyContent: "flex-end" },
  message: { alignItems: "flex-start", gap: 3 },
  mine: { alignItems: "flex-end" },
  by: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  author: { fontFamily: fonts.uiSemibold, fontSize: 13 },
  time: { fontFamily: fonts.ui, fontSize: 13 },
  remove: { textDecorationLine: "underline" },
  bubble: {
    maxWidth: "88%",
    borderRadius: radius.card,
    overflow: "hidden",
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontFamily: fonts.ui,
    fontSize: 15,
    lineHeight: 21,
  },
  compose: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  input: {
    flex: 1,
    minHeight: 46,
    maxHeight: 110,
    borderWidth: 1,
    borderRadius: radius.input,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontFamily: fonts.ui,
    fontSize: 16,
  },
  send: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
  },
});
