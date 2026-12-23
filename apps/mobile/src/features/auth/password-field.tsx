import { Check, Circle } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { TextField } from "@/components/ui";
import { PASSWORD_RULES, passwordStrength, type Strength } from "@/features/auth/password-rules";
import { fonts, radius, useTheme } from "@/lib/theme";

/** A password box with "Show password" under it. `isNew` offers to save a new one. */
export function PasswordField({
  label,
  value,
  onChange,
  isNew,
  disabled,
  onSubmit,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  isNew?: boolean;
  disabled?: boolean;
  onSubmit?: () => void;
}) {
  const t = useTheme();
  const [shown, setShown] = useState(false);
  return (
    <View style={styles.field}>
      <TextField
        label={label}
        input={{
          value,
          onChangeText: onChange,
          secureTextEntry: !shown,
          autoCapitalize: "none",
          autoCorrect: false,
          autoComplete: isNew ? "new-password" : "current-password",
          textContentType: isNew ? "newPassword" : "password",
          editable: !disabled,
          onSubmitEditing: onSubmit,
        }}
      />
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: shown }}
        hitSlop={8}
        onPress={() => setShown((now) => !now)}
        style={styles.show}
      >
        <View
          style={[
            styles.box,
            { borderColor: shown ? t.action : t.text2 },
            shown && { backgroundColor: t.action },
          ]}
        >
          {shown ? <Check color={t.onAction} size={12} strokeWidth={3} /> : null}
        </View>
        <Text style={[styles.small, { color: t.text2 }]}>Show password</Text>
      </Pressable>
    </View>
  );
}

const METER: Record<
  Strength,
  { label: string; bars: number; role: "error" | "warning" | "success" }
> = {
  empty: { label: "Strength", bars: 0, role: "error" },
  weak: { label: "Weak", bars: 1, role: "error" },
  fair: { label: "Almost there", bars: 2, role: "warning" },
  good: { label: "Good", bars: 3, role: "success" },
  strong: { label: "Strong", bars: 4, role: "success" },
};

/** What a new password needs, ticked off as the person types, with a strength meter. */
export function PasswordRules({ password }: { password: string }) {
  const t = useTheme();
  const meter = METER[passwordStrength(password)];
  return (
    <View style={[styles.rules, { backgroundColor: t.chip }]}>
      <View style={styles.meter}>
        {[1, 2, 3, 4].map((bar) => (
          <View
            key={bar}
            style={[styles.bar, { backgroundColor: bar <= meter.bars ? t[meter.role] : t.line }]}
          />
        ))}
        <Text accessibilityLiveRegion="polite" style={[styles.strength, { color: t.text }]}>
          {meter.label}
        </Text>
      </View>
      <Text style={[styles.strong, { color: t.text }]}>Your password needs:</Text>
      {PASSWORD_RULES.map((rule) => {
        const met = rule.test(password);
        const color = met ? t.success : t.text2;
        return (
          <View
            key={rule.key}
            accessible
            accessibilityLabel={`${rule.label}, ${met ? "done" : "not yet"}`}
            style={styles.rule}
          >
            {met ? <Check color={color} size={14} /> : <Circle color={color} size={14} />}
            <Text style={[styles.small, { color }]}>{rule.label}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 10 },
  show: { flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start" },
  box: {
    width: 18,
    height: 18,
    borderWidth: 1.5,
    borderRadius: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  small: { flexShrink: 1, fontFamily: fonts.ui, fontSize: 14, lineHeight: 19 },
  strong: { fontFamily: fonts.uiSemibold, fontSize: 14, lineHeight: 19 },
  rules: { gap: 7, borderRadius: radius.input, paddingHorizontal: 12, paddingVertical: 11 },
  meter: { flexDirection: "row", alignItems: "center", gap: 4 },
  bar: { flex: 1, height: 6, borderRadius: 3 },
  strength: { width: 98, textAlign: "right", fontFamily: fonts.uiSemibold, fontSize: 14 },
  rule: { flexDirection: "row", alignItems: "center", gap: 8 },
});
