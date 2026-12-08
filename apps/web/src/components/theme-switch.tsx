"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Button } from "./ui/button";

const themeKey = "builderqueue.theme";
const themeChange = "builderqueue-theme-change";

function subscribe(listener: () => void) {
  window.addEventListener(themeChange, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(themeChange, listener);
    window.removeEventListener("storage", listener);
  };
}

function getTheme() {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

export function ThemeSwitch() {
  const dark = useSyncExternalStore(subscribe, getTheme, () => "dark") === "dark";
  function toggle() {
    const next = getTheme() === "dark" ? "light" : "dark";
    document.documentElement.classList.toggle("dark", next === "dark");
    try {
      localStorage.setItem(themeKey, next);
    } catch {}
    window.dispatchEvent(new Event(themeChange));
  }
  return (
    <Button
      variant="ghost"
      size="touch-icon"
      type="button"
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={toggle}
    >
      {dark ? <Sun aria-hidden /> : <Moon aria-hidden />}
    </Button>
  );
}
