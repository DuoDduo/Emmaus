import { useColorScheme } from "react-native";
import { useThemeChoice } from "@/lib/theme-choice";

/**
 * Emmaus brand for the app. Same palette and roles as the website
 * (apps/web/src/styles/globals.css): components use roles (action, text2, line...),
 * never palette names. Lime is a fill only, never text on light backgrounds.
 */
export const palette = {
  forest: "#1f4030",
  forestHover: "#173226",
  night: "#10231a",
  nightSurface: "#162820",
  lime: "#c8f04a",
  ink: "#14231a",
  muted: "#4f5b53",
  paper: "#f4f6f1",
  panel: "#eaeee5",
  line: "#d9dfd3",
  white: "#ffffff",
  moss: "#edf2e8",
} as const;

export interface Theme {
  dark: boolean;
  bg: string;
  surface: string;
  panel: string;
  chip: string;
  line: string;
  text: string;
  text2: string;
  link: string;
  action: string;
  onAction: string;
  error: string;
  onError: string;
  success: string;
  warning: string;
  accent: string;
  onAccent: string;
}

const light: Theme = {
  dark: false,
  bg: palette.paper,
  surface: palette.white,
  panel: palette.panel,
  chip: "#e1e8d8",
  line: palette.line,
  text: palette.ink,
  text2: palette.muted,
  link: palette.forest,
  action: palette.forest,
  onAction: "#ffffff",
  error: "#b42318",
  onError: "#ffffff",
  success: "#1f7a45",
  warning: "#8a5a00",
  accent: palette.lime,
  onAccent: palette.night,
};

const dark: Theme = {
  dark: true,
  bg: "#0e1a14",
  surface: palette.nightSurface,
  panel: "#203429",
  chip: "#203429",
  line: "#2c4236",
  text: palette.moss,
  text2: "#b3bdb5",
  link: palette.lime,
  action: palette.lime,
  onAction: palette.night,
  error: "#ff8a8f",
  onError: palette.night,
  success: "#6fd39a",
  warning: "#f5c26b",
  accent: palette.lime,
  onAccent: palette.night,
};

/** The colours to use: the person's choice, or the phone's light or dark setting. */
export function useTheme(): Theme {
  const phone = useColorScheme();
  const choice = useThemeChoice();
  return (choice === "system" ? phone : choice) === "dark" ? dark : light;
}

/** Brand fonts (loaded in src/app/_layout.tsx): Fraunces for headings and Scripture,
 * Figtree for everything else. */
export const fonts = {
  display: "Fraunces_600SemiBold",
  displayItalic: "Fraunces_400Regular_Italic",
  scripture: "Fraunces_400Regular",
  ui: "Figtree_400Regular",
  uiMedium: "Figtree_500Medium",
  uiSemibold: "Figtree_600SemiBold",
  uiBold: "Figtree_700Bold",
} as const;

export const radius = { card: 12, input: 10, button: 999, chip: 999 } as const;
