"use client";

import type { Session } from "@emmaus/shared";
import { CalendarPlus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { buttonStyles } from "@/components/ui";
import { useChurch } from "@/features/church/church-context";

/** Sessions without an end time are put in calendars as one hour long. */
const DEFAULT_LENGTH_MS = 60 * 60 * 1000;

/** 20261222T180000Z: the UTC form both .ics files and Google Calendar accept. */
function stamp(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
}

/** Commas, semicolons, backslashes and line breaks are escaped in .ics text. */
function icsText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/([,;])/g, "\\$1")
    .replace(/\r?\n/g, "\\n");
}

interface CalendarEvent {
  uid: string;
  title: string;
  details: string;
  url: string;
  start: Date;
  end: Date;
}

function toIcs(event: CalendarEvent): string {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Emmaus//Sessions//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${event.uid}@emmaus`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(event.start)}`,
    `DTEND:${stamp(event.end)}`,
    `SUMMARY:${icsText(event.title)}`,
    `DESCRIPTION:${icsText(`${event.details}\n\nJoin: ${event.url}`.trim())}`,
    `URL:${event.url}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

function googleLink(event: CalendarEvent): string {
  const query = new URLSearchParams({
    action: "TEMPLATE",
    text: event.title,
    dates: `${stamp(event.start)}/${stamp(event.end)}`,
    details: `${event.details}\n\nJoin: ${event.url}`.trim(),
  });
  return `https://calendar.google.com/calendar/render?${query}`;
}

const MENU =
  "absolute right-0 z-20 mt-1 flex w-56 flex-col rounded-card border border-line " +
  "bg-surface p-1 shadow-[var(--shadow-overlay)]";
const ITEM =
  "flex h-10 items-center rounded-input px-3 text-small font-semibold text-text " +
  "no-underline hover:bg-panel";

/** "Add to calendar": Google Calendar, or a file for Apple Calendar and Outlook. */
export function AddToCalendar({ session }: { session: Session }) {
  const { church, href } = useChurch();
  const [origin, setOrigin] = useState("");
  const [fileUrl, setFileUrl] = useState<string>();
  const details = useRef<HTMLDetailsElement>(null);

  useEffect(() => setOrigin(window.location.origin), []);
  // The .ics file is made in the browser when the menu opens, and freed afterwards.
  useEffect(() => () => (fileUrl ? URL.revokeObjectURL(fileUrl) : undefined), [fileUrl]);

  const start = new Date(session.startsAt);
  const end = session.endsAt
    ? new Date(session.endsAt)
    : new Date(start.getTime() + DEFAULT_LENGTH_MS);
  const event: CalendarEvent = {
    uid: session.id,
    title: `${session.title} · ${church.name}`,
    details: [session.passage, session.description].filter(Boolean).join("\n"),
    url: `${origin}${href(`sessions/${session.id}`)}`,
    start,
    end,
  };

  function prepare() {
    if (fileUrl || !origin) return;
    const blob = new Blob([toIcs(event)], { type: "text/calendar;charset=utf-8" });
    setFileUrl(URL.createObjectURL(blob));
  }

  return (
    <details
      ref={details}
      className="relative"
      onToggle={(toggle) => {
        if (toggle.currentTarget.open) prepare();
      }}
    >
      <summary className={`${buttonStyles("secondary", "sm")} cursor-pointer list-none`}>
        <CalendarPlus size={16} aria-hidden /> Add to calendar
      </summary>
      <div className={MENU}>
        <a href={googleLink(event)} target="_blank" rel="noopener noreferrer" className={ITEM}>
          Google Calendar
        </a>
        <a
          href={fileUrl}
          download={`${session.title.replace(/[^\w -]+/g, "").trim() || "session"}.ics`}
          className={ITEM}
          onClick={() => details.current?.removeAttribute("open")}
        >
          Apple Calendar or Outlook
        </a>
      </div>
    </details>
  );
}
