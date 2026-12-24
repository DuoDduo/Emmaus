import { createContext, useContext, useState, type ComponentType, type ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { fonts, palette, radius, useTheme } from "@/lib/theme";

/** Set by the tab bar, which already keeps its pages clear of the phone's own buttons. */
export const AboveTabBar = createContext(false);

/** A page: brand background, safe-area padding, scrolls, optional pull to refresh. */
export function Screen({
  children,
  refreshing,
  onRefresh,
  edges,
}: {
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  edges?: ("top" | "bottom")[];
}) {
  const t = useTheme();
  const aboveTabBar = useContext(AboveTabBar);
  return (
    <SafeAreaView
      edges={edges ?? (aboveTabBar ? [] : ["bottom"])}
      style={{ flex: 1, backgroundColor: t.bg }}
    >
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

/** The small line above a heading, with the lime and forest dots. */
export function Eyebrow({ children }: { children: string }) {
  const t = useTheme();
  return (
    <View style={styles.eyebrow}>
      <View style={styles.dots}>
        <View style={[styles.eyebrowDot, { backgroundColor: palette.lime }]} />
        <View style={[styles.eyebrowDot, styles.secondDot, { backgroundColor: t.action }]} />
      </View>
      <Text style={[styles.eyebrowText, { color: t.text }]}>{children}</Text>
    </View>
  );
}

/** The top of a page: heading, one line of explanation, then a rule. */
export function PageTitle({
  eyebrow,
  title,
  intro,
}: {
  eyebrow?: string;
  title: string;
  intro?: string;
}) {
  const t = useTheme();
  return (
    <View style={[styles.pageTitle, { borderBottomColor: t.line }]}>
      {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
      <Title>{title}</Title>
      {intro ? <Body muted>{intro}</Body> : null}
    </View>
  );
}

/** A heading inside a page, with an optional link on the right. */
export function SectionTitle({
  title,
  action,
}: {
  title: string;
  action?: { label: string; onPress: () => void };
}) {
  const t = useTheme();
  return (
    <View style={styles.sectionHead}>
      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: t.text }]}>
        {title}
      </Text>
      {action ? (
        <Pressable accessibilityRole="button" hitSlop={12} onPress={action.onPress}>
          <Text style={[styles.sectionAction, { color: t.link }]}>{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Italic heading words with the brand's lime marker behind the lower part of each line.
 * Measured line by line, so it still fits when the words wrap or the text is enlarged. */
export function Highlight({ children, style }: { children: string; style: TextStyle }) {
  const t = useTheme();
  const [lines, setLines] = useState<{ x: number; y: number; width: number; height: number }[]>(
    [],
  );
  return (
    <View>
      {lines.map((line, i) => (
        <View
          key={i}
          style={{
            position: "absolute",
            left: line.x,
            top: line.y + line.height * 0.62,
            width: line.width,
            height: line.height * 0.38,
            backgroundColor: t.dark ? "rgba(200,240,74,0.28)" : palette.lime,
          }}
        />
      ))}
      <Text
        onTextLayout={(event) => setLines(event.nativeEvent.lines)}
        style={[style, { fontFamily: fonts.displayItalic, color: t.text }]}
      >
        {children}
      </Text>
    </View>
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

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "lg";
export type Icon = ComponentType<{ size?: number; color?: string }>;

/** A button. Primary is forest (lime in dark mode), secondary outlined, ghost text only. */
export function Button({
  label,
  onPress,
  variant = "primary",
  size = "md",
  icon: IconBefore,
  iconAfter: IconAfter,
  disabled,
  busy,
  accessibilityHint,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: Icon;
  iconAfter?: Icon;
  disabled?: boolean;
  busy?: boolean;
  accessibilityHint?: string;
}) {
  const t = useTheme();
  const inactive = disabled || busy;
  const look = {
    primary: { bg: t.action, fg: t.onAction, border: t.action },
    secondary: { bg: t.surface, fg: t.text, border: t.line },
    ghost: { bg: "transparent", fg: t.text, border: "transparent" },
    danger: { bg: t.error, fg: t.onError, border: t.error },
  }[variant];
  const iconSize = size === "sm" ? 16 : 18;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy }}
      accessibilityHint={accessibilityHint}
      disabled={inactive}
      hitSlop={size === "sm" ? 4 : 0}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        SIZES[size].box,
        { backgroundColor: look.bg, borderColor: look.border },
        { opacity: inactive ? 0.5 : pressed ? 0.85 : 1 },
      ]}
    >
      {busy ? (
        <ActivityIndicator color={look.fg} />
      ) : (
        <>
          {IconBefore ? <IconBefore size={iconSize} color={look.fg} /> : null}
          <Text style={[styles.buttonText, SIZES[size].text, { color: look.fg }]}>{label}</Text>
          {IconAfter ? <IconAfter size={iconSize} color={look.fg} /> : null}
        </>
      )}
    </Pressable>
  );
}

const SIZES = {
  sm: { box: { minHeight: 40, paddingHorizontal: 16 }, text: { fontSize: 14 } },
  md: { box: { minHeight: 46, paddingHorizontal: 20 }, text: { fontSize: 16 } },
  lg: { box: { minHeight: 52, paddingHorizontal: 28 }, text: { fontSize: 18 } },
} as const;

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
    live: { bg: t.action, fg: t.onAction },
  }[tone];
  return (
    <View style={[styles.badge, { backgroundColor: colors.bg }]}>
      <Text style={[styles.badgeText, { color: colors.fg }]}>{label}</Text>
    </View>
  );
}

/** A white (night in dark mode) panel with a hairline border. */
export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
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

/** Shown when there is nothing to list yet. `children` are the next steps. */
export function EmptyState({
  title,
  message,
  children,
}: {
  title: string;
  message: string;
  children?: ReactNode;
}) {
  const t = useTheme();
  return (
    <View style={[styles.empty, { borderColor: t.line }]}>
      <Text style={[styles.stateTitle, styles.center, { color: t.text }]}>{title}</Text>
      <Body muted style={styles.center}>
        {message}
      </Body>
      {children ? <View style={styles.emptyActions}>{children}</View> : null}
    </View>
  );
}

/** A labelled text input. Pass TextInput props through `input`. */
export function TextField({
  label,
  hint,
  input,
}: {
  label: string;
  hint?: string;
  input: TextInputProps;
}) {
  const t = useTheme();
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: t.text }]}>{label}</Text>
      <TextInput
        placeholderTextColor={t.text2}
        accessibilityLabel={label}
        {...input}
        style={[
          styles.input,
          { color: t.text, borderColor: t.line, backgroundColor: t.surface },
          input.multiline && styles.multiline,
          input.style,
        ]}
      />
      {hint ? <Text style={[styles.hint, { color: t.text2 }]}>{hint}</Text> : null}
    </View>
  );
}

