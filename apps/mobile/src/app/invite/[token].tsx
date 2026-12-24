import type { InvitationPreview } from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { Body, Button, Message } from "@/components/ui";
import { useAuth } from "@/features/auth/auth-provider";
import { meKey, ROLE_LABELS } from "@/features/church/api";
import {
  enterChurch,
  InvitationPage,
  InvitationWaiting,
  SignedInAs,
  SignInFirst,
} from "@/features/invitations/parts";
import { api, errorMessage, send } from "@/lib/api-client";

const STATE_MESSAGES = {
  accepted: "This invitation has already been used.",
  revoked: "This invitation was withdrawn.",
  expired: "This invitation has expired.",
} as const;

/** An invitation to join a church, as on the website: see it, sign in, and accept. */
export default function ChurchInvitation() {
  const { token = "" } = useLocalSearchParams<{ token: string }>();
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const path = `/invitations/${encodeURIComponent(token)}`;
  const preview = useQuery({
    queryKey: ["invitation", token],
    queryFn: () => api<InvitationPreview>(path),
  });
  const accept = useMutation({
    mutationFn: () => send<{ slug: string }>("POST", `${path}/accept`),
    onSuccess: ({ slug }) => {
      void queryClient.invalidateQueries({ queryKey: meKey });
      enterChurch(`/c/${slug}`);
    },
  });

  if (!preview.data) {
    return <InvitationWaiting error={preview.error} retry={() => void preview.refetch()} />;
  }
  const { church, role, email, state } = preview.data;
  return (
    <InvitationPage church={church} eyebrow="You are invited to" title={church.name}>
      <Body>
        As a {ROLE_LABELS[role].toLowerCase()}, for {email}.
      </Body>
      {state !== "open" ? (
        <Message text={STATE_MESSAGES[state]} />
      ) : session ? (
        <>
          <Button
            label={`Join ${church.name}`}
            busy={accept.isPending}
            onPress={() => accept.mutate()}
          />
          <Message text={accept.error ? errorMessage(accept.error) : undefined} />
          <SignedInAs onChange={accept.reset} />
        </>
      ) : (
        <>
          <SignInFirst newLabel="I am new: join and accept" />
          <Body muted>Use the email address this invitation was sent to.</Body>
        </>
      )}
    </InvitationPage>
  );
}
