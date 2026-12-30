"use client";

import * as React from "react";
import { THEME_KEY as KEY } from "@/components/shell/theme-script";

function isDark(): boolean {
  try {
    return localStorage.getItem(KEY) === "dark";
  } catch {
    return false;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(KEY, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(KEY, onChange);
  };
}

function setDark(dark: boolean) {
  try {
    localStorage.setItem(KEY, dark ? "dark" : "light");
  } catch {
    // Storage refused (private browsing): the theme simply stays light.
  }
  window.dispatchEvent(new Event(KEY));
}

/** Keeps `<html class="dark">` in step with the saved choice while the dashboard is on screen. */
export function useTheme() {
  const dark = React.useSyncExternalStore(subscribe, isDark, () => false);
  React.useEffect(() => {
    // Read again rather than trust `dark`: during hydration it still holds the server's answer.
    document.documentElement.classList.toggle("dark", isDark());
    return () => document.documentElement.classList.remove("dark");
  }, [dark]);
  return { dark, setDark };
}
