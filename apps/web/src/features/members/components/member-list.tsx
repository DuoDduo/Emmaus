"use client";

import { MEMBER_ROLES, type MemberRole } from "@emmaus/shared";
import { Card, EmptyState, Select } from "@/components/ui";
import { useMe } from "@/features/auth/api";
import { ROLE_LABELS } from "@/features/auth/role-labels";
import { formatDate } from "@/lib/format";
import { useMembers, useSetRole } from "../api";

/** Admins see everyone and choose who can lead sessions. */
export function MemberList() {
  const { data: me } = useMe();
  const { data: members, isPending, isError, error } = useMembers();
  const setRole = useSetRole();

  if (isPending) return <p className="text-body text-text-2">Loading members…</p>;
  if (isError) {
    return (
      <p role="alert" className="text-body text-error">
        {error.message}
      </p>
    );
  }
  if (members.length === 0) {
    return <EmptyState title="No members yet" description="Share the Join link with church." />;
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-small text-text-2">
        Leaders can plan sessions, run quizzes and record. Admins can also change roles.
      </p>
      {setRole.isError && (
        <p role="alert" className="text-small text-error">
          {setRole.error.message}
        </p>
      )}

      <Card className="p-0">
        <ul className="divide-y divide-line">
          {members.map((member) => {
            const isMe = member.id === me?.id;
            return (
              <li
                key={member.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex flex-col gap-0.5">
                  <p className="text-body font-semibold">
                    {member.displayName}
                    {isMe && <span className="text-text-2"> (you)</span>}
                  </p>
                  <p className="text-small text-text-2">Joined {formatDate(member.createdAt)}</p>
                </div>
                <div className="sm:w-44">
                  <Select
                    label={`Role for ${member.displayName}`}
                    hideLabel
                    value={member.role}
                    disabled={isMe || setRole.isPending}
                    onChange={(event) =>
                      setRole.mutate({
                        memberId: member.id,
                        role: event.target.value as MemberRole,
                      })
                    }
                  >
                    {MEMBER_ROLES.map((role) => (
                      <option key={role} value={role}>
                        {ROLE_LABELS[role]}
                      </option>
                    ))}
                  </Select>
                </div>
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}
