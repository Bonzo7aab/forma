"use client";

import { useEffect, useState } from "react";

const quarters = [
  "M21.71 3.69A16.4 16.4 0 0 1 36.31 18.29L28.16 19.14A8.2 8.2 0 0 0 20.86 11.84Z",
  "M36.31 21.71A16.4 16.4 0 0 1 21.71 36.31L20.86 28.16A8.2 8.2 0 0 0 28.16 20.86Z",
  "M18.29 36.31A16.4 16.4 0 0 1 3.69 21.71L11.84 20.86A8.2 8.2 0 0 0 19.14 28.16Z",
  "M3.69 18.29A16.4 16.4 0 0 1 18.29 3.69L19.14 11.84A8.2 8.2 0 0 0 11.84 19.14Z",
];

type BootPhase = "in" | "out" | "done";

let dismissBootSplash: (() => void) | null = null;

export function BootSplash() {
  const [phase, setPhase] = useState<BootPhase>("in");

  useEffect(() => {
    let fadeTimer = 0;
    let settled = false;
    const dismiss = () => {
      if (settled) return;
      settled = true;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduce || !document.documentElement.classList.contains("boot-on")) {
        setPhase("done");
        return;
      }
      setPhase("out");
      fadeTimer = window.setTimeout(() => setPhase("done"), 520);
    };
    dismissBootSplash = dismiss;
    return () => {
      window.clearTimeout(fadeTimer);
      if (dismissBootSplash === dismiss) dismissBootSplash = null;
    };
  }, []);

  if (phase === "done") return null;

  return (
    <div id="boot" className={phase === "out" ? "boot-out" : undefined} role="status" aria-live="polite" aria-label="Ładowanie">
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="19.5" fill="#1e4d3a" />
        <path className="boot-q" d={quarters[0]} fill="#f3efe6" />
        <path className="boot-q boot-q2" d={quarters[1]} fill="#f3efe6" />
        <path className="boot-q boot-q3" d={quarters[2]} fill="#f3efe6" />
        <path className="boot-q boot-gold" d={quarters[3]} fill="#e4c98a" />
        <circle cx="20" cy="20" r="2.15" fill="#e4c98a" />
      </svg>
    </div>
  );
}

export function BootGate() {
  useEffect(() => {
    dismissBootSplash?.();
  }, []);
  return null;
}
