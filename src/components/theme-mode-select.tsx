"use client";

import { useEffect, useSyncExternalStore } from "react";

type ThemeMode = "light" | "dark" | "system";

const STORAGE_KEY = "theme-preference";

function readTheme(): ThemeMode {
  const stored = localStorage.getItem(STORAGE_KEY);
  return stored === "light" || stored === "dark" ? stored : "system";
}

function subscribeToTheme(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener("theme-change", notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener("theme-change", notify);
  };
}

function resolveIsDark(mode: ThemeMode) {
  if (mode === "dark") {
    return true;
  }
  if (mode === "light") {
    return false;
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function applyTheme(mode: ThemeMode) {
  const isDark = resolveIsDark(mode);
  document.documentElement.classList.toggle("dark", isDark);
  document.documentElement.style.colorScheme = isDark ? "dark" : "light";
}

const themes = [
  { value: "light", label: "Light", icon: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" /></> },
  { value: "system", label: "System", icon: <><rect x="3" y="4" width="18" height="13" rx="2" /><path d="M12 17v3m-4 0h8" /></> },
  { value: "dark", label: "Dark", icon: <path d="M20.7 14A9 9 0 0 1 10 3.3 9 9 0 1 0 20.7 14Z" /> },
] as const;

export default function ThemeModeSelect({ segmented = false }: { segmented?: boolean }) {
  // Leave the pre-paint theme in place until the saved preference is available.
  const mode = useSyncExternalStore(subscribeToTheme, readTheme, () => null);

  useEffect(() => {
    if (!mode) return;
    applyTheme(mode);
    if (mode !== "system") return;

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystemThemeChange = () => applyTheme("system");

    mediaQuery.addEventListener("change", onSystemThemeChange);
    return () => mediaQuery.removeEventListener("change", onSystemThemeChange);
  }, [mode]);

  const onChange = (nextMode: ThemeMode) => {
    localStorage.setItem(STORAGE_KEY, nextMode);
    window.dispatchEvent(new Event("theme-change"));
  };

  if (segmented) {
    return (
      <fieldset aria-label="Theme mode" className="flex rounded-full border border-rule p-0.5">
        {themes.map(({ value, label, icon }) => (
          <label key={value} title={`${label} theme`} className="relative cursor-pointer">
            <input
              type="radio"
              name="theme"
              aria-label={`${label} theme`}
              value={value}
              className="peer absolute inset-0 size-full cursor-pointer opacity-0"
              checked={mode === value}
              onChange={() => onChange(value)}
            />
            <span className="grid size-8 place-items-center rounded-full text-muted transition-colors peer-hover:text-foreground peer-checked:bg-highlight peer-checked:text-foreground peer-focus-visible:outline-2 peer-focus-visible:outline-accent sm:size-9">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" className="size-[17px]">
                {icon}
              </svg>
            </span>
          </label>
        ))}
      </fieldset>
    );
  }

  return (
    <div className="flex items-center">
      <select
        value={mode ?? "system"}
        onChange={(event) => onChange(event.target.value as ThemeMode)}
        className="rounded-md border border-zinc-300 bg-white px-2 py-1 text-xs text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
        aria-label="Theme mode"
      >
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </div>
  );
}
