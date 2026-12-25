import { ORG_ROLES, type Member } from "@emmaus/shared";
import { useMemo, useState } from "react";

export type PeopleFilter = "all" | "leaders" | "members";

export const leadsHere = (member: Member) => member.role !== "member";

const byRoleThenName = (a: Member, b: Member) =>
  ORG_ROLES.indexOf(b.role) - ORG_ROLES.indexOf(a.role) ||
  a.displayName.localeCompare(b.displayName);

/** Find people by name and by whether they lead. The highest role comes first, then names. */
export function usePeopleFilter(members: Member[] | undefined) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<PeopleFilter>("all");
  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (members ?? [])
      .filter(
        (m) =>
          m.displayName.toLowerCase().includes(needle) &&
          (filter === "all" || leadsHere(m) === (filter === "leaders")),
      )
      .sort(byRoleThenName);
  }, [members, query, filter]);
  return { query, setQuery, filter, setFilter, shown };
}
