import type { Group, GroupKind } from "@emmaus/shared";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { confirm } from "@/components/dialog";
import { Select } from "@/components/form";
import { Body, Button, Card, Message, TextField } from "@/components/ui";
import { useMembers } from "@/features/church/api";
import { useChurchSlug } from "@/features/church/church-slug";
import {
  useCampuses,
  useCreateCampus,
  useCreateGroup,
  useDeleteCampus,
  useDeleteGroup,
  useGroupMembers,
  useGroupMembership,
  useGroups,
} from "@/features/manage/api";
import { Line, Loaded, ManagePage, Problem, Section } from "@/features/manage/parts";

const KINDS: { value: GroupKind; label: string }[] = [
  { value: "small_group", label: "Small group" },
  { value: "ministry", label: "Ministry" },
  { value: "department", label: "Department" },
];
const kindLabel = (kind: GroupKind) => KINDS.find((k) => k.value === kind)?.label ?? kind;

/** Groups with their own people, and the places the church meets. */
export default function Groups() {
  const groups = useGroups();
  return (
    <ManagePage
      title="Groups"
      intro="Small groups, ministries and departments, each with its own people."
      minimum="pastor"
      refreshing={groups.isRefetching}
      onRefresh={() => void groups.refetch()}
    >
      {(_church, can) => (
        <>
          <GroupList />
          <AddGroup />
          <Campuses canEdit={can("admin")} />
        </>
      )}
    </ManagePage>
  );
}

function GroupList() {
  const groups = useGroups();
  const [open, setOpen] = useState<string>();
  return (
    <Section title="Your groups">
      <Loaded query={groups}>
        {(all) =>
          all.length ? (
            <Card style={styles.list}>
              {all.map((group, i) => (
                <Line
                  key={group.id}
                  title={group.name}
                  detail={`${kindLabel(group.kind)} · ${group.memberCount} people`}
                  last={i === all.length - 1}
                >
                  <Button
                    label={open === group.id ? "Close" : "People"}
                    size="sm"
                    variant="secondary"
                    accessibilityHint={group.name}
                    onPress={() => setOpen(open === group.id ? undefined : group.id)}
                  />
                  {open === group.id ? <GroupPeople group={group} /> : null}
                </Line>
              ))}
            </Card>
          ) : (
            <Body muted>No groups yet.</Body>
          )
        }
      </Loaded>
    </Section>
  );
}

function GroupPeople({ group }: { group: Group }) {
  const people = useGroupMembers(group.id);
  const directory = useMembers(useChurchSlug());
  const membership = useGroupMembership(group.id);
  const remove = useDeleteGroup();
  const [choice, setChoice] = useState("");
  const inGroup = new Set(people.data?.map((person) => person.profileId));
  const others = directory.data?.filter((member) => !inGroup.has(member.id)) ?? [];
  return (
    <View style={styles.people}>
      <Loaded query={people}>
        {(all) =>
          all.length ? (
            <>
              {all.map((person, i) => (
                <Line
                  key={person.profileId}
                  title={
                    person.role === "leader"
                      ? `${person.displayName} (leader)`
                      : person.displayName
                  }
                  last={i === all.length - 1}
                >
                  <Button
                    label="Remove"
                    size="sm"
                    variant="ghost"
                    disabled={membership.isPending}
                    accessibilityHint={`Takes ${person.displayName} out of ${group.name}`}
                    onPress={() => membership.mutate({ profileId: person.profileId, add: false })}
                  />
                </Line>
              ))}
            </>
          ) : (
            <Body muted>Nobody yet.</Body>
          )
        }
      </Loaded>
      <Select
        label="Add a member"
        value={choice}
        onChange={setChoice}
        options={others.map((member) => ({ value: member.id, label: member.displayName }))}
      />
      <Button
        label="Add"
        size="sm"
        disabled={!choice}
        busy={membership.isPending}
        onPress={() =>
          membership.mutate({ profileId: choice, add: true }, { onSuccess: () => setChoice("") })
        }
      />
      <Button
        label="Delete group"
        size="sm"
        variant="danger"
        disabled={remove.isPending}
        onPress={() =>
          confirm({
            title: `Delete the group ${group.name}?`,
            yes: "Delete group",
            danger: true,
            onYes: () => remove.mutate(group.id),
          })
        }
      />
      <Problem errors={[membership.error, remove.error]} />
    </View>
  );
}

function AddGroup() {
  const campuses = useCampuses().data ?? [];
  const create = useCreateGroup();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<GroupKind>("small_group");
  const [campus, setCampus] = useState("");
  return (
    <Section title="Add a group">
      <Card>
        <TextField
          label="Group name"
          input={{ value: name, onChangeText: setName, maxLength: 80 }}
        />
        <Select label="Kind" value={kind} onChange={setKind} options={KINDS} />
        {campuses.length ? (
          <Select
            label="Campus"
            value={campus}
            onChange={setCampus}
            options={[
              { value: "", label: "All campuses" },
              ...campuses.map(({ id, name: label }) => ({ value: id, label })),
            ]}
          />
        ) : null}
        <Problem errors={[create.error]} />
        <Message
          tone="ok"
          text={
            create.data
              ? `${create.data.name} is ready. Open People above to add its members.`
              : undefined
          }
        />
        <Button
          label="Add group"
          disabled={name.trim().length < 2}
          busy={create.isPending}
          onPress={() =>
            create.mutate(
              { name: name.trim(), kind, campusId: campus || undefined },
              { onSuccess: () => setName("") },
            )
          }
        />
      </Card>
    </Section>
  );
}

function Campuses({ canEdit }: { canEdit: boolean }) {
  const campuses = useCampuses();
  const create = useCreateCampus();
  const remove = useDeleteCampus();
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  return (
    <Section title="Campuses">
      <Loaded query={campuses}>
        {(all) =>
          all.length ? (
            <Card style={styles.list}>
              {all.map((campus, i) => (
                <Line
                  key={campus.id}
                  title={campus.name}
                  detail={campus.address ?? undefined}
                  last={i === all.length - 1}
                >
                  {canEdit ? (
                    <Button
                      label="Remove"
                      size="sm"
                      variant="ghost"
                      disabled={remove.isPending}
                      accessibilityHint={campus.name}
                      onPress={() =>
                        confirm({
                          title: `Remove ${campus.name}?`,
                          body: "Its groups stay.",
                          yes: "Remove campus",
                          danger: true,
                          onYes: () => remove.mutate(campus.id),
                        })
                      }
                    />
                  ) : null}
                </Line>
              ))}
            </Card>
          ) : (
            <Body muted>One location so far. Add campuses as you grow.</Body>
          )
        }
      </Loaded>
      {canEdit ? (
        <Card>
          <TextField
            label="Campus name"
            input={{ value: name, onChangeText: setName, maxLength: 80 }}
          />
          <TextField
            label="Address (optional)"
            input={{ value: address, onChangeText: setAddress, maxLength: 300 }}
          />
          <Button
            label="Add campus"
            disabled={name.trim().length < 2}
            busy={create.isPending}
            onPress={() =>
              create.mutate(
                { name: name.trim(), address: address.trim() || undefined },
                {
                  onSuccess: () => {
                    setName("");
                    setAddress("");
                  },
                },
              )
            }
          />
        </Card>
      ) : null}
      <Problem errors={[create.error, remove.error]} />
    </Section>
  );
}

const styles = StyleSheet.create({
  list: { gap: 0, paddingVertical: 4 },
  people: { width: "100%", gap: 12 },
});
