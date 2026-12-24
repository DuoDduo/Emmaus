import { useRemoteParticipants } from "@livekit/react-native";
import { BookOpen, ChevronDown } from "lucide-react-native";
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
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Select } from "@/components/form";
import { Body, Button, Card, LoadingState, Message, TextField } from "@/components/ui";
import { usePassage, useTranslations } from "@/features/bible/api";
import { useChurchSlug } from "@/features/church/church-slug";
import { errorMessage } from "@/lib/api-client";
import { fonts, radius, useTheme } from "@/lib/theme";
import { canLead, useIsLeader, useRoomMessages } from "./messages";

const NOT_SENT = "The room did not get that. Check your connection and try again.";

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
  /** This reader's own translation. */
  chosen: string;
  choose: (id: string) => void;
  /** Leaders: put a passage on every screen, or take it off. Both throw if not sent. */
  show: (reference: string) => Promise<void>;
  stop: () => Promise<void>;
  /** How many others have it on screen, out of everyone else here. */
  seen: number;
  total: number;
}

const Context = createContext<SharedScripture | null>(null);

function useSharedScripture(): SharedScripture {
  const value = useContext(Context);
  if (!value) throw new Error("useSharedScripture needs <SharedScriptureProvider>");
  return value;
}

/**
 * The passage a leader is showing the room, exactly as on the website: `bible.goto` puts it
 * on every screen in the presenter's translation, `bible.clear` takes it off, and each
 * screen answers `bible.seen`. Screens ignore the first two from anyone who does not lead.
 * Whoever showed it sends it again when someone joins late or they change translation.
 */
