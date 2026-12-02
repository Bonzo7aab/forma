"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";

export function InfoTip({ label, text, className }: { label: string; text: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [box, setBox] = useState<{ top: number; left: number; width: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!text.trim()) return null;

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={(event) => {
          event.stopPropagation();
          const rect = rootRef.current?.getBoundingClientRect();
          if (!rect) return;
          const width = Math.min(288, window.innerWidth - 16);
          const left = Math.min(Math.max(8, rect.left), Math.max(8, window.innerWidth - width - 8));
          setBox({ top: rect.bottom + 6, left, width });
          setOpen((value) => !value);
        }}
        className={cn(
          "grid h-6 w-6 place-items-center rounded-full outline-none hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current",
          className,
        )}
      >
        <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
          <circle cx="10" cy="10" r="7" />
          <path d="M10 9v5" />
          <path d="M10 6.5h.01" strokeLinecap="round" />
        </svg>
      </button>
      {open && box ? (
        <p
          role="note"
          style={box ? { top: box.top, left: box.left, width: box.width } : undefined}
          className="fixed z-[80] rounded-2xl border border-line bg-card px-3 py-2 text-left text-sm font-normal normal-case leading-5 tracking-normal text-ink shadow-lg"
        >
          {text}
        </p>
      ) : null}
    </div>
  );
}
