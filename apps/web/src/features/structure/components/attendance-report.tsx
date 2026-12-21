"use client";

import { useMemo, useState } from "react";
import { Card, CardEyebrow, Select } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { useAttendanceReport } from "../api";

const RANGES = [
  { days: 7, label: "Last 7 days" },
  { days: 30, label: "Last 30 days" },
  { days: 90, label: "Last 90 days" },
];

/** Attendance over a period: real counts from attendance records, nothing estimated. */
export function AttendanceReportView() {
  const [days, setDays] = useState(30);
  // Rounded to the hour so the query key stays stable between renders.
  const { since, until } = useMemo(() => {
    const end = new Date();
    end.setMinutes(0, 0, 0);
    end.setHours(end.getHours() + 1);
    const start = new Date(end.getTime() - days * 24 * 60 * 60 * 1000);
    return { since: start.toISOString(), until: end.toISOString() };
  }, [days]);
  const report = useAttendanceReport(since, until);
  const data = report.data;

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
      {report.isError && <ErrorText>{report.error.message}</ErrorText>}
      {report.isLoading && <p className="text-small text-text-2">Loading…</p>}
      {data && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="Sessions" value={data.sessions.length} />
            <Stat label="Attendances" value={data.totalAttendances} />
            <Stat
              label="Different people"
              value={data.uniqueAttendees}
              hint={`of ${data.activeMembers} active members`}
            />
          </div>
          <Card>
            <CardEyebrow>By session</CardEyebrow>
            {data.sessions.length === 0 ? (
              <p className="text-small text-text-2">No sessions in this period.</p>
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
                  {data.sessions.map((session) => (
                    <tr key={session.sessionId} className="border-t border-line">
                      <td className="py-2">{session.title}</td>
                      <td className="py-2">{new Date(session.startsAt).toLocaleDateString()}</td>
                      <td className="py-2 text-right tabular-nums">{session.attendees}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </>
      )}
    </div>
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
