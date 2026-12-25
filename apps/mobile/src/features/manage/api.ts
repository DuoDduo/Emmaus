import type {
  AnnouncementResult,
  AttendanceReport,
  AuditEntry,
  Campus,
  CampusInput,
  CreateAnnouncementInput,
  CreateInvitationInput,
  CreateSessionInput,
  Group,
  GroupInput,
  GroupMember,
  Invitation,
  InvitationCreated,
  Member,
  MessageSettings,
  Onboarding,
  Organization,
  OrgRole,
  PeopleAttendanceReport,
  PersonAttendanceHistory,
  Registrant,
  Session,
  SessionAttendanceDetail,
  SessionShareLink,
  UpdateOrganizationInput,
  UpdateSessionInput,
} from "@emmaus/shared";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { File } from "expo-file-system";
import { churchApi, meKey } from "@/features/church/api";
import { useChurchSlug } from "@/features/church/church-slug";
import { api, send } from "@/lib/api-client";

/**
 * What leaders and admins can do in a church. The same API calls as the website's admin
 * (apps/web/src/features/{members,invitations,sessions,structure,church,notifications}).
 * The server checks the person's role on every one of them.
 */

/** Reads one list or record of this church. */
function useRead<T>(
  key: readonly string[],
  path: string,
  options: { enabled?: boolean; refetchInterval?: number } = {},
) {
  const slug = useChurchSlug();
  return useQuery({
    queryKey: [key[0], slug, ...key.slice(1)],
    queryFn: () => api<T>(churchApi(slug, path)),
    ...options,
  });
}

/** Changes something in this church, then reloads the lists named in `refresh`. */
function useChange<Input, Result = void>(
  run: (path: (rest: string) => string, input: Input) => Promise<Result>,
  refresh: string[],
) {
  const slug = useChurchSlug();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input) => run((rest) => churchApi(slug, rest), input),
    onSuccess: () => {
      for (const name of refresh) void queryClient.invalidateQueries({ queryKey: [name, slug] });
      // The setup checklist is worked out from all of this.
      void queryClient.invalidateQueries({ queryKey: ["onboarding", slug] });
    },
  });
}

const id = encodeURIComponent;

// The church

export const useOnboarding = (enabled: boolean) =>
  useRead<Onboarding>(["onboarding"], "/onboarding", { enabled });

export function useUpdateChurch() {
  const queryClient = useQueryClient();
  const change = useChange<UpdateOrganizationInput, Organization>(
    (path, input) => send("PATCH", path(""), input),
    ["church"],
  );
  return {
    ...change,
    /** The church's name and logo also show in the list of churches. */
    save: (input: UpdateOrganizationInput) =>
      change.mutate(input, {
        onSuccess: () => void queryClient.invalidateQueries({ queryKey: meKey }),
      }),
  };
}

/** The church's logo: a small PNG on this phone, or null for none. */
export function useChurchLogo() {
  const queryClient = useQueryClient();
  const change = useChange<string | null, Organization>(
    async (path, uri) =>
      uri
        ? api<Organization>(path("/logo"), {
            method: "PUT",
            headers: { "Content-Type": "image/png" },
            body: await new File(uri).bytes(),
          })
        : api<Organization>(path("/logo"), { method: "DELETE" }),
    ["church"],
  );
  return {
    ...change,
    /** The logo also shows in the list of churches. */
    save: (uri: string | null) =>
      change.mutate(uri, {
        onSuccess: () => void queryClient.invalidateQueries({ queryKey: meKey }),
      }),
  };
}

const AUDIT_PAGE = 50;

/** Who did what, newest first, a page at a time; `action` filters by text. */
export function useAuditLog(action: string) {
  const slug = useChurchSlug();
  return useInfiniteQuery({
    queryKey: ["audit", slug, action],
    initialPageParam: "",
    queryFn: ({ pageParam }) => {
      const query = [`limit=${AUDIT_PAGE}`];
      if (pageParam) query.push(`before=${encodeURIComponent(pageParam)}`);
      if (action) query.push(`action=${encodeURIComponent(action)}`);
      return api<AuditEntry[]>(churchApi(slug, `/audit?${query.join("&")}`));
    },
    getNextPageParam: (last: AuditEntry[]) =>
      last.length < AUDIT_PAGE ? undefined : last[last.length - 1]?.createdAt,
  });
}

// People

/** Leaders and above only; the server refuses anyone else. */
export const useJoinRequests = (enabled = true) =>
  useRead<Member[]>(["members", "pending"], "/members?status=pending", { enabled });

export const useSetRole = () =>
  useChange<{ memberId: string; role: OrgRole }, Member>(
    (path, { memberId, role }) => send("PATCH", path(`/members/${id(memberId)}`), { role }),
    ["members"],
  );

export const useRemoveMember = () =>
  useChange<string>(
    (path, memberId) => send("DELETE", path(`/members/${id(memberId)}`)),
    ["members"],
  );

export const useDecideRequest = () =>
  useChange<{ memberId: string; approve: boolean }>(
    (path, { memberId, approve }) =>
      send("POST", path(`/members/${id(memberId)}/${approve ? "approve" : "decline"}`)),
    ["members"],
  );

