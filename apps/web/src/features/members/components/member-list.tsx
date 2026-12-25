"use client";

import { useConfirm } from "@/components/ui/dialog-provider";
import { hasRole, ORG_ROLES, type Member, type OrgRole } from "@emmaus/shared";
import { UserMinus } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, EmptyState, Select } from "@/components/ui";
import { Initials } from "@/components/ui/initials";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { useMe } from "@/features/auth/api";
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from "@/features/auth/role-labels";
import { useChurch } from "@/features/church/church-context";
import { formatDate } from "@/lib/format";
import { useMembers, useRemoveMember, useSetRole } from "../api";
import { usePeopleFilter } from "../use-people-filter";
import { PeopleFilterBar } from "./people-filter";

/** Roles this person may give: pastors up to leader, admins up to pastor, owners up to admin. */
function assignableRoles(actor: OrgRole): OrgRole[] {
  const top: OrgRole = actor === "owner" ? "admin" : actor === "admin" ? "pastor" : "leader";
  return ORG_ROLES.filter((role) => role !== "owner" && hasRole(top, role));
}

/** Whether this person may change or remove `member` at all. Mirrors the API's rules. */
function canManage(actor: OrgRole, member: Member, isMe: boolean): boolean {
  if (isMe || member.role === "owner") return false;
  if (member.role === "admin") return actor === "owner";
  if (member.role === "pastor") return hasRole(actor, "admin");
  return hasRole(actor, "pastor");
}

/** Pastors and above change roles and remove people; leaders see the list. */
export function MemberList() {
  const { role: myRole } = useChurch();
  const { data: me } = useMe();
  const { data: members, isPending, isError, error } = useMembers("active");
  const setRole = useSetRole();
  const confirm = useConfirm();
  const remove = useRemoveMember();
  const people = usePeopleFilter(members);
  const [done, setDone] = useState<string>();

  if (isPending) return <LoadingText>Loading members…</LoadingText>;
  if (isError) return <ErrorText>{error.message}</ErrorText>;
  if (members.length === 0) return <EmptyState title="No members yet" />;

  const options = assignableRoles(myRole);
  const actionError = setRole.error ?? remove.error;

  async function confirmRemove(member: Member) {
    const ok = await confirm({
      title: `Remove ${member.displayName} from this church?`,
      confirmLabel: "Remove",
      danger: true,
    });
    if (!ok) return;
    setDone(undefined);
    remove.mutate(member.id, {
      onSuccess: () => setDone(`${member.displayName} is no longer in this church.`),
    });
  }

  async function confirmRole(member: Member, role: OrgRole) {
    const ok = await confirm({
      title: `Change ${member.displayName} to ${ROLE_LABELS[role]}?`,
      body: ROLE_DESCRIPTIONS[role],
      confirmLabel: "Change role",
    });
    if (!ok) return;
    setDone(undefined);
    setRole.mutate(
      { memberId: member.id, role },
      {
        onSuccess: () => setDone(`${member.displayName}’s role is now ${ROLE_LABELS[role]}.`),
      },
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <PeopleFilterBar members={members} people={people} />
      <p role="status" className="text-small font-semibold text-success empty:hidden">
        {done}
      </p>
      {people.shown.length === 0 && (
        <EmptyState title="No one matches" description="Try another name, or show everyone." />
      )}
      {actionError && <ErrorText>{actionError.message}</ErrorText>}
      <Card className={people.shown.length ? "p-0" : "hidden"}>
        <ul className="divide-y divide-line">
          {people.shown.map((member) => {
            const isMe = member.id === me?.id;
            const manageable = canManage(myRole, member, isMe);
            return (
              <li
                key={member.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-4">
                  <Initials name={member.displayName} />
                  <div className="min-w-0">
                    <p className="text-body font-semibold">
                      {member.displayName}
                      {isMe && <span className="text-text-2"> (you)</span>}
                    </p>
                    <p className="truncate text-small text-text-2">
                      {member.email ? `${member.email} · ` : ""}Joined{" "}
                      {formatDate(member.joinedAt)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 pl-15 sm:pl-0">
                  {manageable ? (
                    <>
                      <div className="w-40">
                        <Select
                          label={`Role for ${member.displayName}`}
                          hideLabel
                          value={member.role}
                          disabled={setRole.isPending}
                          onChange={(event) =>
                            void confirmRole(member, event.target.value as OrgRole)
                          }
                        >
                          {options.map((role) => (
                            <option key={role} value={role}>
                              {ROLE_LABELS[role]}
                            </option>
                          ))}
                        </Select>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Remove ${member.displayName}`}
                        disabled={remove.isPending}
                        onClick={() => confirmRemove(member)}
                      >
                        <UserMinus size={16} aria-hidden />
                      </Button>
                    </>
                  ) : (
                    <Badge>{ROLE_LABELS[member.role]}</Badge>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}
