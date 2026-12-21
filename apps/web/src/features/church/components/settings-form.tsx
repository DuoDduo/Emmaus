"use client";

import { useState, type FormEvent } from "react";
import { Button, Card, Checkbox, Input, Select, Textarea } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { useUpdateChurch } from "../api";
import { useChurch } from "../church-context";

function timezones(current: string): string[] {
  try {
    const all = Intl.supportedValuesOf("timeZone");
    return all.includes(current) ? all : [current, ...all];
  } catch {
    return [current];
  }
}

/**
 * Admins: the church's profile (name, denomination, about, address, phone, email,
 * website), its time zone and who can find it. Members see the profile on the home page.
 */
const JOIN_HELP =
  "Signed-in people can request to join; an admin approves them. Invitations work either way.";

export function SettingsForm() {
  const { church, slug } = useChurch();
  const update = useUpdateChurch(slug);
  const [name, setName] = useState(church.name);
  const [description, setDescription] = useState(church.description ?? "");
  const [website, setWebsite] = useState(church.websiteUrl ?? "");
  const [contact, setContact] = useState(church.contactEmail ?? "");
  const [timezone, setTimezone] = useState(church.timezone);
  const [country, setCountry] = useState(church.country ?? "");
  const [city, setCity] = useState(church.city ?? "");
  const [address, setAddress] = useState(church.address ?? "");
  const [phone, setPhone] = useState(church.phone ?? "");
  const [denomination, setDenomination] = useState(church.denomination ?? "");
  const [isPublic, setIsPublic] = useState(church.isPublic);
  const [allowJoin, setAllowJoin] = useState(church.allowJoinRequests);

  const websiteProblem =
    website && !website.startsWith("https://")
      ? "Use a link that starts with https://"
      : undefined;
  const countryProblem =
    country && !/^[A-Za-z]{2}$/.test(country) ? "Use a two-letter code, e.g. NG or GB" : undefined;

  const phoneProblem =
    phone.trim() && !/^\+?[0-9 ()-]{5,40}$/.test(phone.trim())
      ? "Use digits, spaces and a leading +"
      : undefined;
  const cityProblem =
    city.trim() && city.trim().length < 2 ? "At least 2 letters, or leave it empty" : undefined;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (websiteProblem || countryProblem || phoneProblem || cityProblem) return;
    if (name.trim().length < 2) return;
    update.mutate({
      name: name.trim(),
      description: description.trim() || null,
      websiteUrl: website.trim() || null,
      contactEmail: contact.trim() || null,
      timezone,
      country: country ? country.toUpperCase() : null,
      city: city.trim() || null,
      address: address.trim() || null,
      phone: phone.trim() || null,
      denomination: denomination.trim() || null,
      isPublic,
      allowJoinRequests: allowJoin,
    });
  }

  return (
    <Card className="max-w-2xl">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Input
          label="Church name"
          required
          minLength={2}
          maxLength={120}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <Input
          label="Denomination or network"
          maxLength={80}
          value={denomination}
          onChange={(event) => setDenomination(event.target.value)}
        />
        <Textarea
          label="About the church"
          hint="Shown to visitors on your public page."
          maxLength={2000}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Website"
            type="url"
            placeholder="https://"
            value={website}
            error={websiteProblem}
            onChange={(event) => setWebsite(event.target.value)}
          />
          <Input
            label="Street address"
            autoComplete="street-address"
            maxLength={240}
            value={address}
            onChange={(event) => setAddress(event.target.value)}
          />
          <Input
            label="Town or city"
            maxLength={120}
            value={city}
            error={cityProblem}
            onChange={(event) => setCity(event.target.value)}
          />
          <Input
            label="Phone"
            type="tel"
            maxLength={40}
            value={phone}
            error={phoneProblem}
            onChange={(event) => setPhone(event.target.value)}
          />
          <Input
            label="Contact email"
            type="email"
            value={contact}
            onChange={(event) => setContact(event.target.value)}
          />
          <Select
            label="Time zone"
            value={timezone}
            onChange={(event) => setTimezone(event.target.value)}
          >
            {timezones(church.timezone).map((zone) => (
              <option key={zone} value={zone}>
                {zone}
              </option>
            ))}
          </Select>
          <Input
            label="Country code"
            maxLength={2}
            placeholder="NG"
            value={country}
            error={countryProblem}
            onChange={(event) => setCountry(event.target.value)}
          />
        </div>
        <Checkbox
          label="Public church page"
          description={
            "Visitors can see your name, logo and tagline. " + "Members' details are never public."
          }
          checked={isPublic}
          onChange={(event) => setIsPublic(event.target.checked)}
        />
        <Checkbox
          label="Let people ask to join"
          description={JOIN_HELP}
          checked={allowJoin}
          onChange={(event) => setAllowJoin(event.target.checked)}
        />
        {update.isError && <ErrorText>{update.error.message}</ErrorText>}
        {update.isSuccess && (
          <p role="status" className="text-small text-success">
            Saved.
          </p>
        )}
        <Button type="submit" className="self-start" disabled={update.isPending}>
          {update.isPending ? "Saving…" : "Save settings"}
        </Button>
      </form>
    </Card>
  );
}
