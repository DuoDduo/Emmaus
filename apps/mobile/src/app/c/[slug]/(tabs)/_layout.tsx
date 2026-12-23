import { Tabs } from "expo-router";
import {
  BookOpen,
  CalendarDays,
  Clapperboard,
  House,
  Users,
  type LucideIcon,
} from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChurchHeader } from "@/features/church/church-header";
import { useChurchSlug } from "@/features/church/church-slug";
import { fonts, radius, useTheme } from "@/lib/theme";

const TABS: { name: string; title: string; icon: LucideIcon }[] = [
  { name: "index", title: "Home", icon: House },
  { name: "schedule", title: "Schedule", icon: CalendarDays },
  { name: "bible", title: "Bible", icon: BookOpen },
  { name: "library", title: "Library", icon: Clapperboard },
  { name: "people", title: "People", icon: Users },
];

/** The church's five tabs: the same pages, order and icons as the website's phone bar. */
export default function ChurchTabs() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const slug = useChurchSlug();

  return (
    <Tabs
      screenOptions={{
        header: () => <ChurchHeader slug={slug} />,
        sceneStyle: { backgroundColor: t.bg },
        tabBarStyle: {
          height: 64 + insets.bottom,
          paddingTop: 6,
          backgroundColor: t.surface,
          borderTopColor: t.line,
          elevation: 0,
        },
        tabBarActiveTintColor: t.text,
        tabBarInactiveTintColor: t.text2,
        tabBarLabelStyle: { fontFamily: fonts.uiSemibold, fontSize: 12, marginTop: 3 },
      }}
    >
      {TABS.map(({ name, title, icon: Icon }) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title,
            tabBarIcon: ({ color, focused }) => (
              <View style={[styles.pill, focused && { backgroundColor: t.chip }]}>
                <Icon color={color} size={20} />
              </View>
            ),
          }}
        />
      ))}
    </Tabs>
  );
}

const styles = StyleSheet.create({
  pill: {
    width: 48,
    height: 28,
    borderRadius: radius.chip,
    alignItems: "center",
    justifyContent: "center",
  },
});
