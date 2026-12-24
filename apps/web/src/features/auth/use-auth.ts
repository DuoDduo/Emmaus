"use client";

import type { Session } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { del } from "@/lib/api-client";
import { supabase } from "@/lib/supabase";

/** The current Supabase sign-in, kept up to date as the member signs in or out. */
export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });

    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  return {
    session,
    loading,
    /** Signs out of this device only. `everywhere` also ends the sign-in on every other
     * phone and computer (Supabase's default, which is why it is spelled out). */
    signOut: async (everywhere = false) => {
      // Phones must also stop getting this person's notices. If that fails, signing out
      // still goes ahead: each phone drops itself when it finds it is signed out.
      if (everywhere) await del("/me/devices").catch(() => undefined);
      return supabase.auth.signOut({ scope: everywhere ? "global" : "local" });
    },
  };
}
