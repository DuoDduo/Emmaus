import { hasRole, type OrganizationView, type OrgRole } from "@emmaus/shared";
import { useMemo, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Select } from "@/components/form";
import { Initials } from "@/components/initials";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  Message,
  PageTitle,
  Screen,
  SectionTitle,
} from "@/components/ui";
import { ROLE_LABELS, useChurchView } from "@/features/church/api";
import { useChurchSlug } from "@/features/church/church-slug";
import { errorMessage } from "@/lib/api-client";
import { fonts, useTheme } from "@/lib/theme";

/**
 * One management page. It waits for the church, and says so plainly when the person's role
 * is too low. This is only for show: the server refuses the calls themselves.
 */
export function ManagePage({
  title,
  intro,
  minimum,
  refreshing,
  onRefresh,
  children,
}: {
  title: string;
  intro: string;
  minimum: OrgRole;
  refreshing?: boolean;
  onRefresh?: () => void;
  children: (church: OrganizationView, can: (role: OrgRole) => boolean) => ReactNode;
}) {
  const church = useChurchView(useChurchSlug());
  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <PageTitle eyebrow={church.data?.name} title={title} intro={intro} />
      {church.isPending ? (
        <LoadingState />
      ) : church.isError ? (
        <ErrorState message={errorMessage(church.error)} onRetry={() => void church.refetch()} />
      ) : hasRole(church.data.myRole, minimum) ? (
        children(church.data, (role) => hasRole(church.data.myRole, role))
      ) : (
        <EmptyState
          title="This page is for others"
          message={`You need to be at least ${ROLE_LABELS[minimum].toLowerCase()} in this church.`}
        />
      )}
    </Screen>
  );
}

/** A titled part of a page. */
export function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: { label: string; onPress: () => void };
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <SectionTitle title={title} action={action} />
      {children}
    </View>
  );
}

interface Loadable<T> {
  data: T | undefined;
  isPending: boolean;
  isError: boolean;
  error: Error | null;
  refetch: () => unknown;
}

/** Shows a list once it has loaded, or why it did not, with a way to try again. */
export function Loaded<T>({
  query,
  children,
}: {
  query: Loadable<T>;
  children: (data: T) => ReactNode;
}) {
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.isError) {
    return <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />;
  }
  return <LoadingState />;
}

/** The first thing that went wrong in a form, in red. Nothing when all is well. */
export function Problem({ errors }: { errors: (Error | null | undefined)[] }) {
  const error = errors.find(Boolean);
  return <Message text={error ? errorMessage(error) : undefined} />;
}

/** Name, a second line, and what can be done about it underneath. `person` puts their
 * initials in front, in lists of people. */
export function Line({
  title,
  detail,
  person,
  children,
  last,
}: {
  title: string;
  detail?: string;
  person?: string;
  children?: ReactNode;
  last?: boolean;
}) {
  const t = useTheme();
  return (
    <View style={[styles.line, !last && { borderBottomWidth: 1, borderBottomColor: t.line }]}>
      <View style={styles.lineHead}>
        {person ? <Initials name={person} size={40} /> : null}
        <View style={styles.lineText}>
          <Text style={[styles.strong, { color: t.text }]}>{title}</Text>
          {detail ? <Text style={[styles.small, { color: t.text2 }]}>{detail}</Text> : null}
        </View>
      </View>
      {children ? <View style={styles.actions}>{children}</View> : null}
    </View>
  );
}

export const formatDay = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

/** "45 min" or "1 h 10 min". */
export function formatDuration(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return rest ? `${Math.floor(minutes / 60)} h ${rest} min` : `${Math.floor(minutes / 60)} h`;
}

const DAYS_AHEAD = 366;
const STEP_MINUTES = 15;

const dayKey = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
const timeKey = (date: Date) => `${date.getHours()}:${date.getMinutes()}`;

/** A day (up to a year ahead) and a time, in the phone's own time zone. */
export function DayAndTime({ value, onChange }: { value: Date; onChange: (value: Date) => void }) {
  const days = useMemo(() => {
    const today = new Date();
    const all = Array.from(
      { length: DAYS_AHEAD },
      (_, i) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + i),
    );
    if (!all.some((day) => dayKey(day) === dayKey(value))) all.unshift(value);
    return all;
  }, [value]);

  const times = useMemo(() => {
    const all = Array.from(
      { length: (24 * 60) / STEP_MINUTES },
      (_, i) => new Date(2000, 0, 1, 0, i * STEP_MINUTES),
    );
    // Sessions planned on the website can start at any minute.
    if (!all.some((time) => timeKey(time) === timeKey(value))) {
      all.push(new Date(2000, 0, 1, value.getHours(), value.getMinutes()));
      all.sort((a, b) => a.getTime() - b.getTime());
    }
    return all;
  }, [value]);

  return (
    <View style={styles.when}>
      <Select
        label="Day"
        value={dayKey(value)}
        options={days.map((day) => ({
          value: dayKey(day),
          label: day.toLocaleDateString(undefined, {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
          }),
        }))}
        onChange={(key) => {
          const day = days.find((d) => dayKey(d) === key);
          if (!day) return;
          onChange(
            new Date(
              day.getFullYear(),
              day.getMonth(),
              day.getDate(),
              value.getHours(),
              value.getMinutes(),
            ),
          );
        }}
      />
      <Select
        label="Time"
        value={timeKey(value)}
        options={times.map((time) => ({
          value: timeKey(time),
          label: time.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }),
        }))}
        onChange={(key) => {
          const time = times.find((x) => timeKey(x) === key);
          if (!time) return;
          onChange(
            new Date(
              value.getFullYear(),
              value.getMonth(),
              value.getDate(),
              time.getHours(),
              time.getMinutes(),
            ),
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  line: { paddingVertical: 14, gap: 10 },
  lineHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  lineText: { flex: 1, gap: 2 },
  strong: { fontFamily: fonts.uiSemibold, fontSize: 16, lineHeight: 23 },
  small: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  when: { gap: 16 },
});
