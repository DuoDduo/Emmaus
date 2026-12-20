"use client";

import { useState } from "react";
import { Card, EmptyState, Input } from "@/components/ui";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { ROLE_LABELS } from "@/features/auth/role-labels";
import { useMembers } from "../api";

/** Everyone in the church, searchable. Emails show only for pastors and above (API rule). */
export function Directory() {
  const { data: members, isPending, isError, error } = useMembers("active");
  const [query, setQuery] = useState("");

  if (isPending) return <LoadingText>Loading people…</LoadingText>;
  if (isError) return <ErrorText>{error.message}</ErrorText>;

  const needle = query.trim().toLowerCase();
  const shown = members.filter((m) => m.displayName.toLowerCase().includes(needle));

  return (
    <div className="flex flex-col gap-4">
      <div className="max-w-sm">
        <Input
          label="Search people"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      {shown.length === 0 ? (
        <EmptyState title="No one matches" description="Try another name." />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {shown.map((member) => (
            <li key={member.id}>
              <Card className="flex flex-col gap-0.5">
                <p className="text-body font-semibold">{member.displayName}</p>
                <p className="text-small text-text-2">
                  {ROLE_LABELS[member.role]}
                  {member.email && ` · ${member.email}`}
                </p>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
