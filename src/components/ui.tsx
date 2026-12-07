"use client";

import { forwardRef, useEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "danger";

const variants: Record<Variant, string> = {
  primary: "bg-pine text-foam hover:bg-pine-deep",
  secondary: "border border-line bg-card text-ink hover:bg-gold-soft",
  ghost: "text-muted hover:bg-card hover:text-ink",
  danger: "text-clay hover:bg-clay-soft",
};

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" }) {
  return (
    <button
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-medium transition-colors outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine disabled:cursor-not-allowed disabled:opacity-50",
        size === "sm" ? "h-8 px-2.5 text-xs" : "h-10 px-4 text-sm",
        variants[variant],
        className,
      )}
      {...props}
    />
  );
}

export const TextField = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function TextField(
  { className, ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      className={cn(
        "h-11 w-full rounded-xl border border-line bg-card px-3 text-sm text-ink outline-none transition-colors placeholder:text-muted/70 focus:border-pine",
        className,
      )}
      {...props}
    />
  );
});

export function TextArea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "min-h-24 w-full resize-y rounded-xl border border-line bg-card px-3 py-2 text-sm text-ink outline-none transition-colors placeholder:text-muted/70 focus:border-pine",
        className,
      )}
      {...props}
    />
  );
}

export const pickerClass =
  "appearance-none bg-no-repeat pr-9 pl-3 [background-image:var(--select-chevron)] [background-position:right_0.9rem_center] [background-size:0.85rem]";

export function SelectField({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "h-11 w-full rounded-xl border border-line bg-card text-sm text-ink outline-none focus:border-pine",
        pickerClass,
        className,
      )}
      {...props}
    />
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5 text-sm">
      <span className="font-medium">{label}</span>
      {children}
      {hint ? <span className="text-xs leading-5 text-muted">{hint}</span> : null}
    </label>
  );
}

export function Loader({
  label = "Ładowanie",
  compact = false,
  className,
}: {
  label?: string;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex items-center justify-center gap-3 text-sm text-muted",
        compact ? "py-1.5" : "py-16",
        className,
      )}
    >
      <span
        className={cn(
          "shrink-0 animate-spin rounded-full border-2 border-pine/25 border-t-pine motion-reduce:animate-none",
          compact ? "h-4 w-4" : "h-5 w-5",
        )}
        aria-hidden
      />
      <span>{label}</span>
    </div>
  );
}

export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section className={cn("rounded-3xl border border-line bg-card/90 p-4 shadow-[0_1px_0_rgba(28,25,21,0.03)] sm:p-5", className)}>
      {children}
    </section>
  );
}

export function Drawer({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50">
      <button type="button" aria-label="Zamknij" className="absolute inset-0 bg-scrim/40" onClick={onClose} />
      <div className="absolute inset-x-0 bottom-0 flex max-h-[min(92vh,48rem)] flex-col overflow-hidden rounded-t-3xl bg-card shadow-[0_-12px_40px_rgba(28,25,21,0.16)]">
        <div className="shrink-0 px-4 pt-3">
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line" />
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="font-serif text-2xl tracking-tight">{title}</h3>
            <Button type="button" variant="ghost" size="sm" onClick={onClose}>
              Zamknij
            </Button>
          </div>
        </div>
        <div className="min-h-0 overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{children}</div>
      </div>
    </div>
  );
}

export function FormSheet({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const [narrow, setNarrow] = useState(false);
  const dismissReady = useRef(false);

  useEffect(() => {
    if (!open) return;
    dismissReady.current = false;
    const id = window.setTimeout(() => {
      dismissReady.current = true;
    }, 400);
    return () => {
      dismissReady.current = false;
      window.clearTimeout(id);
    };
  }, [open]);

  useEffect(() => {
    const query = window.matchMedia("(max-width: 639px)");
    const update = () => setNarrow(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [open, onClose]);

  if (!open) return null;

  const sheet = (
    <>
      <button
        type="button"
        aria-label="Zamknij"
        className="fixed inset-0 z-[60] bg-scrim/40 sm:hidden"
        onClick={() => {
          if (!dismissReady.current) return;
          onClose();
        }}
      />
      <div className="fixed inset-x-0 bottom-0 z-[60] max-h-[min(85vh,40rem)] overflow-y-auto rounded-t-3xl bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[0_-12px_40px_rgba(28,25,21,0.16)] sm:static sm:z-auto sm:mt-3 sm:max-h-none sm:overflow-visible sm:rounded-2xl sm:border sm:border-line sm:p-4 sm:shadow-none">
        <div className="mb-4 flex items-center justify-between gap-3 sm:hidden">
          <h3 className="font-serif text-2xl tracking-tight">{title}</h3>
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Zamknij
          </Button>
        </div>
        {children}
      </div>
    </>
  );

  if (narrow) return createPortal(sheet, document.body);
  return sheet;
}
