import { useEffect, useRef } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { SYMBOL_PATHS } from "@/components/logo";
import { fonts, palette, useTheme } from "@/lib/theme";

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** A little longer than either path, so each starts fully hidden. */
const PATH_LENGTH = 70;

/**
 * The opening: the two paths of the Burning Road draw upwards until they meet, the light
 * between them comes on, then the name appears and the app is revealed. It starts on the
 * same green (forest, or night in dark mode) as the phone's own splash screen, so there is no
 * flash between them.
 * People who ask their phone for less motion only see a short fade.
 */
export function AnimatedSplash({ onDone }: { onDone: () => void }) {
  const { dark } = useTheme();
  const draw = useRef(new Animated.Value(0)).current;
  const light = useRef(new Animated.Value(0)).current;
  const name = useRef(new Animated.Value(0)).current;
  const cover = useRef(new Animated.Value(1)).current;
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    let active = true;
    // SVG attributes cannot use the native driver; the two fades below can.
    const reveal = Animated.timing(cover, {
      toValue: 0,
      duration: 320,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    const full = Animated.sequence([
      Animated.timing(draw, {
        toValue: 1,
        duration: 700,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.parallel([
        Animated.spring(light, { toValue: 1, friction: 5, tension: 90, useNativeDriver: false }),
        Animated.timing(name, {
          toValue: 1,
          duration: 380,
          delay: 80,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      Animated.delay(450),
      reveal,
    ]);

    let running: Animated.CompositeAnimation | undefined;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (!active) return;
        if (reduce) {
          draw.setValue(1);
          light.setValue(1);
          name.setValue(1);
        }
        running = reduce ? Animated.sequence([Animated.delay(400), reveal]) : full;
        running.start(({ finished }) => {
          if (finished) done.current();
        });
      });
    return () => {
      active = false;
      running?.stop();
    };
  }, [cover, draw, light, name]);

  return (
    <Animated.View
      accessible
      accessibilityLabel="Emmaus"
      style={[
        StyleSheet.absoluteFill,
        styles.page,
        { opacity: cover, backgroundColor: dark ? palette.night : palette.forest },
      ]}
    >
      <Svg width={96} height={96} viewBox="0 0 64 64">
        {SYMBOL_PATHS.map((d) => (
          <AnimatedPath
            key={d}
            d={d}
            fill="none"
            stroke={palette.moss}
            strokeWidth={6}
            strokeLinecap="round"
            strokeDasharray={[PATH_LENGTH, PATH_LENGTH]}
            strokeDashoffset={draw.interpolate({
              inputRange: [0, 1],
              outputRange: [PATH_LENGTH, 0],
            })}
          />
        ))}
        <AnimatedCircle
          cx={32}
          cy={41}
          r={light.interpolate({ inputRange: [0, 1], outputRange: [0, 5] })}
          fill={palette.lime}
        />
      </Svg>
      <Animated.Text
        style={[
          styles.name,
          {
            opacity: name,
            transform: [
              { translateY: name.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) },
            ],
          },
        ]}
      >
        emmaus
      </Animated.Text>
      <Animated.Text style={[styles.tagline, { opacity: name }]}>
        Walk the Word together.
      </Animated.Text>
      <Animated.Text style={[styles.verse, { opacity: name }]}>Luke 24:32</Animated.Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  page: {
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
  },
  name: { fontFamily: fonts.display, fontSize: 52, lineHeight: 60, color: palette.moss },
  tagline: { fontFamily: fonts.displayItalic, fontSize: 18, lineHeight: 26, color: palette.lime },
  verse: {
    position: "absolute",
    bottom: 58,
    fontFamily: fonts.ui,
    fontSize: 13,
    color: "rgba(237,242,232,0.7)",
  },
});
