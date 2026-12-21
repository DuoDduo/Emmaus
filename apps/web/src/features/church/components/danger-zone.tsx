"use client";

import { useConfirm } from "@/components/ui/dialog-provider";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Card, CardEyebrow, Input, Select, Textarea } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { useChurch } from "@/features/church/church-context";
import { useMembers } from "@/features/members/api";
import { post } from "@/lib/api-client";

/** Owner only: hand the church to someone else, or close it. Both need its name typed. */
export function DangerZone() {
  const { church, can, api: path } = useChurch();
  const router = useRouter();
  const isOwner = can("owner");
  const members = useMembers("active", isOwner);
  const [newOwner, setNewOwner] = useState("");
  const [transferName, setTransferName] = useState("");
  const [closeName, setCloseName] = useState("");
  const [reason, setReason] = useState("");

  const transfer = useMutation({
    mutationFn: () =>
      post<void>(path("/transfer-ownership"), { profileId: newOwner, confirmName: transferName }),
    onSuccess: () => window.location.reload(),
  });
  const confirm = useConfirm();
  const close = useMutation({
    mutationFn: () =>
      post<void>(path("/close"), { confirmName: closeName, reason: reason.trim() || undefined }),
    onSuccess: () => router.push("/account"),
  });

  if (!isOwner) return null;
  const candidates = members.data?.filter((member) => member.role !== "owner") ?? [];

  async function handleTransfer(event: FormEvent) {
    event.preventDefault();
    const person = candidates.find((member) => member.id === newOwner);
    if (!person) return;
    const ok = await confirm({
      title: `Make ${person.displayName} the owner of ${church.name}?`,
      confirmLabel: "Make owner",
      danger: true,
    });
    if (ok) transfer.mutate();
  }

  async function handleClose(event: FormEvent) {
    event.preventDefault();
    const ok = await confirm({
      title: `Close ${church.name}?`,
      body: "Members lose access straight away.",
      confirmLabel: "Close the church",
      danger: true,
    });
    if (ok) close.mutate();
  }

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <Card className="flex flex-col gap-4">
        <CardEyebrow>Hand the church on</CardEyebrow>
        <p className="text-small text-text-2">
          The new owner manages billing and admins. You stay on as an admin.
        </p>
        <form onSubmit={handleTransfer} className="flex flex-col gap-3">
          <Select
            label="New owner"
            required
            value={newOwner}
            onChange={(event) => setNewOwner(event.target.value)}
          >
            <option value="">Choose a member</option>
            {candidates.map((member) => (
              <option key={member.id} value={member.id}>
                {member.displayName}
              </option>
            ))}
          </Select>
          <Input
            label={`Type "${church.name}" to confirm`}
            required
            value={transferName}
            onChange={(event) => setTransferName(event.target.value)}
          />
          <Button type="submit" variant="secondary" disabled={!newOwner || transfer.isPending}>
            Hand on ownership
          </Button>
        </form>
        {transfer.isError && <ErrorText>{transfer.error.message}</ErrorText>}
      </Card>

      <Card className="flex flex-col gap-4">
        <CardEyebrow>Close the church</CardEyebrow>
        <p className="text-small text-text-2">
          Members lose access and reminders stop. Nothing is deleted: write to Emmaus support to
          reopen it.
        </p>
        <form onSubmit={handleClose} className="flex flex-col gap-3">
          <Textarea
            label="Reason (optional)"
            maxLength={500}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
          <Input
            label={`Type "${church.name}" to confirm`}
            required
            value={closeName}
            onChange={(event) => setCloseName(event.target.value)}
          />
          <Button type="submit" variant="danger" disabled={close.isPending}>
            Close {church.name}
          </Button>
        </form>
        {close.isError && <ErrorText>{close.error.message}</ErrorText>}
      </Card>
    </div>
  );
}
