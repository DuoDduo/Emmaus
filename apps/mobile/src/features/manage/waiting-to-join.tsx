import { router, type Href } from "expo-router";
import { UserPlus } from "lucide-react-native";
import { LinkRow, LinkRows } from "@/components/link-row";
import { useChurchView } from "@/features/church/api";
import { useChurchSlug } from "@/features/church/church-slug";
import { useJoinRequests } from "@/features/manage/api";

/** Leaders: people who asked to join and cannot get in until someone answers. Shows nothing
 * to members, or when nobody is waiting. */
export function WaitingToJoin() {
  const slug = useChurchSlug();
  const role = useChurchView(slug).data?.myRole;
  const count = useJoinRequests(role !== undefined && role !== "member").data?.length ?? 0;
  if (!count) return null;
  return (
    <LinkRows>
      <LinkRow
        icon={UserPlus}
        label="Waiting to join"
        hint="Let them in or decline"
        count={count}
        onPress={() => router.push(`/c/${slug}/admin/members` as Href)}
        last
      />
    </LinkRows>
  );
}
