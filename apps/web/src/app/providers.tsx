"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { ErrorReporter } from "@/components/layout/error-reporter";
import { DialogProvider } from "@/components/ui/dialog-provider";
import { UndoProvider } from "@/components/ui/undo";
import { ApiError } from "@/lib/api-client";
import { supabase } from "@/lib/supabase";

/** App-wide client providers. One QueryClient per browser tab. */
export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            refetchOnWindowFocus: true,
            // "Not allowed" and "not found" will not change by asking again: say so at once.
            retry: (count, error) =>
              !(error instanceof ApiError && error.status >= 400 && error.status < 500) &&
              count < 2,
          },
        },
      }),
  );

  // Someone signed out, or a different person signed in: forget what the last one loaded,
  // so nobody sees another person's church pages on a shared computer.
  useEffect(() => {
    let person: string | undefined;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (person && person !== session?.user.id) queryClient.clear();
      person = session?.user.id;
    });
    return () => data.subscription.unsubscribe();
  }, [queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <ErrorReporter />
      <DialogProvider>
        <UndoProvider>{children}</UndoProvider>
      </DialogProvider>
    </QueryClientProvider>
  );
}
