"use client";

import type { AttendanceRecord } from "@emmaus/shared";
import { useState } from "react";
import { Badge, Button, Card, CardEyebrow, Select } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { downloadCsv, fileDate } from "@/lib/csv";
import { formatClockTime, formatDuration } from "@/lib/format";
import { useAttendance, useMarkAttendance } from "../api";

function detail(record: AttendanceRecord): string {
  if (record.source === "manual") return "Marked present by a leader";
  const parts = [`Joined ${formatClockTime(record.joinedAt)}`];
  if (record.durationSeconds > 0) parts.push(formatDuration(record.durationSeconds));
  if (record.visits > 1) parts.push(`came in ${record.visits} times`);
  if (!record.hereNow && record.leftAt) parts.push(`left ${formatClockTime(record.leftAt)}`);
  return parts.join(" · ");
}

/**
 * Who came to one session: members and guests, when they joined, how long they were in
 * the room, and which expected members did not come. Online attendance is recorded
 * automatically; leaders add people who were there in person. Every manual change is in
 * the audit log.
 */
export function AttendancePanel({ sessionId, title }: { sessionId: string; title?: string }) {
  const attendance = useAttendance(sessionId);
  const mark = useMarkAttendance(sessionId);
  const [choice, setChoice] = useState("");
  const [showAbsent, setShowAbsent] = useState(false);
  const data = attendance.data;
  const members = data?.present.filter((record) => !record.isGuest) ?? [];
  const guests = data?.present.filter((record) => record.isGuest) ?? [];
  const absent = data?.absent ?? [];
  const error = attendance.error ?? mark.error;

  function download() {
    if (!data) return;
    const name = (title ?? "session").replace(/[^\w-]+/g, "-").toLowerCase();
    downloadCsv(
      `attendance-${name}-${fileDate()}.csv`,
      ["Name", "Type", "Email", "Status", "Joined", "Left", "Minutes in the room", "Visits"],
      [
        ...data.present.map((record) => [
          record.displayName,
          record.isGuest ? "Guest" : "Member",
          record.email ?? "",
          record.source === "manual" ? "Marked present" : "Came",
          record.source === "manual" ? "" : new Date(record.joinedAt).toLocaleString(),
          record.leftAt ? new Date(record.leftAt).toLocaleString() : "",
          Math.round(record.durationSeconds / 60),
          record.visits,
        ]),
        ...absent.map((person) => [
          person.displayName,
          "Member",
          "",
          "Did not come",
          "",
          "",
          0,
          0,
        ]),
      ],
    );
  }

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardEyebrow>
          Attendance
          {data &&
            ` · ${members.length} of ${data.expected} members` +
              (guests.length ? ` · ${guests.length} guest${guests.length === 1 ? "" : "s"}` : "")}
        </CardEyebrow>
        <Button size="sm" variant="secondary" onClick={download} disabled={!data}>
          Download CSV
        </Button>
      </div>

      {data && data.present.length === 0 && (
        <p className="text-small text-text-2">Nobody has been recorded yet.</p>
      )}

      {members.length > 0 && (
        <ul className="flex flex-col gap-2">
          {members.map((record) => (
            <li key={record.profileId} className="flex items-start justify-between gap-2">
              <span className="flex flex-col text-small">
                <span className="flex items-center gap-2 font-semibold">
                  {record.displayName}
                  {record.hereNow && <Badge tone="success">In the room</Badge>}
                </span>
                <span className="text-text-2">{detail(record)}</span>
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => mark.mutate({ profileId: record.profileId, present: false })}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}

      {guests.length > 0 && (
        <section className="flex flex-col gap-2">
          <CardEyebrow>Guests</CardEyebrow>
          <ul className="flex flex-col gap-2">
            {guests.map((record) => (
              <li key={record.profileId} className="flex flex-col text-small">
                <span className="flex items-center gap-2 font-semibold">
                  {record.displayName}
                  {record.hereNow && <Badge tone="success">In the room</Badge>}
                </span>
                <span className="text-text-2">
                  {record.email} · {detail(record)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {absent.length > 0 && (
        <section className="flex flex-col gap-2">
          <button
            type="button"
            className="w-fit text-small font-semibold text-text-2 underline-offset-2 hover:underline"
            aria-expanded={showAbsent}
            onClick={() => setShowAbsent((open) => !open)}
          >
            {showAbsent ? "Hide" : "Show"} who did not come ({absent.length})
          </button>
          {showAbsent && (
            <ul className="flex flex-col gap-1 text-small text-text-2">
              {absent.map((person) => (
                <li key={person.profileId}>{person.displayName}</li>
              ))}
            </ul>
          )}
        </section>
      )}

      <div className="flex flex-wrap items-end gap-2">
        <Select label="Mark present" value={choice} onChange={(e) => setChoice(e.target.value)}>
          <option value="">Choose a member…</option>
          {absent.map((member) => (
            <option key={member.profileId} value={member.profileId}>
              {member.displayName}
            </option>
          ))}
        </Select>
        <Button
          size="sm"
          disabled={!choice || mark.isPending}
          onClick={() =>
            mark.mutate({ profileId: choice, present: true }, { onSuccess: () => setChoice("") })
          }
        >
          Mark present
        </Button>
      </div>
      {error && <ErrorText>{error.message}</ErrorText>}
    </Card>
  );
}
