import {
  hasRole,
  INVITABLE_ROLES,
  ORG_ROLES,
  type InvitableRole,
  type Member,
  type OrgRole,
} from "@emmaus/shared";
import { UserPlus } from "lucide-react-native";
import { useState } from "react";
import { Share, StyleSheet } from "react-native";
import { confirm } from "@/components/dialog";
import { Select } from "@/components/form";
import { Badge, Body, Button, Card, Message, Segmented, TextField } from "@/components/ui";
import { ROLE_LABELS, useMe, useMembers } from "@/features/church/api";
import { useChurchSlug } from "@/features/church/church-slug";
import {
  useCreateInvitation,
  useDecideRequest,
  useInvitations,
  useJoinRequests,
  useRemoveMember,
  useRevokeInvitation,
  useSetRole,
} from "@/features/manage/api";
import { formatDay, Line, Loaded, ManagePage, Problem, Section } from "@/features/manage/parts";

/** Same words as the website. */
const ROLE_DESCRIPTIONS: Record<InvitableRole, string> = {
  member: "Joins sessions, answers quizzes, watches recordings.",
  leader: "Also plans sessions, records, sends announcements and approves join requests.",
  pastor: "Also invites people, sets member and leader roles, branding and settings.",
  admin: "Also makes pastors, manages campuses and sees the audit log.",
};

/** Roles this person may give: pastors up to leader, admins up to pastor, owners up to
 * admin. The same rules as the server's, which has the final say. */
function rolesToGive(actor: OrgRole): InvitableRole[] {
  const top: OrgRole = actor === "owner" ? "admin" : actor === "admin" ? "pastor" : "leader";
  return INVITABLE_ROLES.filter((role) => hasRole(top, role));
}

/** Whether this person may change or remove `member` at all. */
function canManage(actor: OrgRole, member: Member, isMe: boolean): boolean {
  if (isMe || member.role === "owner") return false;
  if (member.role === "admin") return actor === "owner";
  if (member.role === "pastor") return hasRole(actor, "admin");
  return hasRole(actor, "pastor");
}

const leads = (member: Member) => member.role !== "member";

/** Who is waiting to join, invitations, and everyone's role. */
export default function ManageMembers() {
  const slug = useChurchSlug();
  const members = useMembers(slug);
  const requests = useJoinRequests();
  return (
    <ManagePage
      title="Members"
      intro="Approve people, invite others and choose who leads."
      minimum="leader"
      refreshing={members.isRefetching}
      onRefresh={() => {
        void members.refetch();
        void requests.refetch();
      }}
    >
      {(church, can) => (
        <>
          <Requests />
          {can("pastor") ? <Invite myRole={church.myRole} churchName={church.name} /> : null}
          {can("pastor") ? <Invitations /> : null}
          <Everyone slug={slug} myRole={church.myRole} />
        </>
      )}
    </ManagePage>
  );
}

function Requests() {
  const requests = useJoinRequests();
  const decide = useDecideRequest();
  const [done, setDone] = useState<string>();
  const answer = (person: Member, approve: boolean) => {
    setDone(undefined);
    decide.mutate(
      { memberId: person.id, approve },
      {
        onSuccess: () =>
          setDone(
            approve
              ? `${person.displayName} is now a member.`
              : `You declined ${person.displayName}.`,
          ),
      },
    );
  };
  return (
    <Section title="Waiting to join">
      <Message tone="ok" text={done} />
      <Loaded query={requests}>
        {(people) =>
          people.length ? (
            <Card style={styles.list}>
              {people.map((person, i) => (
                <Line
                  key={person.id}
                  person={person.displayName}
                  title={person.displayName}
                  detail={`${person.email ? `${person.email} · ` : ""}Asked ${formatDay(
                    person.joinedAt,
                  )}`}
                  last={i === people.length - 1}
                >
                  <Button
                    label="Approve"
                    size="sm"
                    disabled={decide.isPending}
                    accessibilityHint={person.displayName}
                    onPress={() => answer(person, true)}
                  />
                  <Button
                    label="Decline"
                    size="sm"
                    variant="secondary"
                    disabled={decide.isPending}
                    accessibilityHint={person.displayName}
                    onPress={() =>
                      confirm({
                        title: `Decline ${person.displayName}?`,
                        body: "They can ask to join again.",
                        yes: "Decline",
                        danger: true,
                        onYes: () => answer(person, false),
                      })
                    }
                  />
                </Line>
              ))}
            </Card>
          ) : (
            <Body muted>No one is waiting to join.</Body>
          )
        }
      </Loaded>
      <Problem errors={[decide.error]} />
    </Section>
  );
}

