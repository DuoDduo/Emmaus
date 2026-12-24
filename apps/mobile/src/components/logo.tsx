import { Text, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { fonts, useTheme } from "@/lib/theme";

/**
 * "The Burning Road": two paths meeting in a flame, with a lime light between them
 * (Luke 24:32). Same geometry as apps/web/src/components/brand/logo.tsx.
 */
export const SYMBOL_PATHS = [
  "M16 58 C10 44 26 36 24 24 C23 16 27 10 32 5",
  "M48 58 C54 44 38 36 40 24 C41 16 37 10 32 5",
];

function weightsFor(size: number) {
  if (size <= 16) return { stroke: 10, radius: 8 };
  if (size <= 32) return { stroke: 8, radius: 7 };
  if (size <= 64) return { stroke: 7, radius: 5.5 };
  return { stroke: 6, radius: 4.5 };
}

/** The symbol alone. `ink` overrides the stroke colour (e.g. paper on a forest band). */
export function EmmausSymbol({ size = 32, ink }: { size?: number; ink?: string }) {
  const t = useTheme();
  const color = ink ?? (t.dark ? "#edf2e8" : "#1f4030");
  const { stroke, radius } = weightsFor(size);
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" accessible={false}>
      {SYMBOL_PATHS.map((d) => (
        <Path
          key={d}
          d={d}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
        />
      ))}
      <Circle
        cx={32}
        cy={41}
        r={radius}
        fill={t.accent}
        stroke={color}
        strokeWidth={stroke * 0.35}
      />
    </Svg>
  );
}

/** Symbol plus the lowercase "emmaus" wordmark in Fraunces. */
export function EmmausLogo({ height = 28, ink }: { height?: number; ink?: string }) {
  const t = useTheme();
  const color = ink ?? (t.dark ? "#edf2e8" : "#1f4030");
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Emmaus"
      style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
    >
      <EmmausSymbol size={height} ink={color} />
      <Text style={{ fontFamily: fonts.display, fontSize: height * 0.9, color }}>emmaus</Text>
    </View>
  );
}
