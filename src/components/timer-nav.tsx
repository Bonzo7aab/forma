"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { IntervalTimer } from "@/components/interval-timer";
import { cn } from "@/lib/cn";

type TimerTarget = {
  id: string;
  label: string;
  order: number;
  open: () => void;
};

const RegisterContext = createContext<((target: TimerTarget) => () => void) | null>(null);
const EntriesContext = createContext<TimerTarget[]>([]);

export function TimerNavProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<TimerTarget[]>([]);
  const register = useCallback((target: TimerTarget) => {
    setEntries((current) => [...current, target]);
    return () => setEntries((current) => current.filter((item) => item !== target));
  }, []);
  return (
    <RegisterContext.Provider value={register}>
      <EntriesContext.Provider value={entries}>{children}</EntriesContext.Provider>
    </RegisterContext.Provider>
  );
}

export function useRegisterTimer(id: string, label: string, order: number, open: () => void) {
  const register = useContext(RegisterContext);
  useEffect(() => {
    if (!register) return;
    return register({ id, label, order, open });
  }, [register, id, label, order, open]);
}

export function TimerNavButton() {
  const entries = useContext(EntriesContext);
  const [open, setOpen] = useState(false);
  const first = [...entries].sort((left, right) => left.order - right.order)[0];

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (first) {
            first.open();
            return;
          }
          setOpen(true);
        }}
        className={buttonClass}
      >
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
  "inline-flex h-10 items-center gap-1.5 rounded-full bg-pine px-3 text-sm font-medium text-paper outline-none hover:bg-pine-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine",
);

function StopwatchIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
      <circle cx="10" cy="11" r="6" />
      <path d="M10 11V8.2M8 2.5h4M10 5V4" />
    </svg>
  );
}
