"use client";

import type {
  AttendanceReport,
  PeopleAttendanceReport,
  PersonAttendanceHistory,
  SessionAttendanceDetail,
  Campus,
  CampusInput,
  Group,
  GroupInput,
  GroupMember,
} from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useChurch } from "@/features/church/church-context";
import { api, del, post } from "@/lib/api-client";

export const structureKeys = {
  campuses: (slug: string) => ["campuses", slug] as const,
  groups: (slug: string) => ["groups", slug] as const,
  groupMembers: (slug: string, id: string) => ["groups", slug, id, "members"] as const,
  attendance: (slug: string, sessionId: string) => ["attendance", slug, sessionId] as const,
  report: (slug: string, since: string, until: string) =>
    ["attendance-report", slug, since, until] as const,
  people: (slug: string, since: string, until: string) =>
    ["attendance-people", slug, since, until] as const,
  person: (slug: string, id: string, since: string, until: string) =>
    ["attendance-person", slug, id, since, until] as const,
};

function useInvalidate() {
  const queryClient = useQueryClient();
  return (key: readonly unknown[]) => queryClient.invalidateQueries({ queryKey: key });
}

export function useCampuses() {
  const church = useChurch();
  return useQuery({
    queryKey: structureKeys.campuses(church.slug),
    queryFn: () => api<Campus[]>(church.api("/campuses")),
  });
}

export function useCreateCampus() {
  const church = useChurch();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: CampusInput) => post<Campus>(church.api("/campuses"), input),
    onSuccess: () => invalidate(structureKeys.campuses(church.slug)),
  });
}

export function useDeleteCampus() {
  const church = useChurch();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => del(church.api(`/campuses/${id}`)),
    onSuccess: () => {
      invalidate(structureKeys.campuses(church.slug));
      invalidate(structureKeys.groups(church.slug));
    },
  });
}

export function useGroups() {
  const church = useChurch();
  return useQuery({
    queryKey: structureKeys.groups(church.slug),
    queryFn: () => api<Group[]>(church.api("/groups")),
  });
}

export function useCreateGroup() {
  const church = useChurch();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: GroupInput) => post<Group>(church.api("/groups"), input),
    onSuccess: () => invalidate(structureKeys.groups(church.slug)),
  });
}

export function useDeleteGroup() {
  const church = useChurch();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => del(church.api(`/groups/${id}`)),
    onSuccess: () => invalidate(structureKeys.groups(church.slug)),
  });
}

export function useGroupMembers(groupId: string) {
  const church = useChurch();
  return useQuery({
    queryKey: structureKeys.groupMembers(church.slug, groupId),
    queryFn: () => api<GroupMember[]>(church.api(`/groups/${groupId}/members`)),
  });
}

/** Add (true) or remove (false) one person from a group. */
export function useGroupMembership(groupId: string) {
  const church = useChurch();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ profileId, add }: { profileId: string; add: boolean }) =>
      add
        ? post<void>(church.api(`/groups/${groupId}/members`), { profileId })
        : del(church.api(`/groups/${groupId}/members/${profileId}`)),
    onSuccess: () => {
      invalidate(structureKeys.groupMembers(church.slug, groupId));
      invalidate(structureKeys.groups(church.slug));
    },
  });
}

export function useAttendance(sessionId: string) {
  const church = useChurch();
  return useQuery({
    queryKey: structureKeys.attendance(church.slug, sessionId),
    queryFn: () => api<SessionAttendanceDetail>(church.api(`/sessions/${sessionId}/attendance`)),
    // While a session runs, who is in the room changes; keep it fresh.
    refetchInterval: 30_000,
  });
}

/** Leaders: mark someone present by hand (true) or take the record away (false). */
export function useMarkAttendance(sessionId: string) {
  const church = useChurch();
  const invalidate = useInvalidate();
  const path = church.api(`/sessions/${sessionId}/attendance`);
  return useMutation({
    mutationFn: ({ profileId, present }: { profileId: string; present: boolean }) =>
      present ? post<void>(path, { profileId }) : del(`${path}/${profileId}`),
    onSuccess: () => invalidate(structureKeys.attendance(church.slug, sessionId)),
  });
}

export function useAttendanceReport(since: string, until: string) {
  const church = useChurch();
  const query = new URLSearchParams({ since, until }).toString();
  return useQuery({
    queryKey: structureKeys.report(church.slug, since, until),
    queryFn: () => api<AttendanceReport>(church.api(`/reports/attendance?${query}`)),
  });
}

/** Pastors: every member's attendance over the period, and every guest who came. */
export function usePeopleAttendance(since: string, until: string) {
  const church = useChurch();
  const query = new URLSearchParams({ since, until }).toString();
  return useQuery({
    queryKey: structureKeys.people(church.slug, since, until),
    queryFn: () => api<PeopleAttendanceReport>(church.api(`/reports/attendance/people?${query}`)),
  });
}

/** Pastors: one member's sessions over the period, and whether they came. */
export function usePersonAttendance(profileId: string | null, since: string, until: string) {
  const church = useChurch();
  const query = new URLSearchParams({ since, until }).toString();
  return useQuery({
    queryKey: structureKeys.person(church.slug, profileId ?? "", since, until),
    queryFn: () =>
      api<PersonAttendanceHistory>(church.api(`/reports/attendance/people/${profileId}?${query}`)),
    enabled: Boolean(profileId),
  });
}
