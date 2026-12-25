import type { OrganizationView } from "@emmaus/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import type { TextInputProps } from "react-native";
import { confirm } from "@/components/dialog";
import { CheckRow, Select } from "@/components/form";
import { Body, Button, Card, Message, SectionTitle, TextField } from "@/components/ui";
import { churchApi, meKey, useMembers } from "@/features/church/api";
import { useUpdateChurch } from "@/features/manage/api";
import { ManagePage, Problem } from "@/features/manage/parts";
import { send } from "@/lib/api-client";

/** Phones do not all list every time zone, so these common ones are always offered. */
const COMMON_ZONES = [
  "Africa/Accra",
  "Africa/Cairo",
  "Africa/Johannesburg",
  "Africa/Kampala",
  "Africa/Lagos",
  "Africa/Nairobi",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/New_York",
  "America/Sao_Paulo",
  "America/Toronto",
  "Asia/Dubai",
  "Asia/Hong_Kong",
  "Asia/Kolkata",
  "Asia/Manila",
  "Asia/Singapore",
  "Australia/Sydney",
  "Europe/Berlin",
  "Europe/Dublin",
  "Europe/London",
  "Europe/Paris",
  "Pacific/Auckland",
  "UTC",
];

function timeZones(current: string): string[] {
  let all = COMMON_ZONES;
  try {
    all = Intl.supportedValuesOf("timeZone");
  } catch {
    // This phone cannot list them; the common ones are enough.
  }
  return all.includes(current) ? all : [current, ...all];
}

/** The church's details and who can join; and, for the owner, handing it on or closing it. */
export default function ChurchSettings() {
  return (
    <ManagePage title="Settings" intro="Church details and who can join." minimum="pastor">
      {(church, can) => (
        <>
          <Details key={church.id} church={church} />
          {can("owner") ? <OwnerOnly church={church} /> : null}
        </>
      )}
    </ManagePage>
  );
}

function Details({ church }: { church: OrganizationView }) {
  const update = useUpdateChurch();
  const [form, setForm] = useState({
    name: church.name,
    denomination: church.denomination ?? "",
    description: church.description ?? "",
    websiteUrl: church.websiteUrl ?? "",
    address: church.address ?? "",
    city: church.city ?? "",
    phone: church.phone ?? "",
    contactEmail: church.contactEmail ?? "",
    country: church.country ?? "",
  });
  const [timezone, setTimezone] = useState(church.timezone);
  const [isPublic, setIsPublic] = useState(church.isPublic);
  const [allowJoin, setAllowJoin] = useState(church.allowJoinRequests);

  type Key = keyof typeof form;
  const field = (key: Key, label: string, input: TextInputProps = {}, hint?: string) => (
    <TextField
      label={label}
      hint={hint}
      input={{
        ...input,
        value: form[key],
        onChangeText: (value) => setForm((now) => ({ ...now, [key]: value })),
      }}
    />
  );
  const value = (key: Key) => form[key].trim();
  const plain: TextInputProps = { autoCapitalize: "none", autoCorrect: false };

  const problem =
    value("name").length < 2
      ? "The church needs a name."
      : value("websiteUrl") && !value("websiteUrl").startsWith("https://")
        ? "The website must start with https://"
        : value("country") && !/^[A-Za-z]{2}$/.test(value("country"))
          ? "Use a two-letter country code, e.g. NG or GB."
          : value("phone") && !/^\+?[0-9 ()-]{5,40}$/.test(value("phone"))
            ? "Use digits, spaces and a leading + for the phone."
            : value("city") && value("city").length < 2
              ? "The town needs at least 2 letters, or leave it empty."
              : undefined;

  function save() {
    update.save({
      name: value("name"),
      description: value("description") || null,
      websiteUrl: value("websiteUrl") || null,
      contactEmail: value("contactEmail") || null,
      timezone,
      country: value("country").toUpperCase() || null,
      city: value("city") || null,
      address: value("address") || null,
      phone: value("phone") || null,
      denomination: value("denomination") || null,
      isPublic,
      allowJoinRequests: allowJoin,
    });
  }

  return (
    <>
      <Card>
        <SectionTitle title="Your church" />
        {field("name", "Church name", { maxLength: 120 })}
        {field("denomination", "Denomination or network", { maxLength: 80 })}
        {field(
          "description",
          "About the church",
          { multiline: true, maxLength: 2000 },
          "Shown to visitors on your public page.",
        )}
      </Card>
      <Card>
        <SectionTitle title="Where to find you" />
        {field("websiteUrl", "Website", {
          ...plain,
          keyboardType: "url",
          placeholder: "https://",
        })}
        {field("address", "Street address", { maxLength: 240 })}
        {field("city", "Town or city", { maxLength: 120 })}
        {field("phone", "Phone", { maxLength: 40, keyboardType: "phone-pad" })}
        {field("contactEmail", "Contact email", { ...plain, keyboardType: "email-address" })}
        <Select
          label="Time zone"
          value={timezone}
          onChange={setTimezone}
          options={timeZones(church.timezone).map((zone) => ({
            value: zone,
            label: zone.replace(/_/g, " "),
          }))}
        />
        {field("country", "Country code", {
          maxLength: 2,
          autoCapitalize: "characters",
          placeholder: "NG",
        })}
      </Card>
      <Card>
        <SectionTitle title="Who can join" />
        <CheckRow
          label="Public church page"
          description={
            "Visitors can see your name, logo and tagline. Members' details are never public."
          }
          checked={isPublic}
          onChange={setIsPublic}
        />
        <CheckRow
          label="Let people ask to join"
          description={
            "Signed-in people can request to join; an admin approves them. Invitations work " +
            "either way."
          }
          checked={allowJoin}
          onChange={setAllowJoin}
        />
      </Card>
      <Message text={problem} />
      <Problem errors={[update.error]} />
      <Message tone="ok" text={update.isSuccess ? "Saved." : undefined} />
      <Button
        label="Save settings"
        disabled={Boolean(problem)}
        busy={update.isPending}
        onPress={save}
      />
    </>
  );
}

