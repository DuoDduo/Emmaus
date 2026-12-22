"use client";

import { STAFF_ROLES, type StaffMember, type StaffRole, type Team } from "@emmaus/shared";
import { useState } from "react";
import {
  Badge,
  Button,
  Card,
  CardEyebrow,
  CardTitle,
  Checkbox,
  Input,
  LoadingRows,
  Notice,
  Select,
} from "@/components/ui";
import { useConfirm } from "@/components/ui/dialog-provider";
import { ErrorText } from "@/components/ui/spinner-text";
import {
  useDeleteTeam,
  useInviteStaff,
  useRemoveStaff,
  useResetTwoStep,
  useSaveTeam,
  useStaff,
  useStaffInvites,
  useTeams,
  useUpdateStaff,
  useWithdrawInvite,
} from "../api";
import { ago, atLeast, ROLE_HELP, ROLE_LABELS } from "../format";

/** Who works at Emmaus, what each may do, and the teams work is shared out to. */
export function StaffView({ me }: { me: StaffMember }) {
  const staff = useStaff();
  const teams = useTeams();
  const isOwner = me.role === "owner";
  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-title">Staff</h2>
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-1 text-small text-text-2 sm:grid-cols-2">
            {STAFF_ROLES.map((role) => (
              <li key={role}>
                <span className="font-semibold text-text">{ROLE_LABELS[role]}:</span>{" "}
                {ROLE_HELP[role]}
              </li>
            ))}
          </ul>
        </div>
        {isOwner && teams.data && <InviteStaff teams={teams.data} />}
        <OpenInvites canManage={isOwner} />
        {staff.isPending && <LoadingRows rows={3} />}
        {staff.isError && <ErrorText>{staff.error.message}</ErrorText>}
        <ul className="flex flex-col gap-3">
          {staff.data?.map((person) => (
            <li key={person.profileId}>
              <StaffCard person={person} teams={teams.data ?? []} isOwner={isOwner} me={me} />
            </li>
          ))}
        </ul>
      </section>
      <TeamsSection canManage={atLeast(me.role, "admin")} />
    </div>
  );
}

function TeamPicker({
  teams,
  chosen,
  onChange,
  disabled,
}: {
  teams: Team[];
  chosen: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-small font-semibold text-text">Teams</legend>
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        {teams.map((team) => (
          <Checkbox
            key={team.id}
            label={team.name}
            disabled={disabled}
            checked={chosen.includes(team.id)}
            onChange={(e) =>
              onChange(
                e.target.checked ? [...chosen, team.id] : chosen.filter((id) => id !== team.id),
              )
            }
          />
        ))}
      </div>
    </fieldset>
  );
}

function InviteStaff({ teams }: { teams: Team[] }) {
  const invite = useInviteStaff();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<StaffRole>("agent");
  const [title, setTitle] = useState("");
  const [teamIds, setTeamIds] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const sent = invite.data;
  return (
    <Card>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          setCopied(false);
          invite.mutate(
            { email: email.trim(), role, title: title.trim() || undefined, teamIds },
            {
              onSuccess: () => {
                setEmail("");
                setTitle("");
                setTeamIds([]);
                setRole("agent");
              },
            },
          );
        }}
      >
        <div className="flex flex-col gap-1">
          <CardTitle>Invite someone to the staff</CardTitle>
          <p className="text-small text-text-2">
            Emmaus emails them a link. They make their account there, or sign in if they have one,
            then set up two-step sign-in with an authenticator app. The link works for 7 days.
          </p>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-3">
          <Input
            label="Email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Select label="Role" value={role} onChange={(e) => setRole(e.target.value as StaffRole)}>
            {STAFF_ROLES.map((option) => (
              <option key={option} value={option}>
                {ROLE_LABELS[option]}
              </option>
            ))}
          </Select>
          <Input
            label="Job title (optional)"
            maxLength={60}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>
        <TeamPicker teams={teams} chosen={teamIds} onChange={setTeamIds} />
        <Button type="submit" className="self-start" disabled={invite.isPending || !email.trim()}>
          {invite.isPending ? "Sending…" : "Send invitation"}
        </Button>
        {invite.isError && <ErrorText>{invite.error.message}</ErrorText>}
        {sent && (
          <Notice
            tone="success"
            title={`Invitation sent to ${sent.email}`}
            action={
              <Button
                size="sm"
                variant="secondary"
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(sent.link);
                    setCopied(true);
                  } catch {
                    setCopied(false);
                  }
                }}
              >
                {copied ? "Link copied" : "Copy the link"}
              </Button>
            }
          >
            You can also send them the link yourself. This is the only time it is shown.
          </Notice>
        )}
      </form>
    </Card>
  );
}

