"use client";

import { Mail } from "lucide-react";
import { Badge, Card, EmptyState } from "@/components/ui";
import { Initials } from "@/components/ui/initials";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { useMe } from "@/features/auth/api";
import { ROLE_LABELS } from "@/features/auth/role-labels";
import { cn } from "@/lib/cn";
import { useMembers } from "../api";
import { leadsHere, usePeopleFilter } from "../use-people-filter";
import { PeopleFilterBar } from "./people-filter";

/** Everyone in the church, who leads first. Emails show only for pastors and above (API
 * rule). */
export function Directory() {
  const { data: members, isPending, isError, error } = useMembers("active");
  const me = useMe().data?.id;
  const people = usePeopleFilter(members);

  if (isPending) return <LoadingText>Loading people…</LoadingText>;
  if (isError) return <ErrorText>{error.message}</ErrorText>;

  return (
    <div className="flex flex-col gap-5">
      <PeopleFilterBar members={members} people={people} />
      {people.shown.length === 0 ? (
        <EmptyState title="No one matches" description="Try another name, or show everyone." />
      ) : (
        <Card className="p-0">
          <ul className="divide-y divide-line">
            {people.shown.map((member) => (
              <li key={member.id} className="flex items-center gap-4 px-4 py-3 sm:px-5">
                <Initials name={member.displayName} />
                <div className="min-w-0 flex-1">
                  <p className="text-body font-semibold">
                    {member.displayName}
                    {member.id === me && <span className="text-text-2"> (you)</span>}
                  </p>
                  {member.email && (
                    <p className="truncate text-small text-text-2">{member.email}</p>
                  )}
                </div>
                {leadsHere(member) && <Badge>{ROLE_LABELS[member.role]}</Badge>}
                {member.email && member.id !== me && (
                  <a
                    href={`mailto:${member.email}`}
                    aria-label={`Email ${member.displayName}`}
                    className={cn(
                      "flex size-11 shrink-0 items-center justify-center",
                      "rounded-pill hover:bg-panel",
                    )}
                  >
                    <Mail size={18} aria-hidden />
                  </a>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
