import { router } from "expo-router";
import { ChevronDown, ChevronUp } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Body, Button, PageTitle, Screen } from "@/components/ui";
import { useAuth } from "@/features/auth/auth-provider";
import { QUESTIONS } from "@/features/support/questions";
import { fonts, useTheme } from "@/lib/theme";

/** Questions and answers. Open to everyone, signed in or not. */
export default function Help() {
  const { session } = useAuth();
  const [open, setOpen] = useState<string>();
  return (
    <Screen>
      <PageTitle
        eyebrow="Help"
        title="Questions and help"
        intro="Short answers to what people ask most."
      />
      <View style={styles.list}>
        {QUESTIONS.map(({ question, answer }) => (
          <Item
            key={question}
            question={question}
            answer={answer}
            open={open === question}
            onToggle={() => setOpen(open === question ? undefined : question)}
          />
        ))}
      </View>
      {session ? (
        <View style={styles.more}>
          <Body>Still stuck? Ask the Emmaus team and follow the answer here in the app.</Body>
          <Button label="Ask the Emmaus team" onPress={() => router.push("/support")} />
        </View>
      ) : (
        <Body muted>Still stuck? Sign in, and you can ask the Emmaus team from the app.</Body>
      )}
    </Screen>
  );
}

function Item({
  question,
  answer,
  open,
  onToggle,
}: {
  question: string;
  answer: string;
  open: boolean;
  onToggle: () => void;
}) {
  const t = useTheme();
  const Arrow = open ? ChevronUp : ChevronDown;
  return (
    <View style={[styles.item, { borderBottomColor: t.line }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        style={styles.question}
      >
        <Text style={[styles.questionText, { color: t.text }]}>{question}</Text>
        <Arrow color={t.text2} size={20} />
      </Pressable>
      {open ? (
        <Body muted style={styles.answer}>
          {answer}
        </Body>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { marginTop: -28 },
  item: { borderBottomWidth: 1 },
  question: {
    minHeight: 58,
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingVertical: 14,
  },
  questionText: { flex: 1, fontFamily: fonts.uiSemibold, fontSize: 16, lineHeight: 23 },
  answer: { paddingBottom: 18 },
  more: { gap: 14 },
});