function Invite({ myRole, churchName }: { myRole: OrgRole; churchName: string }) {
  const create = useCreateInvitation();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<InvitableRole>("member");
  const [open, setOpen] = useState(false);
  const made = create.data;
  if (!open) {
    return (
      <Button
        label="Invite someone"
        icon={UserPlus}
        variant="secondary"
        onPress={() => setOpen(true)}
      />
    );
  }
  return (
    <Section title="Invite someone" action={{ label: "Close", onPress: () => setOpen(false) }}>
      <Card>
        <Body muted>
          An invitation lets one person in straight away, with the role you choose. They sign in
          with the email you type here.
        </Body>
        <TextField
          label="Their email"
          input={{
            value: email,
            onChangeText: setEmail,
            keyboardType: "email-address",
            autoCapitalize: "none",
            autoCorrect: false,
          }}
        />
        <Select
          label="Role"
          hint={ROLE_DESCRIPTIONS[role]}
          value={role}
          onChange={setRole}
          options={rolesToGive(myRole).map((value) => ({ value, label: ROLE_LABELS[value] }))}
        />
        <Problem errors={[create.error]} />
        <Button
          label="Send invitation"
          disabled={!/^\S+@\S+\.\S+$/.test(email.trim())}
          busy={create.isPending}
          onPress={() =>
            create.mutate({ email: email.trim(), role }, { onSuccess: () => setEmail("") })
          }
        />
        {made ? (
          <>
            <Body>
              {made.emailed
                ? `We emailed the invitation to ${made.email}. You can also send them the link.`
                : `Send the link to ${made.email}.`}
            </Body>
            <Body muted>
              It works once, for 14 days, and only for that email address. The link is shown only
              now.
            </Body>
            <Button
              label="Share the link"
              variant="secondary"
              onPress={() =>
                void Share.share({
                  message: `You are invited to ${churchName} on Emmaus:\n${made.link}`,
                }).catch(() => undefined)
              }
            />
          </>
        ) : null}
      </Card>
    </Section>
  );
}

function Invitations() {
  const invitations = useInvitations();
  const revoke = useRevokeInvitation();
  if (invitations.data?.length === 0) return null;
  return (
    <Section title="Open invitations">
      <Loaded query={invitations}>
        {(open) =>
          open.length ? (
            <Card style={styles.list}>
              {open.map((invitation, i) => (
                <Line
                  key={invitation.id}
                  title={invitation.email}
                  detail={`${ROLE_LABELS[invitation.role]} · expires ${formatDay(
                    invitation.expiresAt,
                  )}`}
                  last={i === open.length - 1}
                >
                  {invitation.state === "expired" ? (
                    <Badge tone="warning" label="Expired" />
                  ) : null}
                  <Button
                    label="Revoke"
                    size="sm"
                    variant="ghost"
                    disabled={revoke.isPending}
                    accessibilityHint={invitation.email}
                    onPress={() =>
                      confirm({
                        title: `Take back the invitation to ${invitation.email}?`,
                        body: "Its link stops working.",
                        yes: "Revoke",
                        danger: true,
                        onYes: () => revoke.mutate(invitation.id),
                      })
                    }
                  />
                </Line>
              ))}
            </Card>
          ) : (
            <Body muted>No open invitations.</Body>
          )
        }
      </Loaded>
      <Problem errors={[revoke.error]} />
    </Section>
  );
}

