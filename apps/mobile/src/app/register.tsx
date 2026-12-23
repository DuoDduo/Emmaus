import {
  SLUG_PATTERN,
  type CreateOrganizationInput,
  type Organization,
  type SlugCheck,
} from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import type { TextInputProps } from "react-native";
import {
  Body,
  Button,
  Card,
  EmptyState,
  Message,
  PageTitle,
  Screen,
  SectionTitle,
  TextField,
} from "@/components/ui";
import { meKey } from "@/features/church/api";
import { api, errorMessage, send } from "@/lib/api-client";

/** "Grace Chapel, Lagos" -> "grace-chapel-lagos", the same way the website does it. */
function slugFromName(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
}

function phoneTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/** Whether an address is free, asked a moment after typing stops. */
function useAddressCheck(address: string) {
  const [settled, setSettled] = useState(address);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(address), 400);
    return () => clearTimeout(timer);
  }, [address]);
  const check = useQuery({
    queryKey: ["slug-check", settled],
    queryFn: () => api<SlugCheck>(`/orgs/check-slug?slug=${encodeURIComponent(settled)}`),
    enabled: SLUG_PATTERN.test(settled),
    staleTime: 10_000,
  });
  return settled === address ? check.data : undefined;
}

const EMPTY = {
  name: "",
  denomination: "",
  about: "",
  street: "",
  city: "",
  country: "",
  phone: "",
  contactEmail: "",
  website: "",
  role: "",
  note: "",
};

/** Apply for a church. Emmaus staff review each one before it opens; every church starts
 * on the free plan. */
export default function Register() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(EMPTY);
  // The address follows the name until the person edits it themselves.
  const [ownAddress, setOwnAddress] = useState<string>();
  const address = ownAddress ?? slugFromName(form.name);
  const wellFormed = SLUG_PATTERN.test(address);
  const check = useAddressCheck(address);
  const register = useMutation({
    mutationFn: (input: CreateOrganizationInput) => send<Organization>("POST", "/orgs", input),
    onSuccess: (church) => {
      void queryClient.invalidateQueries({ queryKey: meKey });
      // Staff's own churches open at once; everyone else waits for review.
      if (church.status === "active") {
        router.replace({ pathname: "/c/[slug]", params: { slug: church.slug } });
      }
    },
  });

  type Key = keyof typeof EMPTY;
  const value = (key: Key) => form[key].trim();
  const optional = (key: Key) => value(key) || undefined;
  const field = (key: Key, label: string, input: TextInputProps = {}, hint?: string) => (
    <TextField
      label={label}
      hint={hint}
      input={{
        ...input,
        value: form[key],
        onChangeText: (text) => setForm((now) => ({ ...now, [key]: text })),
      }}
    />
  );

  const problem =
    value("country") && !/^[A-Za-z]{2}$/.test(value("country"))
      ? "Use a two-letter country code, e.g. NG or GB."
      : value("phone") && !/^\+?[0-9 ()-]{5,40}$/.test(value("phone"))
        ? "Use digits, spaces and a leading + for the phone."
        : undefined;
  const ready =
    check?.available === true &&
    value("name").length >= 2 &&
    value("city").length >= 2 &&
    value("role").length >= 2 &&
    !problem;

  const hint = !address
    ? "Lowercase letters, numbers and hyphens."
    : !wellFormed
      ? "Use 3 to 40 lowercase letters, numbers and hyphens."
      : !check
        ? "Checking whether this address is free…"
        : check.available
          ? "This address is free."
          : (check.reason ?? "Taken.");

  function submit() {
    const site = value("website");
    register.mutate({
      name: value("name"),
      slug: address,
      timezone: phoneTimezone(),
      city: value("city"),
      applicantRole: value("role"),
      websiteUrl: site ? (site.startsWith("https://") ? site : `https://${site}`) : undefined,
      applicationNote: optional("note"),
      description: optional("about"),
      denomination: optional("denomination"),
      address: optional("street"),
      country: optional("country")?.toUpperCase(),
      phone: optional("phone"),
      contactEmail: optional("contactEmail"),
      planId: "free",
    });
  }

  if (register.isSuccess && register.data.status !== "active") {
    return (
      <Screen>
        <EmptyState
          title="Application sent"
          message={
            `Thank you. We will look at ${register.data.name} and email you, usually within two ` +
            "working days. You can see where it stands under Your churches."
          }
        >
          <Button label="Your churches" onPress={() => router.dismissTo("/churches")} />
        </EmptyState>
      </Screen>
    );
  }

  return (
    <Screen>
      <PageTitle
        eyebrow="For church leaders"
        title="Bring your church to Emmaus"
        intro="Tell us about your church, and we will email you."
      />
      <Card>
        <SectionTitle title="The church" />
        {field("name", "Church name", { maxLength: 120, placeholder: "Grace Chapel" })}
        <TextField
          label="Church address on Emmaus"
          hint={hint}
          input={{
            value: address,
            onChangeText: (text) => setOwnAddress(text.toLowerCase()),
            maxLength: 40,
            autoCapitalize: "none",
            autoCorrect: false,
          }}
        />
        {field("denomination", "Denomination or network (optional)", {
          maxLength: 80,
          placeholder: "Anglican, Baptist, independent…",
        })}
        {field(
          "about",
          "About the church (optional)",
          { multiline: true, maxLength: 2000 },
          "A few words your members will see on the church's home page.",
        )}
      </Card>
      <Card>
        <SectionTitle title="Where it meets" />
        {field("street", "Street address (optional)", { maxLength: 240 })}
        {field("city", "Town or city", { maxLength: 120 })}
        {field("country", "Country code (optional)", {
          maxLength: 2,
          placeholder: "NG",
          autoCapitalize: "characters",
        })}
      </Card>
      <Card>
        <SectionTitle title="How people reach it" />
        {field("phone", "Phone (optional)", { maxLength: 40, keyboardType: "phone-pad" })}
        {field("contactEmail", "Church email (optional)", {
          maxLength: 254,
          keyboardType: "email-address",
          autoCapitalize: "none",
          autoCorrect: false,
          placeholder: "office@yourchurch.org",
        })}
        {field("website", "Church website (optional)", {
          maxLength: 480,
          keyboardType: "url",
          autoCapitalize: "none",
          autoCorrect: false,
          placeholder: "https://",
        })}
      </Card>
      <Card>
        <SectionTitle title="About you" />
        {field("role", "Your role at the church", {
          maxLength: 80,
          placeholder: "Senior pastor",
        })}
        {field(
          "note",
          "Anything Emmaus should know? (optional)",
          { multiline: true, maxLength: 1000 },
          "Only Emmaus staff see this, while they review the church.",
        )}
        <Message text={problem ?? (register.isError ? errorMessage(register.error) : undefined)} />
        <Button
          label="Send application"
          disabled={!ready}
          busy={register.isPending}
          onPress={submit}
        />
        <Body muted>
          Emmaus checks each church before it opens. You will be its owner. Every church starts on
          the free plan.
        </Body>
      </Card>
    </Screen>
  );
}
