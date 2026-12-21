"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Card, CardEyebrow } from "@/components/ui";
import { useChurch } from "../church-context";

/**
 * The church's profile for its members: what it is, where it meets and how to reach it.
 * Filled in when the church registered; admins change it under Manage > Settings.
 */
export function ChurchAbout() {
  const { church, href, can } = useChurch();
  const where = [church.address, church.city, church.country].filter(Boolean).join(", ");
  const rows: { label: string; value: ReactNode }[] = [];
  if (church.denomination) rows.push({ label: "Denomination", value: church.denomination });
  if (where) rows.push({ label: "Where we meet", value: where });
  if (church.phone) {
    rows.push({ label: "Phone", value: <a href={`tel:${church.phone}`}>{church.phone}</a> });
  }
  if (church.contactEmail) {
    rows.push({
      label: "Email",
      value: <a href={`mailto:${church.contactEmail}`}>{church.contactEmail}</a>,
    });
  }
  if (church.websiteUrl) {
    rows.push({
      label: "Website",
      value: (
        <a href={church.websiteUrl} target="_blank" rel="noreferrer noopener">
          {church.websiteUrl.replace(/^https:\/\//, "")}
        </a>
      ),
    });
  }

  const empty = !church.description && rows.length === 0;
  if (empty && !can("pastor")) return null;

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-title">About {church.name}</h2>
        {can("pastor") && (
          <Link href={href("admin/settings")} className="text-small font-semibold">
            Edit details
          </Link>
        )}
      </div>
      <Card className="flex flex-col gap-4">
        {empty ? (
          <p className="text-small text-text-2">
            No details yet. Add your address, phone and a few words about the church so members
            know where to find you.
          </p>
        ) : (
          <>
            {church.description && (
              <p className="whitespace-pre-line text-body">{church.description}</p>
            )}
            {rows.length > 0 && (
              <>
                <CardEyebrow>Contact</CardEyebrow>
                <dl className="grid gap-x-6 gap-y-2 text-small sm:grid-cols-[9rem_1fr]">
                  {rows.map((row) => (
                    <div key={row.label} className="contents">
                      <dt className="text-text-2">{row.label}</dt>
                      <dd className="break-words">{row.value}</dd>
                    </div>
                  ))}
                </dl>
              </>
            )}
          </>
        )}
      </Card>
    </section>
  );
}
