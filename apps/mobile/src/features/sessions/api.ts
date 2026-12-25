import {
  MEMBER_ENTRY,
  type CreateReminderInput,
  type MemberEntry,
  type MicPolicy,
  type RegistrationStatus,
  type Reminder,
  type Session,
  type SessionKind,
} from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { churchApi } from "@/features/church/api";
import { api } from "@/lib/api-client";
import { env } from "@/lib/env";

/** How often an open schedule looks again, so a session that goes live shows as Live
 * without pulling to refresh. Same as the website. */
const LIVE_CHECK_MS = 30_000;

/** A church's upcoming and live sessions, soonest first (GET /orgs/{slug}/sessions). */
export function useSessions(slug: string) {
  return useQuery({
    queryKey: ["sessions", slug],
    queryFn: () => api<Session[]>(churchApi(slug, "/sessions")),
    refetchInterval: LIVE_CHECK_MS,
  });
}

/** One session (GET /orgs/{slug}/sessions/{id}). */
export function useSession(slug: string, id: string) {
  return useQuery({
    queryKey: ["sessions", slug, id],
    queryFn: () => api<Session>(churchApi(slug, `/sessions/${encodeURIComponent(id)}`)),
    retry: false,
    refetchInterval: (query) =>
      query.state.data?.status === "scheduled" || query.state.data?.status === "live"
        ? LIVE_CHECK_MS
        : false,
  });
}

const registrationKey = (slug: string, id: string) => ["registration", slug, id] as const;

/** Places taken and whether you have one. */
export function useRegistration(slug: string, id: string) {
  return useQuery({
    queryKey: registrationKey(slug, id),
    queryFn: () =>
      api<RegistrationStatus>(churchApi(slug, `/sessions/${encodeURIComponent(id)}/registration`)),
  });
}

/** Say you are coming (true) or take it back (false). */
export function useSetRegistration(slug: string, id: string) {
  const queryClient = useQueryClient();
  const path = churchApi(slug, `/sessions/${encodeURIComponent(id)}/registration`);
  return useMutation({
    mutationFn: (coming: boolean) =>
      api<RegistrationStatus>(path, { method: coming ? "PUT" : "DELETE" }),
    onSuccess: (status) => queryClient.setQueryData(registrationKey(slug, id), status),
  });
}

const remindersKey = (slug: string) => ["reminders", slug] as const;

/** Your own email reminders in this church that have not been sent yet. */
export function useMyReminders(slug: string) {
  return useQuery({
    queryKey: remindersKey(slug),
    queryFn: () => api<Reminder[]>(churchApi(slug, "/reminders")),
  });
}

/** Get an email before a session starts. */
export function useCreateReminder(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateReminderInput) =>
      api<Reminder>(churchApi(slug, "/reminders"), {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: remindersKey(slug) }),
  });
}

export function useDeleteReminder(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api<void>(churchApi(slug, `/reminders/${encodeURIComponent(id)}`), { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: remindersKey(slug) }),
  });
}

/** "Who can come straight in?", as choices for a list. */
export const MEMBER_ENTRY_OPTIONS = (Object.keys(MEMBER_ENTRY) as MemberEntry[]).map((value) => ({
  value,
  label: MEMBER_ENTRY[value].label,
}));

/** How each kind of session is named on screen. Same words as the website. */
export const KIND_LABELS: Record<SessionKind, string> = {
  study: "Video study",
  voice: "Voice room",
  livestream: "Livestream",
};

/** The microphone settings in plain words. Same words as the website. */
export const MIC_LABELS: Record<MicPolicy, { label: string; help: string }> = {
  open: {
    label: "Everyone can talk",
    help: "Everyone joins muted and can turn on their own microphone.",
  },
  muted_on_join: {
    label: "Join muted, can unmute",
    help: "People join muted and can unmute themselves when they want to speak.",
  },
  hosts_only: {
    label: "Only hosts can talk",
    help:
      "People join muted and stay muted until a host lets them speak. Leaders, pastors and " +
      "admins can always talk.",
  },
};

/** "Sun 4 Jan, 18:30" in the phone's own language and time zone. */
export function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** "Today, 18:30" and "Tomorrow, 18:30", or the date when it is further away. */
export function formatSoon(iso: string): string {
  const day = new Date();
  for (const name of ["Today", "Tomorrow"]) {
    if (new Date(iso).toDateString() === day.toDateString()) return `${name}, ${formatTime(iso)}`;
    day.setDate(day.getDate() + 1);
  }
  return formatWhen(iso);
}

/** What is still to come: live now first, then the soonest. */
export function upcomingOf(sessions: Session[] = []): Session[] {
  return [
    ...sessions.filter((s) => s.status === "live"),
    ...sessions.filter((s) => s.status === "scheduled"),
  ];
}

/** "18:30" in the phone's own language and time zone. */
export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

/** Members can enter a room from 15 minutes before it starts. The server has the final say. */
const OPENS_EARLY_MS = 15 * 60_000;
export const canJoinNow = (session: Session) =>
  session.status === "live" || new Date(session.startsAt).getTime() - Date.now() <= OPENS_EARLY_MS;

/** Sessions without an end time go in calendars as one hour long. */
const DEFAULT_LENGTH_MS = 60 * 60_000;

/** 20261222T180000Z, the form Google Calendar accepts. */
const stamp = (date: Date) =>
  date
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");

/** Opens a ready-filled event in Google Calendar; nothing is saved until the person saves. */
export function googleCalendarLink(slug: string, church: string | undefined, s: Session): string {
  const start = new Date(s.startsAt);
  const end = s.endsAt ? new Date(s.endsAt) : new Date(start.getTime() + DEFAULT_LENGTH_MS);
  const url = `${env.webUrl}/c/${encodeURIComponent(slug)}/sessions/${encodeURIComponent(s.id)}`;
  const about = [s.passage, s.description].filter(Boolean).join("\n");
  const query = [
    ["action", "TEMPLATE"],
    ["text", church ? `${s.title} · ${church}` : s.title],
    ["dates", `${stamp(start)}/${stamp(end)}`],
    ["details", `${about}\n\nJoin: ${url}`.trim()],
  ].map(([key, value]) => `${key}=${encodeURIComponent(value!)}`);
  return `https://calendar.google.com/calendar/render?${query.join("&")}`;
}
