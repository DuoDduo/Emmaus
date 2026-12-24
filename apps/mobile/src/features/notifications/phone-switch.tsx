import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Linking, StyleSheet, Switch, Text, View } from "react-native";
import { Message, TextLink } from "@/components/ui";
import { useAuth } from "@/features/auth/auth-provider";
import { errorMessage } from "@/lib/api-client";
import { fonts, useTheme } from "@/lib/theme";
import { canPush, isPushOn, PushDenied, turnPushOff, turnPushOn } from "./push";

/** Notices on the phone's own screen, for every church the person is in. Turning this on is
 * the only thing that makes the phone ask for permission. */
export function PhoneSwitch() {
  const t = useTheme();
  const person = useAuth().session?.user.id ?? "";
  const queryClient = useQueryClient();
  const key = ["push-on", person];
  const on = useQuery({ queryKey: key, queryFn: () => isPushOn(person), enabled: canPush });
  const change = useMutation({
    mutationFn: (next: boolean) => (next ? turnPushOn(person) : turnPushOff()),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
  const label = "Show them on this phone's screen";

  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <View style={styles.text}>
          <Text style={[styles.title, { color: t.text }]}>{label}</Text>
          <Text style={[styles.hint, { color: t.text2 }]}>
            {canPush
              ? "Even when Emmaus is closed, for all your churches."
              : "Not available in this version of the app yet. Notices still reach you here " +
                "and by email."}
          </Text>
        </View>
        {canPush ? (
          <Switch
            accessibilityLabel={label}
            value={change.isPending ? change.variables : (on.data ?? false)}
            disabled={change.isPending || on.isPending}
            trackColor={{ true: t.action, false: t.line }}
            thumbColor={t.surface}
            onValueChange={(next) => change.mutate(next)}
          />
        ) : null}
      </View>
      <Message text={change.error ? errorMessage(change.error) : undefined} />
      {change.error instanceof PushDenied ? (
        <TextLink label="Open the phone's settings" onPress={() => void Linking.openSettings()} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  text: { flex: 1, minWidth: 0, gap: 3 },
  title: { fontFamily: fonts.uiSemibold, fontSize: 16, lineHeight: 22 },
  hint: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 19 },
});
