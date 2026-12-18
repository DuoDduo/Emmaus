"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { THEME_STORAGE_KEY } from "./theme-script";

type Theme = "light" | "dark";

/** Switches between the light (Linen) and dark (Night) themes and remembers the choice. */
export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>("light");

  // The saved theme was already applied by the head script; read it back once.
  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
  }, []);

  function toggle() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem(THEME_STORAGE_KEY, next);
    setTheme(next);
  }

  const Icon = theme === "dark" ? Sun : Moon;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={theme === "dark" ? "Use light theme" : "Use dark theme"}
      className="grid size-10 place-items-center rounded-pill text-text hover:bg-panel"
    >
      <Icon size={20} aria-hidden />
    </button>
  );
}
