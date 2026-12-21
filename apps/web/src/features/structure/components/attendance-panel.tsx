"use client";

import { useState } from "react";
import { Button, Card, CardEyebrow, Select } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { useMembers } from "@/features/members/api";
import { useAttendance, useMarkAttendance } from "../api";

function minutes(seconds: number): string {
  if (!seconds) return "";
  return ` · ${Math.max(1, Math.round(seconds / 60))} min`;
}

/**
 * Who came to one session. Online attendance is recorded automatically; leaders
 * add people who were there in person. Every manual change is in the audit log.
 */
export function AttendancePanel({ sessionId }: { sessionId: string }) {
  const records = useAttendance(sessionId);
  const directory = useMembers("active");
  const mark = useMarkAttendance(sessionId);
  const [choice, setChoice] = useState("");
  const present = new Set(records.data?.map((record) => record.profileId));
  const absent = directory.data?.filter((member) => !present.has(member.id)) ?? [];
  const error = records.error ?? mark.error;

  return (
    <Card className="flex flex-col gap-3">
      <CardEyebrow>Attendance ({records.data?.length ?? 0})</CardEyebrow>
      {records.data?.length === 0 && (
        <p className="text-small text-text-2">Nobody has been recorded yet.</p>
      )}
      <ul className="flex flex-col gap-1">
        {records.data?.map((record) => (
          <li key={record.profileId} className="flex items-center justify-between text-small">
            <span>
              {record.displayName}
              <span className="text-text-2">
                {record.source === "manual" ? " · marked by a leader" : " · joined online"}
                {minutes(record.durationSeconds)}
              </span>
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
      <div className="flex flex-wrap items-end gap-2">
        <Select label="Mark present" value={choice} onChange={(e) => setChoice(e.target.value)}>
          <option value="">Choose a member…</option>
          {absent.map((member) => (
            <option key={member.id} value={member.id}>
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
