"use client";

import type { Member } from "@emmaus/shared";
import { Input } from "@/components/ui";
import { cn } from "@/lib/cn";
import { leadsHere, type PeopleFilter, type usePeopleFilter } from "../use-people-filter";

/** The search box and Everyone / Leaders / Members above a list of people. */
export function PeopleFilterBar({
  members,
  people,
}: {
  members: Member[];
  people: ReturnType<typeof usePeopleFilter>;
}) {
  const leaders = members.filter(leadsHere).length;
  const options: { id: PeopleFilter; label: string; count: number }[] = [
    { id: "all", label: "Everyone", count: members.length },
    { id: "leaders", label: "Leaders", count: leaders },
    { id: "members", label: "Members", count: members.length - leaders },
  ];
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="sm:w-80">
        <Input
          label="Search people"
          type="search"
          placeholder="Type a name"
          autoComplete="off"
          value={people.query}
          onChange={(event) => people.setQuery(event.target.value)}
        />
      </div>
      <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={people.filter === option.id}
            onClick={() => people.setFilter(option.id)}
            className={cn(
              "h-11 rounded-pill border px-4 text-small font-semibold",
              people.filter === option.id
                ? "border-action bg-chip text-text"
                : "border-line text-text-2 hover:bg-panel hover:text-text",
            )}
          >
            {option.label} <span className="font-normal">{option.count}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
