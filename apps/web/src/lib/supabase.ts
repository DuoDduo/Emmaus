import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "./env";

/**
 * Browser Supabase client, used for sign-in only.
 * All app data goes through the Emmaus API (see lib/api-client.ts).
 */
export const supabase = createClient(publicEnv.supabaseUrl, publicEnv.supabaseAnonKey, {
  auth: { persistSession: true, detectSessionInUrl: true },
});
