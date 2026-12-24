import { router } from "expo-router";
import { CalendarPlus } from "lucide-react-native";
import { Badge, Button, Card, EmptyState } from "@/components/ui";
import { useChurchSlug } from "@/features/church/church-slug";
import { Line, Loaded, ManagePage } from "@/features/manage/parts";
import { formatWhen, KIND_LABELS, useSessions } from "@/features/sessions/api";

/** Leaders: every live and planned session, soonest first, and a way to plan another. */
export default function ManageSessions() {
  const slug = useChurchSlug();
  const sessions = useSessions(slug);
  return (
    <ManagePage
      title="Sessions"
      intro="Plan, share and run your church's schedule."
      minimum="leader"
      refreshing={sessions.isRefetching}
      onRefresh={() => void sessions.refetch()}
    >
      {() => (
        <>
          <Button
            label="Plan a session"
            icon={CalendarPlus}
            onPress={() =>
              router.push({ pathname: "/c/[slug]/admin/sessions/new", params: { slug } })
            }
          />
          <Loaded query={sessions}>
            {(all) =>
              all.length === 0 ? (
                <EmptyState title="Nothing planned yet" message="Sessions you plan show here." />
              ) : (
                <Card style={{ gap: 0, paddingVertical: 4 }}>
                  {all.map((session, i) => (
                    <Line
                      key={session.id}
                      title={session.title}
                      detail={`${KIND_LABELS[session.kind]} · ${formatWhen(session.startsAt)}`}
                      last={i === all.length - 1}
                    >
                      <Button
                        label="Manage"
                        size="sm"
                        variant="secondary"
                        accessibilityHint={session.title}
                        onPress={() =>
                          router.push({
                            pathname: "/c/[slug]/admin/sessions/[id]",
                            params: { slug, id: session.id },
                          })
                        }
                      />
                      {session.status === "live" ? <Badge tone="live" label="Live" /> : null}
                    </Line>
                  ))}
                </Card>
              )
            }
          </Loaded>
        </>
      )}
    </ManagePage>
  );
}
