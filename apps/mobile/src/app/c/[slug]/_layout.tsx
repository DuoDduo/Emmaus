import { Redirect, Stack, useLocalSearchParams } from "expo-router";
import { ChurchSlugProvider } from "@/features/church/church-slug";
import { fonts, useTheme } from "@/lib/theme";

const ADMIN_SCREENS = [
  "admin/sessions/index",
  "admin/sessions/new",
  "admin/sessions/[id]",
  "admin/announcements",
  "admin/members",
  "admin/groups",
  "admin/reports",
  "admin/branding",
  "admin/messages",
  "admin/settings",
  "admin/audit",
];

/** Someone sent straight to a session or a notice still has the tabs behind it. */
export const unstable_settings = { anchor: "(tabs)" };

/**
 * Inside one church: the tabs (home, schedule, Bible, library, people) and the screens
 * that open on top of them. Every API call below uses the church in the address
 * (/orgs/{slug}/...), and the server checks the person belongs to it.
 */
export default function ChurchLayout() {
  const t = useTheme();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  if (!slug) return <Redirect href="/churches" />;
  return (
    <ChurchSlugProvider slug={slug}>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: t.bg },
          headerTintColor: t.text,
          headerTitleStyle: { fontFamily: fonts.uiSemibold },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: t.bg },
          headerBackButtonDisplayMode: "minimal",
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="sessions/[id]" options={{ title: "Session" }} />
        <Stack.Screen name="recordings/[id]" options={{ title: "Recording" }} />
        <Stack.Screen name="notifications" options={{ title: "" }} />
        {/* Swiping back must not drop someone out of a live room. */}
        <Stack.Screen name="room/[id]" options={{ headerShown: false, gestureEnabled: false }} />
        {ADMIN_SCREENS.map((name) => (
          <Stack.Screen key={name} name={name} options={{ title: "Manage" }} />
        ))}
      </Stack>
    </ChurchSlugProvider>
  );
}
