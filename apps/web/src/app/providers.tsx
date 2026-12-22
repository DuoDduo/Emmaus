"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { ErrorReporter } from "@/components/layout/error-reporter";
import { DialogProvider } from "@/components/ui/dialog-provider";
import { UndoProvider } from "@/components/ui/undo";

/** App-wide client providers. One QueryClient per browser tab. */
export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 30_000, refetchOnWindowFocus: true },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ErrorReporter />
      <DialogProvider>
        <UndoProvider>{children}</UndoProvider>
      </DialogProvider>
    </QueryClientProvider>
  );
}
