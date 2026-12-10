"use client";

import { useState, type ReactNode } from "react";
import { IntervalTimer } from "@/components/interval-timer";
import { cn } from "@/lib/cn";

export function TimerNavProvider({ children }: { children: ReactNode }) {
  return children;
}

export function TimerNavButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={buttonClass}>
        <StopwatchIcon />
        Stoper
      </button>
      <IntervalTimer
        open={open}
        standalone
        sets=""
        exercises={[]}
        onClose={() => setOpen(false)}
        onSave={async () => undefined}
      />
    </>
  );
}

const buttonClass = cn(
  "inline-flex h-10 items-center gap-1.5 rounded-full bg-pine px-3 text-sm font-medium text-foam outline-none hover:bg-pine-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine",
);

function StopwatchIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
      <circle cx="10" cy="11" r="6" />
      <path d="M10 11V8.2M8 2.5h4M10 5V4" />
    </svg>
  );
}
