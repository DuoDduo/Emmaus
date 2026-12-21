export type GroupKind = "ministry" | "department" | "small_group";

export interface Campus {
  id: string;
  name: string;
  address: string | null;
  timezone: string | null;
}

export interface CampusInput {
  name: string;
  address?: string;
  timezone?: string;
}

export interface Group {
  id: string;
  name: string;
  description: string | null;
  kind: GroupKind;
  campusId: string | null;
  leaderId: string | null;
  memberCount: number;
}

export interface GroupInput {
  name: string;
  description?: string;
  kind?: GroupKind;
  campusId?: string;
  leaderId?: string;
}

export interface GroupMember {
  profileId: string;
  displayName: string;
  role: "member" | "leader";
}

export interface AttendanceRecord {
  profileId: string;
  displayName: string;
  source: "live" | "manual";
  joinedAt: string;
  leftAt: string | null;
  durationSeconds: number;
  note: string | null;
}

export interface SessionAttendance {
  sessionId: string;
  title: string;
  startsAt: string;
  status: string;
  attendees: number;
}

/** Counts only, computed from attendance rows on the server. */
export interface AttendanceReport {
  sessions: SessionAttendance[];
  totalAttendances: number;
  uniqueAttendees: number;
  activeMembers: number;
}