export const useInvitations = () => useRead<Invitation[]>(["invitations"], "/invitations");

export const useCreateInvitation = () =>
  useChange<CreateInvitationInput, InvitationCreated>(
    (path, input) => send("POST", path("/invitations"), input),
    ["invitations"],
  );

export const useRevokeInvitation = () =>
  useChange<string>(
    (path, invitation) => send("DELETE", path(`/invitations/${id(invitation)}`)),
    ["invitations"],
  );

// Messages

export const useAnnounce = () =>
  useChange<CreateAnnouncementInput, AnnouncementResult>(
    (path, input) => send("POST", path("/announcements"), input),
    ["notifications"],
  );

export const useMessageSettings = () =>
  useRead<MessageSettings>(["message-settings"], "/message-settings");

export const useSaveMessageSettings = () =>
  useChange<MessageSettings, MessageSettings>(
    (path, input) => send("PUT", path("/message-settings"), input),
    ["message-settings"],
  );

// Sessions

export const useCreateSession = () =>
  useChange<CreateSessionInput, Session>(
    (path, input) => send("POST", path("/sessions"), input),
    ["sessions"],
  );

export const useUpdateSession = (session: string) =>
  useChange<UpdateSessionInput, Session>(
    (path, input) => send("PATCH", path(`/sessions/${id(session)}`), input),
    ["sessions"],
  );

export type SessionAction = "end" | "complete" | "cancel" | "cancel-series" | "delete";

/** End, mark complete, cancel (one, or it and every later week) or delete a session. */
export const useSessionAction = (session: string) =>
  useChange<SessionAction>(
    (path, action) => {
      const base = path(`/sessions/${id(session)}`);
      if (action === "delete") return send("DELETE", base);
      if (action === "cancel-series") return send("POST", `${base}/cancel?following=true`);
      return send("POST", `${base}/${action}`);
    },
    ["sessions"],
  );

/** The link that brings people to a session. Asked for when a leader shares it. */
export const useShareLink = (session: string) =>
  useChange<void, SessionShareLink>(
    (path) => api(path(`/sessions/${id(session)}/share-link`)),
    [],
  );

export const useRegistrants = (session: string) =>
  useRead<Registrant[]>(["registrants", session], `/sessions/${id(session)}/registrations`);

/** Who is in the room changes while a session runs, so this looks again on its own. */
export const useAttendance = (session: string) =>
  useRead<SessionAttendanceDetail>(
    ["attendance", session],
    `/sessions/${id(session)}/attendance`,
    {
      refetchInterval: 30_000,
    },
  );

export const useMarkAttendance = (session: string) =>
  useChange<{ profileId: string; present: boolean }>(
    (path, { profileId, present }) => {
      const base = path(`/sessions/${id(session)}/attendance`);
      return present
        ? send("POST", base, { profileId })
        : send("DELETE", `${base}/${id(profileId)}`);
    },
    ["attendance"],
  );

// Groups and campuses

export const useGroups = () => useRead<Group[]>(["groups"], "/groups");
export const useCampuses = () => useRead<Campus[]>(["campuses"], "/campuses");
export const useGroupMembers = (group: string) =>
  useRead<GroupMember[]>(["groups", group, "members"], `/groups/${id(group)}/members`);

export const useCreateGroup = () =>
  useChange<GroupInput, Group>((path, input) => send("POST", path("/groups"), input), ["groups"]);

export const useDeleteGroup = () =>
  useChange<string>((path, group) => send("DELETE", path(`/groups/${id(group)}`)), ["groups"]);

export const useGroupMembership = (group: string) =>
  useChange<{ profileId: string; add: boolean }>(
    (path, { profileId, add }) => {
      const base = path(`/groups/${id(group)}/members`);
      return add ? send("POST", base, { profileId }) : send("DELETE", `${base}/${id(profileId)}`);
    },
    ["groups"],
  );

export const useCreateCampus = () =>
  useChange<CampusInput, Campus>(
    (path, input) => send("POST", path("/campuses"), input),
    ["campuses"],
  );

export const useDeleteCampus = () =>
  useChange<string>(
    (path, campus) => send("DELETE", path(`/campuses/${id(campus)}`)),
    ["campuses", "groups"],
  );

// Attendance reports

export interface Period {
  since: string;
  until: string;
}

const query = ({ since, until }: Period) => `since=${id(since)}&until=${id(until)}`;

export const useAttendanceReport = (period: Period) =>
  useRead<AttendanceReport>(
    ["attendance-report", period.since, period.until],
    `/reports/attendance?${query(period)}`,
  );

export const usePeopleAttendance = (period: Period) =>
  useRead<PeopleAttendanceReport>(
    ["attendance-people", period.since, period.until],
    `/reports/attendance/people?${query(period)}`,
  );

export const usePersonAttendance = (profileId: string, period: Period) =>
  useRead<PersonAttendanceHistory>(
    ["attendance-person", profileId, period.since, period.until],
    `/reports/attendance/people/${id(profileId)}?${query(period)}`,
  );
