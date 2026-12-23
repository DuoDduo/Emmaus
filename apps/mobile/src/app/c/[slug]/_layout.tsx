import { Redirect, Stack, useLocalSearchParams } from "expo-router";
import { ChurchSlugProvider } from "@/features/church/church-slug";
import { fonts, useTheme } from "@/lib/theme";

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
      </Stack>
    </ChurchSlugProvider>
  );
}
