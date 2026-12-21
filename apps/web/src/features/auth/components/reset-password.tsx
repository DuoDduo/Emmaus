"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Card } from "@/components/ui";
import { LoadingText } from "@/components/ui/spinner-text";
import { safeNext } from "@/lib/church-path";
import { useAuth } from "../use-auth";
import { SetPasswordForm } from "./set-password-form";

/** Where a password-reset email lands: the link signs the person in, then they choose. */
export function ResetPassword() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const { session, loading } = useAuth();

  if (loading) return <LoadingText />;
  if (!session) {
    return (
      <Card role="status" className="max-w-md">
        <p className="font-display text-title">This link has expired</p>
        <p className="mt-1 text-body text-text-2">
          Reset links work once and only for a short time.{" "}
          <Link href={`/sign-in?next=${encodeURIComponent(next)}`} className="font-semibold">
            Ask for a new one
          </Link>
          .
        </p>
      </Card>
    );
  }

  return (
    <Card className="max-w-md">
      <SetPasswordForm
        submitLabel="Save and continue"
        onDone={() => window.setTimeout(() => router.replace(next), 1200)}
      />
    </Card>
  );
}
