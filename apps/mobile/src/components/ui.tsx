import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { fonts, radius, useTheme } from "@/lib/theme";

/** A page: brand background, safe-area padding, scrolls, optional pull to refresh. */
export function Screen({
  children,
  refreshing,
  onRefresh,
  edges = ["bottom"],
}: {
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  edges?: ("top" | "bottom")[];
}) {
  const t = useTheme();
  return (
    <SafeAreaView edges={edges} style={{ flex: 1, backgroundColor: t.bg }}>
      <ScrollView
        contentContainerStyle={styles.screen}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={Boolean(refreshing)}
              onRefresh={onRefresh}
              tintColor={t.text2}
            />
          ) : undefined
        }
      >
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

/** A page heading in Fraunces. */
export function Title({ children }: { children: ReactNode }) {
  const t = useTheme();
  return (
    <Text accessibilityRole="header" style={[styles.title, { color: t.text }]}>
      {children}
    </Text>
  );
}

/** Body text; `muted` for secondary lines. */
export function Body({
  children,
  muted,
  style,
}: {
  children: ReactNode;
  muted?: boolean;
  style?: StyleProp<TextStyle>;
}) {
  const t = useTheme();
  return <Text style={[styles.body, { color: muted ? t.text2 : t.text }, style]}>{children}</Text>;
}

/** A button. Primary is forest (lime in dark mode); secondary is outlined. */
export function Button({
  label,
  onPress,
  variant = "primary",
  disabled,
  busy,
  accessibilityHint,
}: {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary";
  disabled?: boolean;
  busy?: boolean;
  accessibilityHint?: string;
}) {
  const t = useTheme();
  const primary = variant === "primary";
  const inactive = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy }}
      accessibilityHint={accessibilityHint}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        primary
          ? { backgroundColor: t.action }
          : { backgroundColor: "transparent", borderWidth: 1, borderColor: t.line },
        { opacity: inactive ? 0.55 : pressed ? 0.85 : 1 },
      ]}
    >
      {busy ? (
        <ActivityIndicator color={primary ? t.onAction : t.text} />
      ) : (
        <Text style={[styles.buttonText, { color: primary ? t.onAction : t.text }]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

/** A small rounded label, e.g. a role or "Live". */
export function Badge({
  label,
  tone = "neutral",
}: {
  label: string;
  tone?: "neutral" | "warning" | "live" | "error";
}) {
  const t = useTheme();
  const colors = {
    neutral: { bg: t.chip, fg: t.text },
    warning: { bg: t.chip, fg: t.warning },
    error: { bg: t.chip, fg: t.error },
    live: { bg: t.accent, fg: t.onAccent },
  }[tone];
  return (
    <View style={[styles.badge, { backgroundColor: colors.bg }]}>
      <Text style={[styles.badgeText, { color: colors.fg }]}>{label}</Text>
    </View>
  );
}

/** A white (night in dark mode) panel with a hairline border. */
export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const t = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: t.surface, borderColor: t.line }, style]}>
      {children}
    </View>
  );
}

/** Shown while something loads. */
export function LoadingState({ label = "Loading…" }: { label?: string }) {
  const t = useTheme();
  return (
    <View style={styles.state} accessibilityLiveRegion="polite">
      <ActivityIndicator color={t.text2} />
      <Body muted>{label}</Body>
    </View>
  );
}

/** Shown when something failed, with the reason and a way to try again. */
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const t = useTheme();
  return (
    <View style={styles.state} accessibilityLiveRegion="polite">
      <Text style={[styles.stateTitle, { color: t.text }]}>Something went wrong</Text>
      <Body muted style={styles.center}>
        {message}
      </Body>
      {onRetry ? <Button label="Try again" variant="secondary" onPress={onRetry} /> : null}
    </View>
  );
}

/** Shown when there is nothing to list yet. */
export function EmptyState({ title, message }: { title: string; message: string }) {
  const t = useTheme();
  return (
    <View style={styles.state}>
      <Text style={[styles.stateTitle, { color: t.text }]}>{title}</Text>
      <Body muted style={styles.center}>
        {message}
      </Body>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { padding: 20, gap: 16, flexGrow: 1 },
  title: { fontFamily: fonts.display, fontSize: 30, lineHeight: 36 },
  body: { fontFamily: fonts.ui, fontSize: 16, lineHeight: 23 },
  button: {
    minHeight: 50,
    borderRadius: radius.button,
    paddingHorizontal: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { fontFamily: fonts.uiSemibold, fontSize: 16 },
  badge: {
    borderRadius: radius.chip,
    paddingHorizontal: 10,
    paddingVertical: 3,
    alignSelf: "flex-start",
  },
  badgeText: { fontFamily: fonts.uiSemibold, fontSize: 12 },
  card: { borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, padding: 16 },
  state: { alignItems: "center", justifyContent: "center", gap: 12, paddingVertical: 48 },
  stateTitle: { fontFamily: fonts.display, fontSize: 20 },
  center: { textAlign: "center" },
});
