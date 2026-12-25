"use client";

import { MEMBER_ENTRY, memberEntryOf, type MemberEntry } from "@emmaus/shared";
import { Select } from "@/components/ui";

/** Leaders: whether members come straight in, or wait to be let in like guests. */
export function MemberEntrySelect({
  membersWait,
  onChange,
  disabled,
}: {
  membersWait: boolean;
  onChange: (membersWait: boolean) => void;
  disabled?: boolean;
}) {
  const value = memberEntryOf(membersWait);
  return (
    <Select
      label="Who can come straight in?"
      hint={MEMBER_ENTRY[value].help}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value === "wait")}
    >
      {(Object.keys(MEMBER_ENTRY) as MemberEntry[]).map((option) => (
        <option key={option} value={option}>
          {MEMBER_ENTRY[option].label}
        </option>
      ))}
    </Select>
  );
}
