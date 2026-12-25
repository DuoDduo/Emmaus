import {
  Figtree_400Regular,
  Figtree_500Medium,
  Figtree_600SemiBold,
  Figtree_700Bold,
} from "@expo-google-fonts/figtree";
import {
  Fraunces_400Regular,
  Fraunces_400Regular_Italic,
  Fraunces_600SemiBold,
} from "@expo-google-fonts/fraunces";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AnimatedSplash } from "@/components/animated-splash";
import { CrashScreen } from "@/components/crash-screen";
import { Dialogs } from "@/components/dialog";
import { Body, Card, Screen, Title } from "@/components/ui";
import { AuthProvider, useAuth } from "@/features/auth/auth-provider";
import { listenForPush, refreshPush, takeOpeningLink } from "@/features/notifications/push";
import { useUpdateOffer } from "@/features/updates/app-update";
import { goAfterSignIn } from "@/lib/after-sign-in";
import { ApiError } from "@/lib/api-client";
import "@/lib/app-focus";
import { missingEnv } from "@/lib/env";
import { appPath, followLink, openLink } from "@/lib/links";
import { fonts, useTheme } from "@/lib/theme";

void SplashScreen.preventAutoHideAsync();

export { CrashScreen as ErrorBoundary };

export default function RootLayout() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Errors the person must act on (not allowed, not found) are not retried.
            retry: (count, error) =>
              !(error instanceof ApiError && error.status >= 400 && error.status < 500) &&
              count < 2,
          },
        },
      }),
  );
  const [fontsLoaded, fontError] = useFonts({
    Fraunces_600SemiBold,
    Fraunces_400Regular,
    Fraunces_400Regular_Italic,
    Figtree_400Regular,
    Figtree_500Medium,
    Figtree_600SemiBold,
    Figtree_700Bold,
  });
  // A font that fails to download should not stop the app: system fonts are used.
  const ready = fontsLoaded || Boolean(fontError);

  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        {missingEnv.length ? (
          <NotConfigured />
        ) : (
          <AuthProvider>
            <Navigator />
          </AuthProvider>
        )}
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

/** Notifications tapped to open the app, or while it is open, lead to their page. */
function usePushLinks() {
  const { session, loading } = useAuth();
  const queryClient = useQueryClient();
  const person = session?.user.id;

  // Before the first screen shows, so opening goes straight on to the page.
  useState(() => {
    const link = takeOpeningLink();
    if (!link) return;
    const path = appPath(link);
    if (path) goAfterSignIn(path);
    else setTimeout(() => openLink(link), 0);
  });

  useEffect(() => {
    if (loading) return;
    return listenForPush(
      (link) => void followLink(link),
      () => void queryClient.invalidateQueries({ queryKey: ["notifications"] }),
    );
  }, [loading, queryClient]);

  useEffect(() => {
    if (person) void refreshPush(person);
  }, [person]);
}

/** The screens. Signed-out people reach the welcome, sign-in and sign-up screens;
 * signed-in people the rest. The opening animation plays over them once. */
function Navigator() {
  const t = useTheme();
  const { session, loading } = useAuth();
  const [opening, setOpening] = useState(true);
  usePushLinks();
  useUpdateOffer(!loading && !opening);

  useEffect(() => {
    if (!loading) void SplashScreen.hideAsync();
  }, [loading]);

  if (loading) return null;

  return (
    <>
      <StatusBar style={opening || t.dark ? "light" : "dark"} />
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
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="help" options={{ title: "" }} />
        <Stack.Screen name="open-link" options={{ title: "" }} />
        {/* A guest's room opens inside the session invitation: no swiping out of it. */}
        <Stack.Screen
          name="invite/session/[token]"
          options={{ headerShown: false, gestureEnabled: false }}
        />
        <Stack.Screen name="invite/[token]" options={{ headerShown: false }} />
        <Stack.Screen name="+not-found" options={{ headerShown: false }} />
        <Stack.Protected guard={!session}>
          <Stack.Screen name="onboarding" options={{ headerShown: false }} />
          <Stack.Screen name="welcome" options={{ headerShown: false }} />
          <Stack.Screen name="sign-in" options={{ title: "" }} />
          <Stack.Screen name="sign-up" options={{ title: "" }} />
        </Stack.Protected>
        <Stack.Protected guard={Boolean(session)}>
          <Stack.Screen name="churches" options={{ headerShown: false }} />
          <Stack.Screen name="find-church" options={{ title: "" }} />
          <Stack.Screen name="register" options={{ title: "" }} />
          <Stack.Screen name="account" options={{ title: "" }} />
          <Stack.Screen name="support/index" options={{ title: "" }} />
          <Stack.Screen name="support/[id]" options={{ title: "" }} />
          <Stack.Screen name="c/[slug]" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
      <Dialogs />
      {opening ? <AnimatedSplash onDone={() => setOpening(false)} /> : null}
    </>
  );
}

/** Shown when apps/mobile/.env is missing settings, instead of crashing. */
function NotConfigured() {
  useEffect(() => {
    void SplashScreen.hideAsync();
  }, []);
  return (
    <Screen edges={["top", "bottom"]}>
      <Title>Emmaus is not set up yet</Title>
      <Card>
        <Body>These settings are missing from apps/mobile/.env:</Body>
        {missingEnv.map((name) => (
          <Body key={name} muted>
            • {name}
          </Body>
        ))}
      </Card>
      <Body muted>Copy apps/mobile/.env.example to .env, fill it in, then restart Expo.</Body>
    </Screen>
  );
}
