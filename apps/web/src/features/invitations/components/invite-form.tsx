"use client";

import { hasRole, INVITABLE_ROLES, type InvitableRole } from "@emmaus/shared";
import { Check, Copy } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button, Card, CardEyebrow, Input, Select } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from "@/features/auth/role-labels";
import { useChurch } from "@/features/church/church-context";
import { useCreateInvitation } from "../api";

/**
 * Admins invite someone by email. Emmaus emails them the link, and it is also shown
 * here to copy into WhatsApp or a text message.
 */
export function InviteForm() {
  const { role: myRole } = useChurch();
  const create = useCreateInvitation();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<InvitableRole>("member");
  const [copied, setCopied] = useState(false);

  // Owners invite anyone; admins up to pastor; pastors members and leaders (the API checks too).
  const roles = INVITABLE_ROLES.filter((r) =>
    r === "admin" ? myRole === "owner" : r === "pastor" ? hasRole(myRole, "admin") : true,
  );

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setCopied(false);
    create.mutate({ email: email.trim(), role }, { onSuccess: () => setEmail("") });
  }

  async function copyLink(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Card className="flex flex-col gap-4">
      <CardEyebrow>Invite someone</CardEyebrow>
      <p className="text-small text-text-2">
        An invitation lets one person in straight away, with the role you choose. They sign in with
        the email you type here. People who use “Ask to join” on your church&apos;s page wait until
        an admin approves them under Members.
      </p>
      <form
        onSubmit={handleSubmit}
        className="grid gap-3 sm:grid-cols-[1fr_12rem_auto] sm:items-end 2xl:grid-cols-1"
      >
        <Input
          label="Their email"
          type="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <Select
          label="Role"
          value={role}
          onChange={(event) => setRole(event.target.value as InvitableRole)}
        >
          {roles.map((option) => (
            <option key={option} value={option}>
              {ROLE_LABELS[option]}
            </option>
          ))}
        </Select>
        <Button type="submit" disabled={create.isPending}>
          {create.isPending ? "Sending…" : "Send invitation"}
        </Button>
      </form>
      <p className="text-small text-text-2">{ROLE_DESCRIPTIONS[role]}</p>
      {create.isError && <ErrorText>{create.error.message}</ErrorText>}

      {create.data && (
        <div className="flex flex-col gap-2 rounded-input border border-line bg-panel p-3">
          <p className="text-small font-semibold">
            {create.data.emailed
              ? `We emailed the invitation to ${create.data.email}. ` +
                "You can also send them this link."
              : `Send this link to ${create.data.email}.`}
          </p>
          <p className="text-small text-text-2">
            It works once, for 14 days, and only for that email address. New people create their
            account from the link. The link is shown only now.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 break-all text-small">{create.data.link}</code>
            <Button size="sm" variant="secondary" onClick={() => copyLink(create.data.link)}>
              {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
