"use client";

import type { PersonAttendance } from "@emmaus/shared";
import { useMemo, useState } from "react";
import { Badge, Button, Card, CardEyebrow, Select, Table, Td, Th } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { cn } from "@/lib/cn";
import { downloadCsv, fileDate } from "@/lib/csv";
import { formatClockTime, formatDate, formatDuration } from "@/lib/format";
import { useAttendanceReport, usePeopleAttendance, usePersonAttendance } from "../api";

const RANGES = [
  { days: 7, label: "Last 7 days" },
  { days: 30, label: "Last 30 days" },
  { days: 90, label: "Last 3 months" },
  { days: 365, label: "Last 12 months" },
];

const TABS = [
  { id: "people", label: "People" },
  { id: "sessions", label: "Sessions" },
  { id: "guests", label: "Guests" },
] as const;
type Tab = (typeof TABS)[number]["id"];

const FILTERS = [
  { id: "all", label: "Everyone" },
  { id: "missing", label: "Missed 3 or more in a row" },
  { id: "never", label: "Did not come at all" },
] as const;
type Filter = (typeof FILTERS)[number]["id"];

/** Someone who has been away for a while: worth a call. */
const AWAY = 3;

function matches(person: PersonAttendance, filter: Filter): boolean {
  if (filter === "missing") return person.missedInARow >= AWAY;
  if (filter === "never") return person.expected > 0 && person.attended === 0;
  return true;
}

/**
 * Church attendance over a period, from real attendance records (nothing estimated):
 * each member's record (came, of how many, missed in a row, last came), each session's
 * count, and the guests who came. Every view downloads as a CSV file.
 */
export function AttendanceReportView() {
  const [days, setDays] = useState(30);
  const [tab, setTab] = useState<Tab>("people");
  // Rounded to the hour so the query key stays stable between renders.
  const { since, until } = useMemo(() => {
    const end = new Date();
    end.setMinutes(0, 0, 0);
    end.setHours(end.getHours() + 1);
    const start = new Date(end.getTime() - days * 24 * 60 * 60 * 1000);
    return { since: start.toISOString(), until: end.toISOString() };
  }, [days]);
  const report = useAttendanceReport(since, until);
  const people = usePeopleAttendance(since, until);
  const data = report.data;
  const error = report.error ?? people.error;

  return (
    <div className="flex flex-col gap-4">
      <div className="max-w-xs">
        <Select label="Period" value={days} onChange={(e) => setDays(Number(e.target.value))}>
          {RANGES.map((range) => (
            <option key={range.days} value={range.days}>
              {range.label}
            </option>
          ))}
        </Select>
      </div>
      {error && <ErrorText>{error.message}</ErrorText>}
      {report.isLoading && <p className="text-small text-text-2">Loading…</p>}
      {data && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Sessions held" value={people.data?.heldSessions ?? data.sessions.length} />
          <Stat label="Attendances" value={data.totalAttendances} />
          <Stat
            label="Different people"
            value={data.uniqueAttendees}
            hint={`of ${data.activeMembers} active members`}
          />
          <Stat label="Guest visits" value={data.guestVisits} />
        </div>
      )}

      <div
        role="tablist"
        aria-label="Attendance views"
        className="flex gap-1 border-b border-line"
      >
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-small font-semibold",
              tab === item.id
                ? "border-action text-text"
                : "border-transparent text-text-2 hover:text-text",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "people" && <PeopleView since={since} until={until} days={days} />}
      {tab === "sessions" && data && <SessionsView report={data} />}
      {tab === "guests" && <GuestsView since={since} until={until} />}
    </div>
  );
}

