"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, buttonStyles, Card, CardEyebrow } from "@/components/ui";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { ROLE_LABELS } from "@/features/auth/role-labels";
import { useAuth } from "@/features/auth/use-auth";
import { ChurchMark } from "@/features/church/components/church-mark";
import { churchHref } from "@/lib/church-path";
import { supabase } from "@/lib/supabase";
import { useAcceptInvitation, useInvitationPreview } from "../api";

const STATE_MESSAGES = {
  accepted: "This invitation has already been used.",
  revoked: "This invitation was withdrawn.",
  expired: "This invitation has expired.",
} as const;

/** Someone opened an invitation link: show the church, then sign in and accept. */
export function InviteAccept({ token }: { token: string }) {
  const router = useRouter();
  const { session, loading } = useAuth();
  const preview = useInvitationPreview(token);
  const accept = useAcceptInvitation(token);
  const here = `/invite/${encodeURIComponent(token)}`;

  if (preview.isPending || loading) return <LoadingText />;
  if (preview.isError) {
    return (
      <Card className="flex max-w-md flex-col gap-3">
        <p className="font-display text-title">This link does not work</p>
        <p className="text-body text-text-2">
          Check you copied the whole link, or ask your church for a new one.
        </p>
      </Card>
    );
  }

  const { church, role, email, state } = preview.data;

  return (
    <Card className="flex max-w-md flex-col gap-4">
      <div className="flex items-center gap-3">
        <ChurchMark
          name={church.name}
          logoUrl={church.logoUrl}
          brandColor={church.brandColor}
          size={48}
        />
        <div className="flex flex-col">
          <CardEyebrow>You are invited to</CardEyebrow>
          <p className="font-display text-title">{church.name}</p>
        </div>
      </div>
      <p className="text-body">
        as a <strong>{ROLE_LABELS[role]}</strong>, for <strong>{email}</strong>.
      </p>

      {state !== "open" ? (
        <ErrorText>{STATE_MESSAGES[state]}</ErrorText>
      ) : session ? (
        <>
          <Button
            disabled={accept.isPending}
            onClick={() =>
              accept.mutate(undefined, {
                onSuccess: (result) => router.push(churchHref(result.slug)),
              })
            }
          >
            {accept.isPending ? "Joining…" : `Join ${church.name}`}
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
        </>
      ) : (
        <div className="flex flex-col gap-2">
          <Link
            href={`/sign-up?next=${encodeURIComponent(here)}`}
            className={buttonStyles("primary")}
          >
            I am new: join and accept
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