function Everyone({ slug, myRole }: { slug: string; myRole: OrgRole }) {
  const members = useMembers(slug);
  const me = useMe().data;
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "leaders" | "members">("all");
  const [open, setOpen] = useState<string>();
  const [done, setDone] = useState<string>();
  const wanted = search.trim().toLowerCase();
  return (
    <Section title="Everyone">
      <Loaded query={members}>
        {(all) => {
          const shown = all
            .filter(
              (member) =>
                member.displayName.toLowerCase().includes(wanted) &&
                (filter === "all" || leads(member) === (filter === "leaders")),
            )
            .sort(
              (a, b) =>
                ORG_ROLES.indexOf(b.role) - ORG_ROLES.indexOf(a.role) ||
                a.displayName.localeCompare(b.displayName),
            );
          const leaders = all.filter(leads).length;
          return (
            <>
              {all.length > 8 ? (
                <>
                  <TextField
                    label="Find someone"
                    input={{
                      value: search,
                      onChangeText: setSearch,
                      placeholder: "Type a name",
                      autoCorrect: false,
                    }}
                  />
                  <Segmented
                    value={filter}
                    onChange={setFilter}
                    options={[
                      { value: "all", label: `All ${all.length}` },
                      { value: "leaders", label: `Leaders ${leaders}` },
                      { value: "members", label: `Members ${all.length - leaders}` },
                    ]}
                  />
                </>
              ) : null}
              <Message tone="ok" text={done} />
              {shown.length ? (
                <Card style={styles.list}>
                  {shown.map((member, i) => {
                    const isMe = member.id === me?.id;
                    const joined = `Joined ${formatDay(member.joinedAt)}`;
                    return (
                      <Line
                        key={member.id}
                        person={member.displayName}
                        title={isMe ? `${member.displayName} (you)` : member.displayName}
                        detail={[ROLE_LABELS[member.role], member.email, joined]
                          .filter(Boolean)
                          .join(" · ")}
                        last={i === shown.length - 1}
                      >
                        {canManage(myRole, member, isMe) ? (
                          open === member.id ? (
                            <Change
                              member={member}
                              myRole={myRole}
                              onDone={(message) => {
                                setOpen(undefined);
                                setDone(message);
                              }}
                            />
                          ) : (
                            <Button
                              label="Change"
                              size="sm"
                              variant="secondary"
                              accessibilityHint={`Role or removal for ${member.displayName}`}
                              onPress={() => {
                                setDone(undefined);
                                setOpen(member.id);
                              }}
                            />
                          )
                        ) : null}
                      </Line>
                    );
                  })}
                </Card>
              ) : (
                <Body muted>No one matches. Try another name, or look in All.</Body>
              )}
            </>
          );
        }}
      </Loaded>
    </Section>
  );
}

/** Give one person another role, or remove them. */
function Change({
  member,
  myRole,
  onDone,
}: {
  member: Member;
  myRole: OrgRole;
  onDone: (message?: string) => void;
}) {
  const setRole = useSetRole();
  const remove = useRemoveMember();
  const busy = setRole.isPending || remove.isPending;
  return (
    <Card style={styles.change}>
      <Select
        label="Role"
        value={member.role}
        disabled={busy}
        options={rolesToGive(myRole).map((value) => ({ value, label: ROLE_LABELS[value] }))}
        onChange={(role) => {
          if (role === member.role || role === "owner") return;
          confirm({
            title: `Change ${member.displayName} to ${ROLE_LABELS[role]}?`,
            body: ROLE_DESCRIPTIONS[role],
            yes: "Change role",
            onYes: () =>
              setRole.mutate(
                { memberId: member.id, role },
                {
                  onSuccess: () =>
                    onDone(`${member.displayName}’s role is now ${ROLE_LABELS[role]}.`),
                },
              ),
          });
        }}
      />
      <Problem errors={[setRole.error, remove.error]} />
      <Button
        label="Remove from this church"
        size="sm"
        variant="danger"
        disabled={busy}
        onPress={() =>
          confirm({
            title: `Remove ${member.displayName} from this church?`,
            yes: "Remove",
            danger: true,
            onYes: () =>
              remove.mutate(member.id, {
                onSuccess: () => onDone(`${member.displayName} is no longer in this church.`),
              }),
          })
        }
      />
      <Button label="Close" size="sm" variant="ghost" onPress={() => onDone()} />
    </Card>
  );
}

const styles = StyleSheet.create({
  list: { gap: 0, paddingVertical: 4 },
  change: { flexGrow: 1, padding: 14, gap: 12 },
});
