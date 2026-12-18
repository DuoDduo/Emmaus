/**
 * Public settings. Next.js copies NEXT_PUBLIC_ values into the browser bundle,
 * so each one must be read with its full literal name.
 */
function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing ${name} in apps/web/.env.local`);
  return value;
}

export const publicEnv = {
  apiUrl: required("NEXT_PUBLIC_API_URL", process.env.NEXT_PUBLIC_API_URL),
  supabaseUrl: required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL),
  supabaseAnonKey: required(
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  ),
};
