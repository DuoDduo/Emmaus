/**
 * Public settings from apps/mobile/.env. Expo copies EXPO_PUBLIC_ values into the app
 * bundle, so each one must be read with its full literal name.
 */
export const env = {
  apiUrl: (process.env.EXPO_PUBLIC_API_URL ?? "https://emmaus-one.vercel.app/api").replace(
    /\/$/,
    "",
  ),
  webUrl: (process.env.EXPO_PUBLIC_WEB_URL ?? "https://emmaus-one.vercel.app").replace(
    /\/$/,
    "",
  ),
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "",
};

/** Settings the app cannot work without that are not filled in. Shown on screen. */
export const missingEnv: string[] = [
  !env.supabaseUrl && "EXPO_PUBLIC_SUPABASE_URL",
  !env.supabaseAnonKey && "EXPO_PUBLIC_SUPABASE_ANON_KEY",
].filter((name): name is string => Boolean(name));
