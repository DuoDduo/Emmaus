"use client";

import { useConfirm } from "@/components/ui/dialog-provider";
import { hasRole, ORG_ROLES, type Member, type OrgRole } from "@emmaus/shared";
import { UserMinus } from "lucide-react";
import { Button, Card, EmptyState, Select } from "@/components/ui";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { useMe } from "@/features/auth/api";
import { ROLE_LABELS } from "@/features/auth/role-labels";
import { useChurch } from "@/features/church/church-context";
import { formatDate } from "@/lib/format";
import { useMembers, useRemoveMember, useSetRole } from "../api";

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
    if (ok) remove.mutate(member.id);
  }

  return (
    <div className="flex flex-col gap-3">
      {actionError && <ErrorText>{actionError.message}</ErrorText>}
      <Card className="p-0">
        <ul className="divide-y divide-line">
          {members.map((member) => {
            const isMe = member.id === me?.id;
            const manageable = canManage(myRole, member, isMe);
            return (
              <li
                key={member.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 flex-col gap-0.5">
                  <p className="text-body font-semibold">
                    {member.displayName}
                    {isMe && <span className="text-text-2"> (you)</span>}
                  </p>
                  <p className="truncate text-small text-text-2">
                    {member.email ? `${member.email} · ` : ""}Joined {formatDate(member.joinedAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {manageable ? (
                    <>
                      <div className="w-40">
                        <Select
                          label={`Role for ${member.displayName}`}
                          hideLabel
                          value={member.role}
                          disabled={setRole.isPending}
                          onChange={(event) =>
                            setRole.mutate({
                              memberId: member.id,
                              role: event.target.value as OrgRole,
                            })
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
                    <span className="text-small font-semibold text-text-2">
                      {ROLE_LABELS[member.role]}
                    </span>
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
