import type { Session } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { forgetPhone } from "@/features/notifications/push";
import { goAfterSignIn } from "@/lib/after-sign-in";
import { clearSharedTables } from "@/lib/share-table";
import { supabase } from "@/lib/supabase";

interface AuthValue {
  /** The sign-in kept on this phone, or null when signed out. */
  session: Session | null;
  /** True until the kept sign-in has been read from secure storage. */
  loading: boolean;
  /** Signs out on this phone only, or on every device the person uses. */
  signOut: (everywhere?: boolean) => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (active) setSession(data.session);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      // A different person (or nobody) now: forget the last person's churches.
      if (next) return;
      queryClient.clear();
      clearSharedTables();
      // Ended from another device: this phone must stop getting their notices too.
      if (event === "SIGNED_OUT") void forgetPhone(false);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [queryClient]);

  const value = useMemo<AuthValue>(
    () => ({
      session,
      loading,
      signOut: async (everywhere = false) => {
        goAfterSignIn(null);
        // While still signed in, so the server knows whose phone it is.
        await forgetPhone(everywhere);
        const { error } = await supabase.auth.signOut({
          scope: everywhere ? "global" : "local",
        });
        // Signing out everywhere must reach the server, so a failure is reported.
        if (error && everywhere) throw error;
        queryClient.clear();
      },
    }),
    [session, loading, queryClient],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth() must be used inside <AuthProvider>");
  return value;
}
