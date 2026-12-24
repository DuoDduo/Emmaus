import { router } from "expo-router";
import { UserRound } from "lucide-react-native";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { EmmausSymbol } from "@/components/logo";
import { Body, Button, Eyebrow, Highlight } from "@/components/ui";
import { fonts, useTheme } from "@/lib/theme";

/** The front door for people who are signed out: join, sign in, or bring a church. */
export default function Welcome() {
  const t = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
      <ScrollView contentContainerStyle={styles.page}>
        <EmmausSymbol size={64} />
        <Eyebrow>Inspired by Luke 24 · for churches of every size</Eyebrow>
        <View accessible accessibilityRole="header">
          <Text style={[styles.headline, { color: t.text }]}>Gather your church online.</Text>
          <Highlight style={styles.headline}>Walk the Word together.</Highlight>
        </View>
        <Body muted>
          One account for everyone: take part in your church, or register your church.
        </Body>
      </ScrollView>
      <View style={styles.actions}>
        <Button
          label="Join your church"
          size="lg"
          icon={UserRound}
          onPress={() => router.push("/sign-up")}
        />
        <Button
          label="Sign in"
          size="lg"
          variant="secondary"
          onPress={() => router.push("/sign-in")}
        />
        <Text style={[styles.leading, { color: t.text2 }]}>
          Leading a church?{" "}
          <Text
            accessibilityRole="link"
            onPress={() => router.push({ pathname: "/sign-up", params: { as: "church" } })}
            style={[styles.bring, { color: t.link }]}
          >
            Bring your church
          </Text>
        </Text>
        <Text style={[styles.leading, { color: t.text2 }]}>
          Got a link to a session?{" "}
          <Text
            accessibilityRole="link"
            onPress={() => router.push("/open-link")}
            style={[styles.bring, { color: t.link }]}
          >
            Open it here
          </Text>
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, justifyContent: "center", gap: 20, paddingHorizontal: 24, paddingTop: 24 },
  headline: { fontFamily: fonts.display, fontSize: 40, lineHeight: 46, letterSpacing: -0.4 },
  actions: { paddingHorizontal: 24, paddingTop: 16, paddingBottom: 16, gap: 12 },
  leading: {
    fontFamily: fonts.ui,
    fontSize: 14,
    lineHeight: 24,
    textAlign: "center",
    paddingTop: 6,
  },
  bring: { fontFamily: fonts.uiSemibold },
});
