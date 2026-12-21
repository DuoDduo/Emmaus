"use client";

import { useState, type FormEvent } from "react";
import { Button, Card, CardEyebrow, Input, Textarea } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { useUpdateChurch } from "../api";
import { useChurch } from "../church-context";
import { ChurchMark } from "./church-mark";

const HEX = /^#[0-9a-f]{6}$/i;

/** Admins: logo, colour, tagline and welcome text, with a live preview. */
export function BrandingForm() {
  const { church, slug } = useChurch();
  const update = useUpdateChurch(slug);
  const [tagline, setTagline] = useState(church.tagline ?? "");
  const [welcome, setWelcome] = useState(church.welcomeMessage ?? "");
  const [logoUrl, setLogoUrl] = useState(church.logoUrl ?? "");
  const [color, setColor] = useState(church.brandColor ?? "#1F4030");

  const logoProblem =
    logoUrl && !logoUrl.startsWith("https://")
      ? "Use a link that starts with https://"
      : undefined;
  const colorProblem = HEX.test(color) ? undefined : "Use a colour like #2B2A5C";

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (logoProblem || colorProblem) return;
    update.mutate({
      tagline: tagline.trim() || null,
      welcomeMessage: welcome.trim() || null,
      logoUrl: logoUrl.trim() || null,
      brandColor: color.toUpperCase(),
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
      <Card>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Input
            label="Tagline"
            maxLength={160}
            placeholder="A family walking the Word together"
            value={tagline}
            onChange={(event) => setTagline(event.target.value)}
          />
          <Textarea
            label="Welcome message"
            hint="Shown at the top of your church's home page."
            maxLength={500}
            value={welcome}
            onChange={(event) => setWelcome(event.target.value)}
          />
          <Input
            label="Logo link"
            type="url"
            placeholder="https://…/logo.png"
            value={logoUrl}
            error={logoProblem}
            onChange={(event) => setLogoUrl(event.target.value)}
          />
          <div className="flex items-end gap-3">
            <input
              type="color"
              aria-label="Pick your church colour"
              value={HEX.test(color) ? color : "#1F4030"}
              onChange={(event) => setColor(event.target.value)}
              className="h-12 w-14 cursor-pointer rounded-input border border-line bg-surface"
            />
            <div className="flex-1">
              <Input
                label="Church colour"
                value={color}
                maxLength={7}
                error={colorProblem}
                onChange={(event) => setColor(event.target.value)}
              />
            </div>
          </div>
          <p className="text-small text-text-2">
            Your colour marks your church across Emmaus. Buttons keep Emmaus colours so they always
            stay readable.
          </p>
          {update.isError && <ErrorText>{update.error.message}</ErrorText>}
          {update.isSuccess && (
            <p role="status" className="text-small text-success">
              Saved.
            </p>
          )}
          <Button type="submit" className="self-start" disabled={update.isPending}>
            {update.isPending ? "Saving…" : "Save branding"}
          </Button>
        </form>
      </Card>

      <Card className="flex flex-col gap-3 self-start">
        <CardEyebrow>Preview</CardEyebrow>
        <div
          className="h-1 rounded-pill"
          style={{ background: HEX.test(color) ? color : undefined }}
        />
        <div className="flex items-center gap-3">
          <ChurchMark
            name={church.name}
            logoUrl={logoProblem ? null : logoUrl || null}
            brandColor={HEX.test(color) ? color : null}
            size={48}
          />
          <span className="font-display text-title">{church.name}</span>
        </div>
        <p className="text-small text-text-2">{tagline || "Your tagline appears here."}</p>
      </Card>
    </div>
  );
}
