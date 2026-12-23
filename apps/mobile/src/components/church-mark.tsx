import { Image, StyleSheet, Text, View } from "react-native";
import { fonts, useTheme } from "@/lib/theme";

/** The church's logo, or its first letter on its brand colour. */
export function ChurchMark({
  church,
  size = 48,
}: {
  church: { name: string; logoUrl: string | null; brandColor: string | null };
  size?: number;
}) {
  const t = useTheme();
  const box = { width: size, height: size, borderRadius: size > 32 ? 10 : 8 };
  if (church.logoUrl) {
    return (
      <Image
        source={{ uri: church.logoUrl }}
        style={[box, { backgroundColor: t.panel }]}
        accessibilityIgnoresInvertColors
      />
    );
  }
  return (
    <View style={[box, styles.mark, { backgroundColor: church.brandColor ?? t.action }]}>
      <Text
        style={[
          styles.initial,
          { fontSize: size * 0.46, color: church.brandColor ? "#ffffff" : t.onAction },
        ]}
      >
        {church.name.slice(0, 1).toUpperCase()}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { alignItems: "center", justifyContent: "center" },
  initial: { fontFamily: fonts.display },
});