function OpenInvites({ canManage }: { canManage: boolean }) {
  const invites = useStaffInvites();
  const withdraw = useWithdrawInvite();
  if (!invites.data?.length) return null;
  return (
    <div className="flex flex-col gap-2">
      <CardEyebrow>Waiting to join</CardEyebrow>
      <ul className="flex flex-col gap-2">
        {invites.data.map((item) => (
          <li
            key={item.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line px-4 py-3"
          >
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="flex flex-wrap items-center gap-2">
                <span className="break-all text-body font-semibold text-text">{item.email}</span>
                <Badge>{ROLE_LABELS[item.role]}</Badge>
                {item.state === "expired" && <Badge tone="warning">Link expired</Badge>}
              </span>
              <span className="text-small text-text-2">
                Invited {ago(item.createdAt)}
                {item.invitedByName ? ` by ${item.invitedByName}` : ""}
                {item.teams.length ? ` · ${item.teams.map((t) => t.name).join(", ")}` : ""}
              </span>
            </span>
            {canManage && (
              <Button
                size="sm"
                variant="ghost"
                disabled={withdraw.isPending}
                onClick={() => withdraw.mutate(item.id)}
              >
                Withdraw
              </Button>
            )}
          </li>
        ))}
      </ul>
      {withdraw.isError && <ErrorText>{withdraw.error.message}</ErrorText>}
    </div>
  );
}

function StaffCard({
  person,
  teams,
  isOwner,
  me,
}: {
  person: StaffMember;
  teams: Team[];
  isOwner: boolean;
  me: StaffMember;
}) {
  const update = useUpdateStaff();
  const remove = useRemoveStaff();
  const resetTwoStep = useResetTwoStep();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const isMe = person.profileId === me.profileId;
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-body font-semibold text-text">
              {person.displayName}
              {isMe ? " (you)" : ""}
            </span>
            <Badge tone={person.role === "owner" ? "success" : "neutral"}>
              {ROLE_LABELS[person.role]}
            </Badge>
            {person.twoStepOn === false && <Badge tone="warning">Two-step not set up</Badge>}
          </span>
          <span className="break-all text-small text-text-2">
            {[person.title, person.email].filter(Boolean).join(" · ")}
          </span>
          <span className="text-small text-text-2">
            {person.teams.length ? person.teams.map((t) => t.name).join(", ") : "No team"} ·{" "}
            {person.openTickets} open request{person.openTickets === 1 ? "" : "s"}
          </span>
        </div>
        {isOwner && (
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" onClick={() => setEditing((v) => !v)}>
              {editing ? "Done" : "Change"}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={remove.isPending}
              onClick={async () => {
                const ok = await confirm({
                  title: `Take ${person.displayName} off the staff?`,
                  body: "Their open requests and errors go back to the queue. Their account stays.",
                  confirmLabel: "Remove from staff",
                  danger: true,
                });
                if (ok) remove.mutate(person.profileId);
              }}
            >
              Remove
            </Button>
          </div>
        )}
      </div>
      {editing && (
        <div className="flex flex-col gap-3 border-t border-line pt-3">
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
            <Select
              label="Role"
              value={person.role}
              disabled={update.isPending}
              onChange={(e) =>
                update.mutate({ id: person.profileId, role: e.target.value as StaffRole })
              }
            >
              {STAFF_ROLES.map((option) => (
                <option key={option} value={option}>
                  {ROLE_LABELS[option]}
                </option>
              ))}
            </Select>
            <Input
              label="Job title"
              maxLength={60}
              defaultValue={person.title ?? ""}
              onBlur={(e) => {
                const title = e.target.value.trim();
                if (title !== (person.title ?? "")) {
                  update.mutate({ id: person.profileId, title: title || null });
                }
              }}
            />
          </div>
          <TeamPicker
            teams={teams}
            chosen={person.teams.map((t) => t.id)}
            disabled={update.isPending}
            onChange={(teamIds) => update.mutate({ id: person.profileId, teamIds })}
          />
          {!isMe && person.twoStepOn !== false && (
            <div className="flex flex-wrap items-center gap-3">
              <Button
                size="sm"
                variant="secondary"
                disabled={resetTwoStep.isPending}
                onClick={async () => {
                  const ok = await confirm({
                    title: `Reset ${person.displayName}'s two-step sign-in?`,
                    body:
                      "Use this when they lose or change their phone. Their authenticator app " +
                      "stops working for Emmaus, and they set it up again next time they open " +
                      "the console.",
                    confirmLabel: "Reset two-step sign-in",
                    danger: true,
                  });
                  if (ok) resetTwoStep.mutate(person.profileId);
                }}
              >
                Reset two-step sign-in
              </Button>
              {resetTwoStep.isSuccess && (
                <span className="text-small text-text-2">
                  Done. They set it up again next time.
                </span>
              )}
            </div>
          )}
        </div>
      )}
      {(update.isError || remove.isError || resetTwoStep.isError) && (
        <ErrorText>
          {(update.error ?? remove.error ?? resetTwoStep.error)?.message ?? ""}
        </ErrorText>
      )}
    </Card>
  );
}

