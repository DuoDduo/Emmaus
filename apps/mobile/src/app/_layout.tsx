import {
  Figtree_400Regular,
  Figtree_500Medium,
  Figtree_600SemiBold,
  Figtree_700Bold,
} from "@expo-google-fonts/figtree";
import {
  Fraunces_400Regular_Italic,
  Fraunces_600SemiBold,
} from "@expo-google-fonts/fraunces";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Body, Card, Screen, Title } from "@/components/ui";
import { AuthProvider, useAuth } from "@/features/auth/auth-provider";
import { ApiError } from "@/lib/api-client";
import { missingEnv } from "@/lib/env";
import { fonts, useTheme } from "@/lib/theme";

void SplashScreen.preventAutoHideAsync();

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

/** The screens. Signed-out people can only reach sign-in; signed-in people the rest. */
function Navigator() {
  const t = useTheme();
  const { session, loading } = useAuth();

  useEffect(() => {
    if (!loading) void SplashScreen.hideAsync();
  }, [loading]);

  if (loading) return null;

  return (
    <>
      <StatusBar style={t.dark ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: t.bg },
          headerTintColor: t.text,
          headerTitleStyle: { fontFamily: fonts.uiSemibold },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: t.bg },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Protected guard={!session}>
          <Stack.Screen name="sign-in" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={Boolean(session)}>
          <Stack.Screen name="churches" options={{ title: "Your churches" }} />
          <Stack.Screen name="c/[slug]/index" options={{ title: "Schedule" }} />
          <Stack.Screen name="c/[slug]/sessions/[id]" options={{ title: "Session" }} />
        </Stack.Protected>
      </Stack>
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