function PeopleView({ since, until, days }: { since: string; until: string; days: number }) {
  const people = usePeopleAttendance(since, until);
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<string | null>(null);
  const members = (people.data?.members ?? []).filter((person) => matches(person, filter));

  function download() {
    downloadCsv(
      `attendance-people-${days}-days-${fileDate()}.csv`,
      ["Name", "Role", "Came", "Expected", "Rate %", "Missed in a row", "Last came", "Minutes"],
      members.map((person) => [
        person.displayName,
        person.role,
        person.attended,
        person.expected,
        person.rate,
        person.missedInARow,
        person.lastAttendedAt ? formatDate(person.lastAttendedAt) : "",
        person.minutes,
      ]),
    );
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Show">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={filter === item.id}
              onClick={() => setFilter(item.id)}
              className={cn(
                "rounded-pill border px-3 py-1 text-small",
                filter === item.id ? "border-action bg-chip font-semibold" : "border-line",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
        <Button size="sm" variant="secondary" onClick={download} disabled={!people.data}>
          Download CSV
        </Button>
      </div>
      {people.isLoading && <p className="text-small text-text-2">Loading…</p>}
      {people.data && members.length === 0 && (
        <p className="text-small text-text-2">Nobody matches this view.</p>
      )}
      {members.length > 0 && (
        <Table>
          <thead>
            <tr>
              <Th>Name</Th>
              <Th className="text-right">Came</Th>
              <Th className="text-right">Rate</Th>
              <Th>Last came</Th>
            </tr>
          </thead>
          <tbody>
            {members.map((person) => (
              <PersonRow
                key={person.profileId}
                person={person}
                open={open === person.profileId}
                onToggle={() => setOpen(open === person.profileId ? null : person.profileId)}
                since={since}
                until={until}
              />
            ))}
          </tbody>
        </Table>
      )}
      <p className="text-small text-text-2">
        Each person is counted against the sessions held for them: church-wide ones and their
        groups&apos; ones, from the day they joined.
      </p>
    </section>
  );
}

function PersonRow({
  person,
  open,
  onToggle,
  since,
  until,
}: {
  person: PersonAttendance;
  open: boolean;
  onToggle: () => void;
  since: string;
  until: string;
}) {
  return (
    <>
      <tr>
        <Td>
          <button
            type="button"
            aria-expanded={open}
            onClick={onToggle}
            className="flex flex-col text-left"
          >
            <span className="font-semibold underline-offset-2 hover:underline">
              {person.displayName}
            </span>
            {person.missedInARow >= AWAY && (
              <Badge tone="warning" className="mt-1">
                Missed {person.missedInARow} in a row
              </Badge>
            )}
          </button>
        </Td>
        <Td className="whitespace-nowrap text-right tabular-nums">
          {person.attended} of {person.expected}
        </Td>
        <Td className="text-right tabular-nums">{person.expected ? `${person.rate}%` : "–"}</Td>
        <Td className="whitespace-nowrap">
          {person.lastAttendedAt ? formatDate(person.lastAttendedAt) : "Not in this period"}
        </Td>
      </tr>
      {open && (
        <tr>
          <Td colSpan={4} className="bg-panel">
            <PersonHistory profileId={person.profileId} since={since} until={until} />
          </Td>
        </tr>
      )}
    </>
  );
}

function PersonHistory({
  profileId,
  since,
  until,
}: {
  profileId: string;
  since: string;
  until: string;
}) {
  const history = usePersonAttendance(profileId, since, until);
  if (history.isLoading) return <p className="text-small text-text-2">Loading…</p>;
  if (history.error) return <ErrorText>{history.error.message}</ErrorText>;
  const sessions = history.data?.sessions ?? [];
  if (sessions.length === 0) {
    return (
      <p className="text-small text-text-2">No sessions were held for them in this period.</p>
    );
  }
  return (
    <ul className="flex flex-col gap-1 text-small">
      {sessions.map((entry) => (
        <li key={entry.sessionId} className="flex flex-wrap items-center justify-between gap-2">
          <span>
            {entry.title} · {formatDate(entry.startsAt)}
          </span>
          {entry.attended ? (
            <span className="text-success">
              {entry.source === "manual"
                ? "Marked present"
                : `Came at ${formatClockTime(entry.joinedAt ?? entry.startsAt)}` +
                  (entry.durationSeconds ? ` · ${formatDuration(entry.durationSeconds)}` : "")}
            </span>
          ) : (
            <span className="text-text-2">Did not come</span>
          )}
        </li>
      ))}
    </ul>
  );
}

function SessionsView({
  report,
}: {
  report: NonNullable<ReturnType<typeof useAttendanceReport>["data"]>;
}) {
  function download() {
    downloadCsv(
      `attendance-sessions-${fileDate()}.csv`,
      ["Session", "Date", "Status", "People"],
      report.sessions.map((session) => [
        session.title,
        formatDate(session.startsAt),
        session.status,
        session.attendees,
      ]),
    );
  }

  return (
    <Card>
      <div className="flex items-center justify-between gap-2">
        <CardEyebrow>By session</CardEyebrow>
        <Button size="sm" variant="secondary" onClick={download}>
          Download CSV
        </Button>
      </div>
      {report.sessions.length === 0 ? (
        <p className="mt-3 text-small text-text-2">No sessions in this period.</p>
      ) : (
        <table className="mt-3 w-full text-left text-small">
          <thead>
            <tr className="text-text-2">
              <th className="py-1 font-semibold">Session</th>
              <th className="py-1 font-semibold">Date</th>
              <th className="py-1 text-right font-semibold">People</th>
            </tr>
          </thead>
          <tbody>
            {report.sessions.map((session) => (
              <tr key={session.sessionId} className="border-t border-line">
                <td className="py-2">{session.title}</td>
                <td className="py-2">{formatDate(session.startsAt)}</td>
                <td className="py-2 text-right tabular-nums">{session.attendees}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="mt-3 text-small text-text-2">People counts include guests.</p>
    </Card>
  );
}

function GuestsView({ since, until }: { since: string; until: string }) {
  const people = usePeopleAttendance(since, until);
  const guests = people.data?.guests ?? [];

  function download() {
    downloadCsv(
      `attendance-guests-${fileDate()}.csv`,
      ["Name", "Email", "Visits", "Last visit", "Sessions"],
      guests.map((guest) => [
        guest.displayName,
        guest.email,
        guest.visits,
        formatDate(guest.lastVisitAt),
        guest.sessions.join("; "),
      ]),
    );
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-small text-text-2">
          People who joined with a name and email, without an account. They can create an account
          to become members.
        </p>
        <Button size="sm" variant="secondary" onClick={download} disabled={guests.length === 0}>
          Download CSV
        </Button>
      </div>
      {people.data && guests.length === 0 && (
        <p className="text-small text-text-2">No guests came in this period.</p>
      )}
      {guests.length > 0 && (
        <Table>
          <thead>
            <tr>
              <Th>Name</Th>
              <Th>Email</Th>
              <Th className="text-right">Visits</Th>
              <Th>Last visit</Th>
            </tr>
          </thead>
          <tbody>
            {guests.map((guest) => (
              <tr key={guest.email}>
                <Td className="font-semibold">{guest.displayName}</Td>
                <Td>{guest.email}</Td>
                <Td className="text-right tabular-nums">{guest.visits}</Td>
                <Td className="whitespace-nowrap">{formatDate(guest.lastVisitAt)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </section>
  );
}

function Stat({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <Card>
      <CardEyebrow>{label}</CardEyebrow>
      <p className="mt-1 font-display text-title tabular-nums">{value}</p>
      {hint && <p className="text-small text-text-2">{hint}</p>}
    </Card>
  );
}