/** Rare and serious, so they stay folded away from the everyday settings. */
function OwnerOnly({ church }: { church: OrganizationView }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        label={open ? "Hide owner options" : "Hand on or close the church"}
        variant="ghost"
        onPress={() => setOpen(!open)}
      />
      {open ? (
        <>
          <HandOn church={church} />
          <CloseChurch church={church} />
        </>
      ) : null}
    </>
  );
}

/** Owner only. The church's name must be typed, and the server checks it too. */
function HandOn({ church }: { church: OrganizationView }) {
  const queryClient = useQueryClient();
  const members = useMembers(church.slug).data?.filter((member) => member.role !== "owner") ?? [];
  const [newOwner, setNewOwner] = useState("");
  const [typed, setTyped] = useState("");
  const person = members.find((member) => member.id === newOwner);
  const transfer = useMutation({
    mutationFn: () =>
      send("POST", churchApi(church.slug, "/transfer-ownership"), {
        profileId: newOwner,
        confirmName: typed.trim(),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["church", church.slug] });
      void queryClient.invalidateQueries({ queryKey: ["members", church.slug] });
      void queryClient.invalidateQueries({ queryKey: meKey });
    },
  });
  return (
    <Card>
      <SectionTitle title="Hand the church on" />
      <Body muted>The new owner manages billing and admins. You stay on as an admin.</Body>
      <Select
        label="New owner"
        placeholder="Choose a member"
        value={newOwner}
        onChange={setNewOwner}
        options={members.map((member) => ({ value: member.id, label: member.displayName }))}
      />
      <TextField
        label={`Type "${church.name}" to confirm`}
        input={{ value: typed, onChangeText: setTyped, autoCorrect: false }}
      />
      <Problem errors={[transfer.error]} />
      <Button
        label="Hand on ownership"
        variant="secondary"
        disabled={!person || typed.trim() !== church.name}
        busy={transfer.isPending}
        onPress={() =>
          confirm({
            title: `Make ${person?.displayName} the owner of ${church.name}?`,
            yes: "Make owner",
            danger: true,
            onYes: () => transfer.mutate(),
          })
        }
      />
    </Card>
  );
}

/** Owner only. Nothing is deleted; Emmaus support can open the church again. */
function CloseChurch({ church }: { church: OrganizationView }) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState("");
  const [typed, setTyped] = useState("");
  const close = useMutation({
    mutationFn: () =>
      send("POST", churchApi(church.slug, "/close"), {
        confirmName: typed.trim(),
        reason: reason.trim() || undefined,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: meKey });
      router.dismissTo("/churches");
    },
  });
  return (
    <Card>
      <SectionTitle title="Close the church" />
      <Body muted>
        Members lose access and reminders stop. Nothing is deleted: write to Emmaus support to
        reopen it.
      </Body>
      <TextField
        label="Reason (optional)"
        input={{ value: reason, onChangeText: setReason, multiline: true, maxLength: 500 }}
      />
      <TextField
        label={`Type "${church.name}" to confirm`}
        input={{ value: typed, onChangeText: setTyped, autoCorrect: false }}
      />
      <Problem errors={[close.error]} />
      <Button
        label="Close the church"
        variant="danger"
        disabled={typed.trim() !== church.name}
        busy={close.isPending}
        onPress={() =>
          confirm({
            title: `Close ${church.name}?`,
            body: "Members lose access straight away.",
            yes: "Close the church",
            danger: true,
            onYes: () => close.mutate(),
          })
        }
      />
    </Card>
  );
}