function TeamsSection({ canManage }: { canManage: boolean }) {
  const teams = useTeams();
  const save = useSaveTeam();
  const remove = useDeleteTeam();
  const confirm = useConfirm();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-title">Teams</h2>
        <p className="text-small text-text-2">
          Give requests and errors to a team, and everyone on it sees them under My teams.
        </p>
      </div>
      {teams.isPending && <LoadingRows rows={2} />}
      {teams.isError && <ErrorText>{teams.error.message}</ErrorText>}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2">
        {teams.data?.map((team) => (
          <Card key={team.id} className="flex flex-col gap-2">
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-col gap-0.5">
                <CardTitle>{team.name}</CardTitle>
                {team.description && <p className="text-small text-text-2">{team.description}</p>}
              </div>
              <Badge>{team.openTickets} open</Badge>
            </div>
            <p className="text-small text-text-2">
              {team.members.length
                ? team.members.map((member) => member.name).join(", ")
                : "Nobody on this team yet"}
            </p>
            {canManage && (
              <Button
                size="sm"
                variant="ghost"
                className="self-start"
                onClick={async () => {
                  const ok = await confirm({
                    title: `Delete the ${team.name} team?`,
                    body: "Its requests and errors stay, without a team.",
                    confirmLabel: "Delete team",
                    danger: true,
                  });
                  if (ok) remove.mutate(team.id);
                }}
              >
                Delete team
              </Button>
            )}
          </Card>
        ))}
      </div>
      {canManage && (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate(
              { name: name.trim(), description: description.trim() || null },
              {
                onSuccess: () => {
                  setName("");
                  setDescription("");
                },
              },
            );
          }}
        >
          <div className="w-56">
            <Input
              label="New team"
              maxLength={40}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="min-w-64 flex-1">
            <Input
              label="What it handles (optional)"
              maxLength={200}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={save.isPending || name.trim().length < 2}>
            Add team
          </Button>
        </form>
      )}
      {(save.isError || remove.isError) && (
        <ErrorText>{(save.error ?? remove.error)?.message ?? ""}</ErrorText>
      )}
    </section>
  );
}