export function SharedScriptureProvider({ children }: { children: ReactNode }) {
  const isLeader = useIsLeader();
  const others = useRemoteParticipants();
  const [chosen, setChosen] = useState("");
  const [showing, setShowing] = useState<string | null>(null);
  const [translation, setTranslation] = useState("");
  const [shownBy, setShownBy] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);
  const [seenBy, setSeenBy] = useState<Set<string>>(new Set());
  // The passage this person sent, so only they send it again to people who join late.
  const mine = useRef<string | null>(null);

  const { broadcast } = useRoomMessages((message, sender) => {
    if (message.type === "bible.goto" && canLead(sender)) {
      mine.current = null;
      setShowing(message.reference);
      setTranslation(message.bible ?? "");
      setShownBy(sender?.name || "A leader");
      setHidden(false);
      broadcast({ type: "bible.seen", reference: message.reference }).catch(() => undefined);
    }
    if (message.type === "bible.clear" && canLead(sender)) {
      mine.current = null;
      setShowing(null);
    }
    if (message.type === "bible.seen" && isLeader && sender) {
      if (message.reference !== mine.current) return;
      setSeenBy((all) => new Set(all).add(sender.identity));
    }
  });

  const resend = useCallback(
    (bible: string) => {
      if (!mine.current) return;
      broadcast({ type: "bible.goto", reference: mine.current, bible }).catch(() => undefined);
    },
    [broadcast],
  );

  // Someone joined after the passage went out: send it again so they get it too.
  const count = others.length;
  const lastCount = useRef(count);
  useEffect(() => {
    const joined = count > lastCount.current;
    lastCount.current = count;
    if (joined) resend(chosen);
  }, [count, resend, chosen]);

  const choose = useCallback(
    (id: string) => {
      setChosen(id);
      if (!mine.current) return;
      // Switching while showing: every screen switches with the presenter.
      setTranslation(id);
      resend(id);
    },
    [resend],
  );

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

  const total = count;
  const seen = others.filter((person) => seenBy.has(person.identity)).length;
  const value = useMemo(
    () => ({
      showing,
      translation,
      shownBy,
      hidden,
      setHidden,
      chosen,
      choose,
      show,
      stop,
      seen,
      total,
    }),
    [showing, translation, shownBy, hidden, chosen, choose, show, stop, seen, total],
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
function PassageText({ reference, bible }: { reference: string; bible: string }) {
  const t = useTheme();
  const passage = usePassage(useChurchSlug(), reference, bible || undefined);
  if (!reference) return null;
  if (passage.isPending) return <LoadingState label="Opening the passage…" />;
  if (passage.isError) return <Message text={errorMessage(passage.error)} />;
  return (
    <>
      <Text style={[styles.words, { color: t.text }]}>{passage.data.text}</Text>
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
  const { showing, translation, shownBy, seen, total } = scripture;
  const passage = usePassage(useChurchSlug(), showing ?? "", translation || undefined);
  const name = useTranslationName(passage.data?.bibleId);
  const { sending, error, run } = useSending();
  if (!showing) return null;
  const title = passage.data?.reference || showing;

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

  return (
    <View style={[styles.stage, { backgroundColor: t.surface, borderColor: t.line }]}>
      <View style={[styles.head, { borderBottomColor: t.line }]}>
        <View style={styles.flex}>
          <Text style={[styles.small, { color: t.text2 }]}>
            {shownBy === null
              ? total === 0
                ? "You're showing everyone · Nobody else is here yet"
                : `You're showing everyone · On ${seen} of ${total} screens`
              : `${shownBy} is showing`}
          </Text>
          <Text
            accessibilityRole="header"
            accessibilityLiveRegion="polite"
            style={[styles.title, { color: t.text }]}
          >
            {title}
            {name ? ` · ${name}` : ""}
          </Text>
        </View>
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
      <ScrollView key={showing} contentContainerStyle={styles.text}>
        <PassageText reference={showing} bible={translation} />
      </ScrollView>
      {isLeader ? (
        <View style={styles.foot}>
          <Message text={error} />
          <Button
            label="Stop showing"
            size="sm"
            variant="secondary"
            busy={sending}
            onPress={() => void run(scripture.stop)}
          />
        </View>
      ) : null}
    </View>
  );
}

/** The Bible tab: follows what a leader shows, or reads any passage; leaders send one. */
export function BiblePanel({ initial }: { initial: string | null }) {
  const t = useTheme();
  const isLeader = useIsLeader();
  const scripture = useSharedScripture();
  const { showing, shownBy, seen, total } = scripture;
  const translations = useTranslations(useChurchSlug()).data;
  const [reference, setReference] = useState(initial ?? "");
  const [draft, setDraft] = useState("");
  const { sending, error, run } = useSending();
  const following = showing !== null && reference === showing;
  const name = useTranslationName(scripture.translation || translations?.defaultId);

  // Follow whatever a leader shows the room.
  useEffect(() => {
    if (showing) setReference(showing);
  }, [showing]);

  const next = draft.trim();
  return (
    <Card style={styles.panel}>
      {following && shownBy !== null ? (
        <Body muted>
          Reading in {shownBy}'s translation{name ? ` (${name})` : ""} while they show it.
        </Body>
      ) : translations && translations.translations.length > 1 ? (
        <Select
          label="Translation"
          value={scripture.chosen || translations.defaultId || ""}
          onChange={scripture.choose}
          options={translations.translations.map((x) => ({ value: x.id, label: x.name }))}
        />
      ) : null}

      <TextField
        label={showing && isLeader ? "Show another passage" : "Go to passage"}
        input={{
          value: draft,
          onChangeText: setDraft,
          maxLength: 60,
          autoCorrect: false,
          placeholder: "Luke 24:13-35",
        }}
      />
      <View style={styles.row}>
        {isLeader ? (
          <Button
            label="Show everyone"
            size="sm"
            disabled={next.length < 2}
            busy={sending}
            onPress={() =>
              void run(async () => {
                await scripture.show(next);
                setDraft("");
              })
            }
          />
        ) : null}
        <Button
          label={isLeader ? "Only read it here" : "Read"}
          size="sm"
          variant="secondary"
          disabled={next.length < 2}
          onPress={() => {
            setReference(next);
            setDraft("");
          }}
        />
        {showing && !following ? (
          <Button
            label={`Back to ${showing}`}
            size="sm"
            variant="ghost"
            onPress={() => setReference(showing)}
          />
        ) : null}
      </View>
      {isLeader && showing ? (
        <>
          <Body muted>
            {shownBy !== null
              ? `${shownBy} is showing ${showing}. Showing another passage takes over from them.`
              : total === 0
                ? `Showing ${showing}. People who join get it automatically.`
                : seen >= total
                  ? `${showing} is on everyone's screen.`
                  : `${showing} is on ${seen} of ${total} screens so far.`}
          </Body>
          <Button
            label="Stop showing"
            size="sm"
            variant="secondary"
            disabled={sending}
            onPress={() => void run(scripture.stop)}
          />
        </>
      ) : null}
      <Message text={error} />

      <Text accessibilityRole="header" style={[styles.title, { color: t.text }]}>
        {reference || "No passage yet"}
      </Text>
      <PassageText
        reference={reference}
        bible={following ? scripture.translation : scripture.chosen}
      />
    </Card>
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
  stage: {
    position: "absolute",
    top: 8,
    right: 8,
    bottom: 8,
    left: 8,
    borderWidth: 1,
    borderRadius: radius.card,
    overflow: "hidden",
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderBottomWidth: 1,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 8,
  },
  hide: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  text: { padding: 16, gap: 12 },
  foot: { padding: 8, gap: 6, alignItems: "flex-start" },
  panel: { padding: 16, gap: 12 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
