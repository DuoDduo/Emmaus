import "react-native-url-polyfill/auto";
import { createClient } from "@supabase/supabase-js";
import { AppState } from "react-native";
import { env, missingEnv } from "./env";
import { secureStorage } from "./secure-storage";

/**
 * The Supabase client, used only for sign-in. All church data comes from the Emmaus API.
 * If the settings are missing the app shows a "not set up" screen and never calls this,
 * so a placeholder address keeps createClient from throwing at import time.
 */
export const supabase = createClient(
  missingEnv.length ? "https://not-configured.invalid" : env.supabaseUrl,
  missingEnv.length ? "not-configured" : env.supabaseAnonKey,
  {
    auth: {
      storage: secureStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  },
);

// Refresh the sign-in only while the app is on screen, as Supabase advises for mobile.
AppState.addEventListener("change", (state) => {
  if (state === "active") void supabase.auth.startAutoRefresh();
  else void supabase.auth.stopAutoRefresh();
});
