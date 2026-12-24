import { usePathname, type ErrorBoundaryProps } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ErrorState, Screen } from "@/components/ui";
import { reportError } from "@/lib/report-error";

/** Shown in place of a screen that broke, so the app does not close or go blank. */
export function CrashScreen({ error, retry }: ErrorBoundaryProps) {
  const path = usePathname();
  useEffect(() => {
    void SplashScreen.hideAsync();
    reportError(error, path);
  }, [error, path]);
  return (
    <SafeAreaProvider>
      <Screen edges={["top", "bottom"]}>
        <ErrorState
          message="The Emmaus team has been told. Try again, and if it keeps happening, let us know."
          onRetry={() => void retry()}
        />
      </Screen>
    </SafeAreaProvider>
  );
}