/** Two or three choices side by side, e.g. "Email code | Password". */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  const t = useTheme();
  return (
    <View
      accessibilityRole="tablist"
      style={[styles.segmented, { backgroundColor: t.panel, borderColor: t.line }]}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={[styles.segment, selected && { backgroundColor: t.surface }]}
          >
            <Text
              style={[
                styles.segmentText,
                { color: selected ? t.text : t.text2 },
                selected && { fontFamily: fonts.uiSemibold },
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A short message under a form: red for errors, green for success. */
export function Message({ text, tone = "error" }: { text?: string; tone?: "error" | "ok" }) {
  const t = useTheme();
  if (!text) return null;
  return (
    <Text
      accessibilityRole={tone === "error" ? "alert" : "text"}
      accessibilityLiveRegion="polite"
      style={[styles.message, { color: tone === "error" ? t.error : t.success }]}
    >
      {text}
    </Text>
  );
}

/** A text-only button, for secondary actions like "Forgot your password?". */
export function TextLink({ label, onPress }: { label: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={10} style={styles.link}>
      <Text style={[styles.linkText, { color: t.link }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { fontFamily: fonts.uiSemibold, fontSize: 14, lineHeight: 19 },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: radius.input,
    paddingHorizontal: 16,
    fontFamily: fonts.ui,
    fontSize: 16,
  },
  multiline: { minHeight: 112, paddingVertical: 12, textAlignVertical: "top" },
  hint: { fontFamily: fonts.ui, fontSize: 13, lineHeight: 18 },
  segmented: { flexDirection: "row", borderRadius: radius.button, borderWidth: 1, padding: 4 },
  segment: {
    flex: 1,
    minHeight: 40,
    borderRadius: radius.button,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentText: { fontFamily: fonts.uiMedium, fontSize: 15 },
  message: { fontFamily: fonts.uiMedium, fontSize: 15, lineHeight: 21 },
  link: { alignSelf: "flex-start", paddingVertical: 4 },
  linkText: { fontFamily: fonts.uiSemibold, fontSize: 15, lineHeight: 21 },
  screen: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 40, gap: 28, flexGrow: 1 },
  title: { fontFamily: fonts.display, fontSize: 28, lineHeight: 34, letterSpacing: -0.28 },
  pageTitle: { gap: 8, paddingBottom: 24, borderBottomWidth: 1 },
  eyebrow: { flexDirection: "row", alignItems: "center", gap: 8 },
  eyebrowText: { flexShrink: 1, fontFamily: fonts.uiSemibold, fontSize: 13, lineHeight: 18 },
  dots: { flexDirection: "row" },
  eyebrowDot: { width: 12, height: 12, borderRadius: 6 },
  secondDot: { marginLeft: -4 },
  sectionHead: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: 16,
  },
  sectionTitle: {
    flexShrink: 1,
    fontFamily: fonts.uiSemibold,
    fontSize: 18,
    lineHeight: 24,
  },
  sectionAction: { fontFamily: fonts.uiSemibold, fontSize: 14, lineHeight: 19 },
  body: { fontFamily: fonts.ui, fontSize: 16, lineHeight: 24 },
  button: {
    flexDirection: "row",
    gap: 8,
    borderWidth: 1,
    borderRadius: radius.button,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { fontFamily: fonts.uiSemibold },
  badge: {
    borderRadius: radius.chip,
    paddingHorizontal: 10,
    paddingVertical: 4,
    alignSelf: "flex-start",
  },
  badgeText: {
    fontFamily: fonts.uiSemibold,
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  card: { borderRadius: radius.card, borderWidth: 1, padding: 20, gap: 16 },
  state: { alignItems: "center", justifyContent: "center", gap: 12, paddingVertical: 40 },
  empty: {
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderStyle: "dashed",
    borderRadius: radius.card,
    paddingVertical: 40,
    paddingHorizontal: 24,
  },
  emptyActions: { alignSelf: "stretch", gap: 10, marginTop: 12 },
  stateTitle: { fontFamily: fonts.display, fontSize: 18, lineHeight: 24 },
  center: { textAlign: "center" },
});
