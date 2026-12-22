"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, buttonStyles, Card, CardEyebrow } from "@/components/ui";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { useAuth } from "@/features/auth/use-auth";
import { supabase } from "@/lib/supabase";
import { useAcceptStaffInvite, useStaffInvitePreview } from "../api";
import { ROLE_HELP, ROLE_LABELS } from "../format";

const STATE_MESSAGES = {
  accepted: "This invitation has already been used.",
  revoked: "This invitation was withdrawn or replaced by a newer one.",
  expired: "This invitation has expired. Ask the person who invited you for a new one.",
} as const;

/** A new member of staff opened their invitation: make an account or sign in, then join. */
export function StaffInviteAccept({ token }: { token: string }) {
  const router = useRouter();
  const { session, loading } = useAuth();
  const preview = useStaffInvitePreview(token);
  const accept = useAcceptStaffInvite(token);
  const here = `/invite/staff/${encodeURIComponent(token)}`;

  if (preview.isPending || loading) return <LoadingText />;
  if (preview.isError) {
    return (
      <Card className="flex max-w-md flex-col gap-3">
        <p className="font-display text-title">This link does not work</p>
        <p className="text-body text-text-2">
          Check you copied the whole link, or ask for a new invitation.
        </p>
      </Card>
    );
  }

  const { role, title, email, invitedByName, state } = preview.data;

  return (
    <Card className="flex max-w-md flex-col gap-4">
      <div className="flex flex-col gap-1">
        <CardEyebrow>Emmaus staff</CardEyebrow>
        <p className="font-display text-title">
          {invitedByName ? `${invitedByName} invited you` : "You are invited"}
        </p>
      </div>
      <p className="text-body">
        to join as <strong>{ROLE_LABELS[role]}</strong>
        {title ? ` (${title})` : ""}, for <strong>{email}</strong>.
      </p>
      <p className="text-small text-text-2">{ROLE_HELP[role]}.</p>

      {state !== "open" ? (
        <ErrorText>{STATE_MESSAGES[state]}</ErrorText>
      ) : session ? (
        <>
          <Button
            disabled={accept.isPending}
            onClick={() => accept.mutate(undefined, { onSuccess: () => router.push("/platform") })}
          >
            {accept.isPending ? "Joining…" : "Join the Emmaus team"}
          </Button>
          {accept.isError && <ErrorText>{accept.error.message}</ErrorText>}
          <p className="text-small text-text-2">
            Signed in as {session.user.email}.{" "}
            <button
              type="button"
              className="font-semibold text-text underline underline-offset-2"
              onClick={async () => {
                await supabase.auth.signOut({ scope: "local" });
                accept.reset();
              }}
            >
              Use another account
            </button>
          </p>
          <p className="text-small text-text-2">
            Next you set up two-step sign-in with an authenticator app on your phone.
          </p>
        </>
      ) : (
        <div className="flex flex-col gap-2">
          <Link
            href={`/sign-up?next=${encodeURIComponent(here)}`}
            className={buttonStyles("primary")}
          >
            I am new: create my account
          </Link>
          <Link
            href={`/sign-in?next=${encodeURIComponent(here)}`}
            className={buttonStyles("secondary")}
          >
            I have an account: sign in
          </Link>
          <p className="text-small text-text-2">
            Use the email address this invitation was sent to.
          </p>
        </div>
      )}
    </Card>
  );
}
