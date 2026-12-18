"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Badge, Button, Card, CardEyebrow, Input } from "@/components/ui";
import { MyReminders } from "@/features/sessions/components/my-reminders";
import { useMe, useUpdateMe } from "../api";
import { ROLE_LABELS } from "../role-labels";
import { useAuth } from "../use-auth";

/** The member's own page: their name, their reminders and signing out. */
export function ProfileScreen() {
  const router = useRouter();
  const { session, signOut } = useAuth();
  const { data: me, isPending, isError, error } = useMe();
  const update = useUpdateMe();
  // Undefined until the member starts typing, so the saved name shows first.
  const [name, setName] = useState<string>();

  if (isPending) return <p className="text-body text-text-2">Loading…</p>;
  if (isError) {
    return (
      <p role="alert" className="text-body text-error">
        {error.message}
      </p>
    );
  }

  const value = name ?? me.displayName;

  function handleSave(event: FormEvent) {
    event.preventDefault();
    update.mutate({ displayName: value.trim() }, { onSuccess: () => setName(undefined) });
  }

  async function handleSignOut() {
    await signOut();
    router.replace("/sign-in");
  }

  return (
    <div className="flex flex-col gap-8">
      <Card className="flex max-w-md flex-col gap-4">
        <div className="flex items-center gap-2">
          <CardEyebrow>Your profile</CardEyebrow>
          <Badge>{ROLE_LABELS[me.role]}</Badge>
        </div>
        <p className="text-small text-text-2">{session?.user.email}</p>

        <form onSubmit={handleSave} className="flex flex-col gap-3">
          <Input
            label="Your name"
            required
            maxLength={60}
            value={value}
            onChange={(event) => setName(event.target.value)}
            error={update.isError ? update.error.message : undefined}
          />
          <Button
            type="submit"
            variant="secondary"
            disabled={update.isPending || value.trim() === me.displayName}
          >
            Save name
          </Button>
        </form>
        {update.isSuccess && name === undefined && (
          <p className="text-small text-success">Saved.</p>
        )}
      </Card>

      <MyReminders />

      <Button variant="secondary" className="self-start" onClick={handleSignOut}>
        <LogOut size={16} aria-hidden /> Sign out
      </Button>
    </div>
  );
}
