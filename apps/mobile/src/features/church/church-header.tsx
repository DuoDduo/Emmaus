import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import {
  Bell,
  Church,
  CircleHelp,
  LifeBuoy,
  LogOut,
  Moon,
  Sun,
  UserRound,
  type LucideIcon,
} from "lucide-react-native";
import { useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChurchMark } from "@/components/church-mark";
import { EmmausSymbol } from "@/components/logo";
import { useAuth } from "@/features/auth/auth-provider";
import { useChurchView, useMe } from "@/features/church/api";
import { useUnreadCount } from "@/features/notifications/api";
import { env } from "@/lib/env";
import { fonts, radius, useTheme } from "@/lib/theme";
import { setThemeChoice } from "@/lib/theme-choice";

const BAR = 64;

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}

/** The top of every church tab: Emmaus, the church, notifications and the person's menu. */
export function ChurchHeader({ slug }: { slug: string }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const church = useChurchView(slug).data;
  const me = useMe().data;
  const unread = useUnreadCount(slug).data?.count ?? 0;
  const [open, setOpen] = useState(false);

  return (
    <View
      style={{
        paddingTop: insets.top,
        backgroundColor: t.surface,
        borderBottomColor: t.line,
        borderBottomWidth: 1,
      }}
    >
      {/* The church's own colour, in a thin strip. */}
      <View style={[styles.strip, { backgroundColor: church?.brandColor ?? t.action }]} />
      <View style={styles.bar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Your churches"
          onPress={() => router.dismissTo("/churches")}
          style={styles.symbol}
        >
          <EmmausSymbol size={28} />
        </Pressable>
        <Text style={[styles.slash, { color: t.line }]}>/</Text>
        <View style={styles.church}>
          {church ? <ChurchMark church={church} size={30} /> : null}
          <Text numberOfLines={1} style={[styles.name, { color: t.text }]}>
            {church?.name ?? ""}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={unread ? `Notifications, ${unread} unread` : "Notifications"}
          onPress={() => router.push({ pathname: "/c/[slug]/notifications", params: { slug } })}
          style={styles.bell}
        >
          <Bell color={t.text} size={20} />
          {unread ? (
            <View style={[styles.count, { backgroundColor: t.accent }]}>
              <Text maxFontSizeMultiplier={1.2} style={[styles.countText, { color: t.onAccent }]}>
                {unread > 99 ? "99+" : unread}
              </Text>
            </View>
          ) : null}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Your menu"
          onPress={() => setOpen(true)}
          style={[styles.avatar, { backgroundColor: t.chip }]}
        >
          {me ? (
            <Text maxFontSizeMultiplier={1.2} style={[styles.initials, { color: t.text }]}>
              {initialsOf(me.displayName)}
            </Text>
          ) : (
            <UserRound color={t.text} size={18} />
          )}
        </Pressable>
      </View>
      <PersonMenu
        open={open}
        top={insets.top + BAR + 6}
        name={me?.displayName}
        email={me?.email}
        onClose={() => setOpen(false)}
      />
    </View>
  );
}

function PersonMenu({
  open,
  top,
  name,
  email,
  onClose,
}: {
  open: boolean;
  top: number;
  name?: string;
  email?: string | null;
  onClose: () => void;
}) {
  const t = useTheme();
  const { signOut } = useAuth();
  const items: { label: string; icon: LucideIcon; run: () => void }[] = [
    { label: "Your account", icon: UserRound, run: () => router.push("/account") },
    { label: "Your churches", icon: Church, run: () => router.dismissTo("/churches") },
    {
      label: "Help and support",
      icon: LifeBuoy,
      run: () => void WebBrowser.openBrowserAsync(`${env.webUrl}/help`),
    },
    {
      label: "Questions and answers",
      icon: CircleHelp,
      run: () => void WebBrowser.openBrowserAsync(`${env.webUrl}/faq`),
    },
    {
      label: t.dark ? "Light theme" : "Dark theme",
      icon: t.dark ? Sun : Moon,
      run: () => setThemeChoice(t.dark ? "light" : "dark"),
    },
    { label: "Sign out", icon: LogOut, run: () => void signOut() },
  ];

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close menu" onPress={onClose} style={styles.backdrop}>
        <View
          accessibilityViewIsModal
          style={[styles.menu, { top, backgroundColor: t.surface, borderColor: t.line }]}
        >
          {name ? (
            <View style={[styles.person, { borderBottomColor: t.line }]}>
              <Text style={[styles.personName, { color: t.text }]}>{name}</Text>
              {email ? <Text style={[styles.email, { color: t.text2 }]}>{email}</Text> : null}
            </View>
          ) : null}
          {items.map(({ label, icon: Icon, run }) => (
            <Pressable
              key={label}
              accessibilityRole="menuitem"
              onPress={() => {
                onClose();
                run();
              }}
              style={({ pressed }) => [styles.item, pressed && { backgroundColor: t.panel }]}
            >
              <Icon color={t.text2} size={18} />
              <Text style={[styles.itemText, { color: t.text }]}>{label}</Text>
            </Pressable>
          ))}
        </View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  strip: { height: 2 },
  bar: { height: BAR, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 16 },
  symbol: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  slash: { fontFamily: fonts.ui, fontSize: 26, lineHeight: 32 },
  church: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 8 },
  name: { flexShrink: 1, fontFamily: fonts.display, fontSize: 18, lineHeight: 24 },
  bell: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  count: {
    position: "absolute",
    top: 4,
    right: 2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  countText: { fontFamily: fonts.uiBold, fontSize: 11 },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  initials: { fontFamily: fonts.uiSemibold, fontSize: 14 },
  backdrop: { flex: 1, backgroundColor: "rgba(16,35,26,0.25)" },
  menu: {
    position: "absolute",
    right: 16,
    width: 264,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 6,
  },
  person: { paddingHorizontal: 12, paddingVertical: 10, marginBottom: 4, borderBottomWidth: 1 },
  personName: { fontFamily: fonts.uiSemibold, fontSize: 15 },
  email: { fontFamily: fonts.ui, fontSize: 13 },
  item: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    borderRadius: radius.input,
  },
  itemText: { fontFamily: fonts.uiMedium, fontSize: 15 },
});
