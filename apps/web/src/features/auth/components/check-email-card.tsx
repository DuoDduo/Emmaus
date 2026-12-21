import type { ReactNode } from "react";
import { Card } from "@/components/ui";

/** Shown after a sign-in, confirmation or password-reset link has been emailed. */
export function CheckEmailCard({ email, children }: { email: string; children?: ReactNode }) {
  return (
    <Card role="status" className="max-w-md">
      <p className="font-display text-title">Check your email</p>
      <p className="mt-1 text-body text-text-2">
        We sent a link to <strong className="text-text">{email}</strong>.{" "}
        {children ?? "Open it on this device to continue."}
      </p>
    </Card>
  );
}
