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

/** One person at one session. Guests have "guest_<id>" as their id, and an email. */
export interface AttendanceRecord {
  profileId: string;
  displayName: string;
  isGuest: boolean;
  email: string | null;
  source: "live" | "manual";
  joinedAt: string;
  leftAt: string | null;
  /** Time in the room, counted up to now for someone still there. */
  durationSeconds: number;
  visits: number;
  hereNow: boolean;
  note: string | null;
}

export interface AbsentMember {
  profileId: string;
  displayName: string;
}

/** Who came, and which expected members did not (everyone, or the group's members). */
export interface SessionAttendanceDetail {
  present: AttendanceRecord[];
  absent: AbsentMember[];
  expected: number;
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
  guestVisits: number;
}

/** One member over a period. */
export interface PersonAttendance {
  profileId: string;
  displayName: string;
  role: string;
  attended: number;
  expected: number;
  /** Percent; 0 when nothing was expected. */
  rate: number;
  /** Expected sessions missed since they last came. */
  missedInARow: number;
  lastAttendedAt: string | null;
  minutes: number;
}

export interface GuestAttendance {
  displayName: string;
  email: string;
  visits: number;
  lastVisitAt: string;
  sessions: string[];
}

export interface PeopleAttendanceReport {
  heldSessions: number;
  members: PersonAttendance[];
  guests: GuestAttendance[];
}

export interface PersonSessionAttendance {
  sessionId: string;
  title: string;
  startsAt: string;
  expected: boolean;
  attended: boolean;
  source: "live" | "manual" | null;
  joinedAt: string | null;
  leftAt: string | null;
  durationSeconds: number;
}

export interface PersonAttendanceHistory {
  profileId: string;
  displayName: string;
  sessions: PersonSessionAttendance[];
}
