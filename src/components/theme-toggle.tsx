"use client";

import { useEffect } from "react";
import { applyTheme, themeStorageKey, type ThemeMode } from "@/lib/theme";
import { cn } from "@/lib/cn";

export function ThemeToggle({ menu = false, className }: { menu?: boolean; className?: string }) {
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const stored = localStorage.getItem(themeStorageKey);
    const initial: ThemeMode =
      stored === "dark" || stored === "light" ? stored : media.matches ? "dark" : "light";
    applyTheme(initial);

    function onSystemChange() {
      const choice = localStorage.getItem(themeStorageKey);
      if (choice === "light" || choice === "dark") return;
      applyTheme(media.matches ? "dark" : "light");
    }

    media.addEventListener("change", onSystemChange);
    return () => media.removeEventListener("change", onSystemChange);
  }, []);

  function toggle() {
    const next: ThemeMode = document.documentElement.classList.contains("dark") ? "light" : "dark";
    localStorage.setItem(themeStorageKey, next);
    applyTheme(next);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className={cn(
        menu
          ? "flex h-12 w-full items-center gap-3 rounded-full border border-line bg-card px-4 text-sm font-medium text-ink outline-none transition-colors hover:bg-gold-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine"
          : "grid size-10 shrink-0 place-items-center rounded-full text-ink outline-none transition-colors hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine",
        className,
      )}
    >
      <SunIcon className="hidden dark:block" />
      <MoonIcon className="dark:hidden" />
      {menu ? (
        <>
          <span className="dark:hidden">Ciemny motyw</span>
          <span className="hidden dark:inline">Jasny motyw</span>
        </>
      ) : (
        <>
          <span className="sr-only dark:hidden">Przełącz na ciemny motyw</span>
          <span className="sr-only hidden dark:inline">Przełącz na jasny motyw</span>
        </>
      )}
    </button>
  );
}

function SunIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={cn("size-4", className)} fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
      <circle cx="10" cy="10" r="3.25" />
      <path strokeLinecap="round" d="M10 2.5v1.5M10 16v1.5M2.5 10H4M16 10h1.5M4.4 4.4l1.1 1.1M14.5 14.5l1.1 1.1M15.6 4.4l-1.1 1.1M5.5 14.5l-1.1 1.1" />
    </svg>
  );
}

function MoonIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={cn("size-4", className)} fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M16.2 12.4A6.2 6.2 0 0 1 7.6 3.8 6.2 6.2 0 1 0 16.2 12.4Z" />
    </svg>
  );
}
