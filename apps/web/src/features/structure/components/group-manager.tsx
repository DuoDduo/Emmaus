"use client";

import { useConfirm } from "@/components/ui/dialog-provider";
import type { Group, GroupKind } from "@emmaus/shared";
import { useState, type FormEvent } from "react";
import { Button, Card, CardEyebrow, Input, Select } from "@/components/ui";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { useChurch } from "@/features/church/church-context";
import { useMembers } from "@/features/members/api";
import {
  useCampuses,
  useCreateGroup,
  useDeleteGroup,
  useGroupMembers,
  useGroupMembership,
  useGroups,
} from "../api";

const KINDS: { value: GroupKind; label: string }[] = [
  { value: "small_group", label: "Small group" },
  { value: "ministry", label: "Ministry" },
  { value: "department", label: "Department" },
];

const kindLabel = (kind: GroupKind) => KINDS.find((k) => k.value === kind)?.label ?? kind;

/** Groups: ministries, departments and small groups, each with its own people. */
export function GroupManager() {
  const { can } = useChurch();
  const groups = useGroups();
  const campuses = useCampuses();
  const create = useCreateGroup();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<GroupKind>("small_group");
  const [campusId, setCampusId] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (name.trim().length < 2) return;
    create.mutate(
      { name: name.trim(), kind, campusId: campusId || undefined },
      { onSuccess: () => setName("") },
    );
  }

  return (
    <Card className="flex flex-col gap-4">
      <CardEyebrow>Groups</CardEyebrow>
      {groups.isPending && <LoadingText>Loading groups…</LoadingText>}
      {groups.data?.length === 0 && <p className="text-small text-text-2">No groups yet.</p>}
      <ul className="flex flex-col gap-3">
        {groups.data?.map((group) => (
          <li key={group.id} className="flex flex-col gap-2 border-b border-line pb-3">
            <div className="flex items-center justify-between gap-3">
              <span>
                <strong>{group.name}</strong>{" "}
                <span className="text-small text-text-2">
                  {kindLabel(group.kind)} · {group.memberCount} people
                </span>
              </span>
              <Button
                size="sm"
                variant="ghost"
                aria-expanded={openId === group.id}
                onClick={() => setOpenId(openId === group.id ? null : group.id)}
              >
                {openId === group.id ? "Close" : "People"}
              </Button>
            </div>
            {openId === group.id && <GroupPeople group={group} canEdit={can("pastor")} />}
          </li>
        ))}
      </ul>
      {groups.isError && <ErrorText>{groups.error.message}</ErrorText>}
      {can("pastor") && (
        <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-3">
          <Input
            label="Group name"
            required
            minLength={2}
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <Select
            label="Kind"
            value={kind}
            onChange={(event) => setKind(event.target.value as GroupKind)}
          >
            {KINDS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
          {(campuses.data?.length ?? 0) > 0 && (
            <Select
              label="Campus"
              value={campusId}
              onChange={(event) => setCampusId(event.target.value)}
            >
              <option value="">All campuses</option>
              {campuses.data?.map((campus) => (
                <option key={campus.id} value={campus.id}>
                  {campus.name}
                </option>
              ))}
            </Select>
          )}
          <Button type="submit" disabled={create.isPending}>
            Add group
          </Button>
        </form>
      )}
      {create.isSuccess && (
        <p role="status" className="text-small font-semibold text-success">
          {create.data.name} is ready. Open People to add its members.
        </p>
      )}
      {create.isError && <ErrorText>{create.error.message}</ErrorText>}
    </Card>
  );
}

function GroupPeople({ group, canEdit }: { group: Group; canEdit: boolean }) {
  const people = useGroupMembers(group.id);
  const directory = useMembers("active", canEdit);
  const membership = useGroupMembership(group.id);
  const confirm = useConfirm();
  const remove = useDeleteGroup();
  const [choice, setChoice] = useState("");
  const inGroup = new Set(people.data?.map((person) => person.profileId));
  const candidates = directory.data?.filter((member) => !inGroup.has(member.id)) ?? [];

  return (
    <div className="flex flex-col gap-2 pl-2">
      {people.isPending && <LoadingText>Loading people…</LoadingText>}
      {people.isError && <ErrorText>{people.error.message}</ErrorText>}
      <ul className="flex flex-col gap-1">
        {people.data?.length === 0 && <li className="text-small text-text-2">Nobody yet.</li>}
        {people.data?.map((person) => (
          <li key={person.profileId} className="flex items-center justify-between text-small">
            <span>
              {person.displayName}
              {person.role === "leader" && " (leader)"}
            </span>
            {canEdit && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => membership.mutate({ profileId: person.profileId, add: false })}
              >
                Remove
              </Button>
            )}
          </li>
        ))}
      </ul>
      {canEdit && (
        <div className="flex flex-wrap items-end gap-2">
          <Select label="Add a member" value={choice} onChange={(e) => setChoice(e.target.value)}>
            <option value="">Choose…</option>
            {candidates.map((member) => (
              <option key={member.id} value={member.id}>
                {member.displayName}
              </option>
            ))}
          </Select>
          <Button
            size="sm"
            disabled={!choice || membership.isPending}
            onClick={() =>
              membership.mutate(
                { profileId: choice, add: true },
                { onSuccess: () => setChoice("") },
              )
            }
          >
            Add
          </Button>
          <Button
            size="sm"
            variant="danger"
            onClick={async () => {
              const ok = await confirm({
                title: `Delete the group ${group.name}?`,
                confirmLabel: "Delete group",
                danger: true,
              });
              if (ok) remove.mutate(group.id);
            }}
          >
            Delete group
          </Button>
        </div>
      )}
      {membership.isError && <ErrorText>{membership.error.message}</ErrorText>}
      {remove.isError && <ErrorText>{remove.error.message}</ErrorText>}
    </div>
  );
}
