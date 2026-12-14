"use client";

import { FormEvent, useEffect, useRef, useState, type ReactNode } from "react";
import { TrainingSyncStatus, useTrainingActions, useTrainingBoard } from "@/components/training-offline";
import {
  WorkoutPlan,
  exerciseTotal,
  pastSessions,
  planSession,
  blockKindLabel,
  blockTiming,
  useAddTraining,
  weekdayFromInput,
  weekdayLabel,
  weekdays,
} from "@/components/training-session";
import { Button, Drawer, Field, FormSheet, Loader, Panel, SelectField, TextField } from "@/components/ui";
import { cn } from "@/lib/cn";
import { errorText, formatDate } from "@/lib/format";

export function TrainingsEditor() {
  const { board, muscles, library, ready, offlineEmpty } = useTrainingBoard();

  if (offlineEmpty) {
    return <p className="px-4 text-sm text-muted sm:px-0">Brak zapisanych treningów. Połącz się, żeby je pobrać.</p>;
  }
  if (!ready || board === null) {
    return <Loader label="Ładowanie treningów" />;
  }
  return (
    <div className="flex flex-col gap-4">
      <TrainingSyncStatus />
      <TrainingDays board={board} muscles={muscles} library={library} />
    </div>
  );
}

function dayPillsMask(edges: { left: boolean; right: boolean }) {
  if (edges.left && edges.right) {
    return "linear-gradient(to right, transparent, #000 1.25rem, #000 calc(100% - 1.75rem), transparent)";
  }
  if (edges.right) return "linear-gradient(to right, #000 calc(100% - 1.75rem), transparent)";
  if (edges.left) return "linear-gradient(to right, transparent, #000 1.25rem)";
  return undefined;
}

function DayPillsScroller({ count, children }: { count: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const update = () => {
      const max = node.scrollWidth - node.clientWidth;
      const left = node.scrollLeft > 1;
      const right = max - node.scrollLeft > 1;
      setEdges((current) => (current.left === left && current.right === right ? current : { left, right }));
    };
    update();
    node.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(node);
    for (const child of node.children) observer.observe(child);
    return () => {
      node.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [count]);

  const mask = dayPillsMask(edges);
  return (
    <div
      ref={ref}
      style={mask ? { maskImage: mask, WebkitMaskImage: mask } : undefined}
      className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto overscroll-x-contain pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {children}
    </div>
  );
}

function todayWeekday() {
  const day = new Date().getDay();
  return (day === 0 ? 7 : day) as (typeof weekdays)[number]["value"];
}

function closestSlotId(board: NonNullable<ReturnType<typeof useTrainingBoard>["board"]>) {
  if (board.length === 0) return null;
  const today = todayWeekday();
  return [...board]
    .map((slot) => {
      const forward = (slot.weekday - today + 7) % 7;
      const backward = (today - slot.weekday + 7) % 7;
      const dist = Math.min(forward, backward);
      return { id: slot.id, dist, forward, time: slot.time };
    })
    .sort((a, b) => a.dist - b.dist || a.forward - b.forward || a.time.localeCompare(b.time))[0]?.id ?? null;
}

function TrainingDays({
  board,
  muscles,
  library,
}: {
  board: NonNullable<ReturnType<typeof useTrainingBoard>["board"]>;
  muscles: ReturnType<typeof useTrainingBoard>["muscles"];
  library: ReturnType<typeof useTrainingBoard>["library"];
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const fallbackId = closestSlotId(board);
  const activeId = selectedId && board.some((slot) => slot.id === selectedId) ? selectedId : fallbackId;
  const active = board.find((slot) => slot.id === activeId) ?? null;

  useEffect(() => {
    if (!menuOpen) return;
    function onPointer(event: PointerEvent) {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  return (
    <div className="-mx-4 flex flex-col gap-4 sm:mx-0">
      <div className="flex items-center gap-2 px-4 sm:px-0">
        {board.length > 0 ? (
          <DayPillsScroller count={board.length}>
            {board.map((slot) => {
              const selected = slot.id === activeId;
              return (
                <button
                  key={slot.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setSelectedId(slot.id)}
                  className={cn(
                    "h-9 shrink-0 rounded-full px-3.5 text-sm font-medium transition-colors outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine",
                    selected ? "bg-pine text-foam" : "border border-line bg-card text-muted hover:text-ink",
                  )}
                >
                  {weekdayLabel(slot.weekday)} {slot.time}
                </button>
              );
            })}
          </DayPillsScroller>
        ) : (
          <p className="min-w-0 flex-1 text-sm text-muted">Nie ma jeszcze godzin treningów.</p>
        )}
        <div className="relative shrink-0" ref={menuRef}>
          <button
            type="button"
            aria-label="Opcje dni"
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            onClick={() => setMenuOpen((open) => !open)}
            className="grid h-9 w-9 place-items-center rounded-full text-muted outline-none hover:bg-card hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine"
          >
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden>
              <circle cx="10" cy="4.5" r="1.4" />
              <circle cx="10" cy="10" r="1.4" />
              <circle cx="10" cy="15.5" r="1.4" />
            </svg>
          </button>
          {menuOpen ? (
            <div role="menu" className="absolute right-0 z-30 mt-1 w-52 rounded-2xl border border-line bg-card p-1.5 shadow-lg">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  setAddOpen(true);
                }}
                className="block w-full rounded-xl px-3 py-2 text-left text-sm hover:bg-paper"
              >
                Dodaj dzień
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {active ? (
        <SlotSection key={active.id} slot={active} muscles={muscles} library={library} />
      ) : board.length === 0 ? (
        <Panel className="mx-4 sm:mx-0">
          <p className="text-sm text-muted">Dodaj dzień z menu po prawej, żeby ułożyć plan.</p>
        </Panel>
      ) : null}

      {addOpen ? (
        <AddHourSheet
          taken={board.map((slot) => slot.weekday)}
          onClose={() => setAddOpen(false)}
          onCreated={(slotId) => {
            setSelectedId(slotId);
            setAddOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}

function AddHourSheet({
  taken,
  onClose,
  onCreated,
}: {
  taken: number[];
  onClose: () => void;
  onCreated: (slotId: string) => void;
}) {
  const { createSlot } = useTrainingActions();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const weekday = weekdays.find((day) => !taken.includes(day.value))?.value ?? 1;

  async function onSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    try {
      const slotId = await createSlot({
        weekday: weekdayFromInput(String(data.get("weekday") ?? "")),
        time: String(data.get("time") ?? ""),
        note: String(data.get("note") ?? ""),
      });
      onCreated(slotId);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setPending(false);
    }
  }

  return (
    <FormSheet
      open
      title="Nowa godzina"
      onClose={() => {
        setError(null);
        onClose();
      }}
    >
      <form key={weekday} onSubmit={onSave} className="grid gap-3 px-4 sm:grid-cols-2 sm:px-0">
        <Field label="Dzień">
          <SelectField name="weekday" required defaultValue={String(weekday)} className="h-12 text-base">
            {weekdays.map((day) => (
              <option key={day.value} value={day.value}>
                {day.label}
              </option>
            ))}
          </SelectField>
        </Field>
        <Field label="Godzina">
          <TextField name="time" type="time" required step={60} defaultValue="18:00" className="h-12 text-base" />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Notatka">
            <TextField name="note" maxLength={280} placeholder="Opcjonalnie" className="h-12 text-base" />
          </Field>
        </div>
        {error ? <p className="text-sm text-clay sm:col-span-2">{error}</p> : null}
        <div className="grid grid-cols-2 gap-2 sm:col-span-2">
          <Button type="submit" className="h-12 w-full" disabled={pending}>
            {pending ? "Zapisywanie…" : "Dodaj"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="h-12 w-full"
            onClick={() => {
              setError(null);
              onClose();
            }}
          >
            Anuluj
          </Button>
        </div>
      </form>
    </FormSheet>
  );
}

function SlotSection({
  slot,
  muscles,
  library,
}: {
  slot: NonNullable<ReturnType<typeof useTrainingBoard>["board"]>[number];
  muscles: ReturnType<typeof useTrainingBoard>["muscles"];
  library: ReturnType<typeof useTrainingBoard>["library"];
}) {
  const { updateSlot, removeSlot, copyIntoSession, copyItemIntoSession } = useTrainingActions();
  const { add, pending: adding, error: addError } = useAddTraining(slot);
  const [editing, setEditing] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historySessionId, setHistorySessionId] = useState<string | null>(null);
  const [composer, setComposer] = useState<{ sessionId: string; token: number } | null>(null);
  const [copying, setCopying] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const plan = planSession(slot);
  const history = pastSessions(slot);

  async function onSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    try {
      await updateSlot({
        slotId: slot.id,
        weekday: weekdayFromInput(String(data.get("weekday") ?? "")),
        time: String(data.get("time") ?? ""),
        note: String(data.get("note") ?? ""),
      });
      setEditing(false);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setPending(false);
    }
  }

  async function onCopyTraining(sourceSessionId: string) {
    setCopying(sourceSessionId);
    setCopyError(null);
    try {
      let targetId = plan?.id;
      if (!targetId) {
        const created = await add();
        if (!created) {
          setCopyError("Nie udało się przygotować bieżącego treningu.");
          return;
        }
        targetId = created;
      }
      copyIntoSession({ sourceSessionId, targetSessionId: targetId, replaceExisting: true });
      setHistoryOpen(false);
      setHistorySessionId(null);
    } catch (cause) {
      setCopyError(errorText(cause));
    } finally {
      setCopying(null);
    }
  }

  async function onCopyItem(itemId: string) {
    if (!plan) return;
    setCopying(itemId);
    setCopyError(null);
    try {
      copyItemIntoSession({ itemId, targetSessionId: plan.id });
      setCopiedId(itemId);
      window.setTimeout(() => {
        setCopiedId((current) => (current === itemId ? null : current));
      }, 1200);
    } catch (cause) {
      setCopyError(errorText(cause));
    } finally {
      setCopying(null);
    }
  }

  async function onCreateSession() {
    if (plan && exerciseTotal(plan) === 0) {
      setComposer({ sessionId: plan.id, token: Date.now() });
      return;
    }
    const sessionId = await add();
    if (sessionId) setComposer({ sessionId, token: Date.now() });
  }

  return (
    <section data-training-day={slot.id} className="sm:rounded-3xl sm:border sm:border-line sm:bg-card/90 sm:p-5 sm:shadow-[0_1px_0_rgba(28,25,21,0.03)]">
      {editing ? (
        <FormSheet open title="Edytuj trening" onClose={() => setEditing(false)}>
        <form onSubmit={onSave} className="grid gap-3 px-4 sm:grid-cols-2 sm:px-0">
          <Field label="Dzień">
            <SelectField name="weekday" required defaultValue={String(slot.weekday)} className="h-12 text-base">
              {weekdays.map((day) => (
                <option key={day.value} value={day.value}>
                  {day.label}
                </option>
              ))}
            </SelectField>
          </Field>
          <Field label="Godzina">
            <TextField name="time" type="time" required step={60} defaultValue={slot.time} className="h-12 text-base" />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Notatka">
              <TextField name="note" maxLength={280} defaultValue={slot.note} placeholder="Opcjonalnie" className="h-12 text-base" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:col-span-2">
            <Button type="submit" className="h-12 w-full" disabled={pending}>
              {pending ? "Zapisywanie…" : "Zapisz"}
            </Button>
            <Button type="button" variant="ghost" className="h-12 w-full" onClick={() => setEditing(false)}>
              Anuluj
            </Button>
          </div>
        </form>
        </FormSheet>
      ) : (
        <div className="px-4 sm:px-0">
          <div className="flex h-11 items-stretch rounded-2xl border border-line bg-card">
            <button
              type="button"
              onClick={onCreateSession}
              disabled={adding}
              className="inline-flex min-w-0 flex-1 items-center gap-2 rounded-l-2xl px-3.5 text-sm font-medium text-pine-text outline-none hover:bg-moss/60 focus-visible:bg-moss/60 disabled:opacity-50"
            >
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-pine text-foam">
                <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                  <path d="M10 5v10M5 10h10" strokeLinecap="round" />
                </svg>
              </span>
              {adding ? "Zapisywanie…" : "Nowy trening"}
            </button>
            {history.length > 0 ? (
              <>
                <span className="my-2.5 w-px shrink-0 bg-line" aria-hidden />
                <button
                  type="button"
                  onClick={() => setHistoryOpen(true)}
                  className="inline-flex shrink-0 items-center gap-1.5 px-3.5 text-sm font-medium text-muted outline-none hover:bg-paper hover:text-ink focus-visible:bg-paper focus-visible:text-ink"
                >
                  <HistoryIcon />
                  Historia
                </button>
              </>
            ) : null}
            <span className="my-2.5 w-px shrink-0 bg-line" aria-hidden />
            <SlotMenu
              pending={pending}
              onEdit={() => setEditing(true)}
              onDelete={async () => {
                setPending(true);
                setError(null);
                try {
                  await removeSlot({ slotId: slot.id });
                } catch (cause) {
                  setError(errorText(cause));
                } finally {
                  setPending(false);
                }
              }}
            />
          </div>
          {slot.note ? <p className="mt-2 text-xs text-muted">{slot.note}</p> : null}
        </div>
      )}
      {error ? <p className="mt-3 px-4 text-sm text-clay sm:px-0">{error}</p> : null}
      {addError ? <p className="mt-3 px-4 text-sm text-clay sm:px-0">{addError}</p> : null}

      {plan ? (
        <div className="mt-4 sm:mt-6">
          <WorkoutPlan
            key={plan.id}
            sessionId={plan.id}
            muscles={muscles}
            library={library}
            composeToken={composer?.sessionId === plan.id ? composer.token : 0}
          />
        </div>
      ) : (
        <p className="mt-4 px-4 text-sm text-muted sm:px-0">Brak ćwiczeń. Wybierz Nowy trening, żeby ułożyć plan na tę godzinę.</p>
      )}
      <Drawer
        open={historyOpen}
        title={historySessionId ? "Edytuj trening" : "Historia"}
        onClose={() => {
          setHistoryOpen(false);
          setHistorySessionId(null);
        }}
      >
        {historySessionId ? (
          <div className="flex flex-col gap-4">
            <button
              type="button"
              className="self-start text-sm font-medium text-pine-text outline-none hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine"
              onClick={() => setHistorySessionId(null)}
            >
              ← Historia
            </button>
            <WorkoutPlan sessionId={historySessionId} muscles={muscles} library={library} />
          </div>
        ) : (
          <HistoryList
            sessions={history}
            copying={copying}
            copiedId={copiedId}
            error={copyError}
            replacesCurrent={plan ? sessionHasWork(plan) : false}
            onOpen={setHistorySessionId}
            onCopyTraining={onCopyTraining}
            onCopyItem={plan ? onCopyItem : undefined}
          />
        )}
      </Drawer>
    </section>
  );
}

function sessionHasWork(session: { blocks: { items: unknown[]; sets: string; format?: string }[]; items: unknown[] }) {
  if (session.blocks.length > 0) {
    return session.blocks.some((block) => block.items.length > 0 || block.sets.trim() !== "" || Boolean(block.format));
  }
  return session.items.length > 0;
}

function HistoryList({
  sessions,
  copying,
  copiedId,
  error,
  replacesCurrent,
  onOpen,
  onCopyTraining,
  onCopyItem,
}: {
  sessions: ReturnType<typeof pastSessions>;
  copying: string | null;
  copiedId: string | null;
  error: string | null;
  replacesCurrent: boolean;
  onOpen: (sessionId: string) => void;
  onCopyTraining: (sessionId: string) => void;
  onCopyItem?: (itemId: string) => void;
}) {
  const [confirmId, setConfirmId] = useState<string | null>(null);
  if (sessions.length === 0) {
    return <p className="text-sm text-muted">Brak starszych treningów.</p>;
  }
  return (
    <div className="flex flex-col gap-4 pb-2">
      {error ? <p className="text-sm text-clay">{error}</p> : null}
      {sessions.map((session) => {
        const groups = (session.blocks.length > 0 ? session.blocks : [{ id: session.id, sets: "", format: undefined, workSec: undefined, restSec: undefined, prepareSec: undefined, items: session.items }]).filter(
          (group) => group.items.length > 0 || group.sets.trim() !== "" || Boolean(group.format),
        );
        const empty = groups.every((group) => group.items.length === 0);
        const busy = copying !== null;
        const confirming = confirmId === session.id;
        const tied = groups.length > 1;
        return (
          <article key={session.id} className="overflow-hidden rounded-2xl border border-line bg-card">
            <div className="flex items-center justify-between gap-2 px-4 py-3">
              <div className="min-w-0">
                <p className="text-sm font-medium">{formatDate(session.trainedAt)}</p>
                {session.note ? <p className="mt-0.5 truncate text-xs text-muted">{session.note}</p> : null}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpen(session.id)}
                  className="text-xs font-medium text-pine-text outline-none hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine"
                >
                  Edytuj
                </button>
                {confirming ? null : (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={busy || empty}
                    title={replacesCurrent ? "Zastąp bieżący trening tą historią" : "Skopiuj serie i ćwiczenia do bieżącego treningu"}
                    onClick={() => {
                      if (replacesCurrent) {
                        setConfirmId(session.id);
                        return;
                      }
                      onCopyTraining(session.id);
                    }}
                  >
                    {copying === session.id ? "Kopiowanie…" : "Kopiuj trening"}
                  </Button>
                )}
              </div>
            </div>
            {confirming ? (
              <div className="mx-4 mb-3 flex items-center justify-between gap-2 rounded-xl bg-clay-soft px-3 py-2">
                <p className="text-sm text-clay">Zastąpi bieżący trening.</p>
                <div className="flex shrink-0 gap-1">
                  <Button type="button" size="sm" disabled={busy} onClick={() => onCopyTraining(session.id)}>
                    {copying === session.id ? "Kopiowanie…" : "Zastąp"}
                  </Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmId(null)}>
                    Anuluj
                  </Button>
                </div>
              </div>
            ) : null}
            {groups.length === 0 ? (
              <p className="px-4 pb-4 text-sm text-muted">Brak ćwiczeń.</p>
            ) : (
              <div className={cn("bg-gold-soft/80", tied && "divide-y divide-line/80")}>
                {groups.map((group) => {
                  const timing = blockTiming(group.format, group);
                  return (
                  <div key={group.id} className="px-4 py-3">
                    {group.sets || group.format ? (
                      <p className="text-xs font-medium uppercase tracking-[0.14em] text-gold">
                        {group.sets ? `${group.sets} ` : ""}
                        {blockKindLabel(group.sets, group.format)}
                        {timing ? <span className="normal-case tracking-normal"> · {timing}</span> : null}
                      </p>
                    ) : null}
                    <div className={group.sets || group.format ? "mt-2" : undefined}>
                      {group.items.map((item, index) => (
                        <div key={item.id} className="flex items-center gap-2 border-t border-line/70 py-1.5 first:border-t-0 first:pt-0">
                          <button
                            type="button"
                            onClick={() => onOpen(session.id)}
                            className="flex min-w-0 flex-1 items-center gap-3 py-0.5 text-left text-sm outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine"
                          >
                            <span className="w-4 shrink-0 text-muted">{index + 1}</span>
                            <span className="min-w-0 truncate">{item.name}</span>
                          </button>
                          {onCopyItem ? (
                            <button
                              type="button"
                              aria-label={`Kopiuj ${item.name}`}
                              title="Dopisz na koniec bieżącego treningu"
                              disabled={busy}
                              onClick={() => onCopyItem(item.id)}
                              className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-pine-text outline-none hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine disabled:opacity-50"
                            >
                              {copiedId === item.id ? <CheckIcon /> : <CopyIcon />}
                            </button>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}

function HistoryIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
      <path d="M4.2 8.2A6.5 6.5 0 1 1 3.5 10" strokeLinecap="round" />
      <path d="M3.5 4.8V8.2h3.3M10 7v3.2l2.2 1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
      <rect x="7" y="7" width="9" height="9" rx="1.5" />
      <path d="M13 7V5.5A1.5 1.5 0 0 0 11.5 4h-6A1.5 1.5 0 0 0 4 5.5v6A1.5 1.5 0 0 0 5.5 13H7" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M4.5 10.5 8 14l7.5-8" />
    </svg>
  );
}

function SlotMenu({
  pending,
  onEdit,
  onDelete,
}: {
  pending: boolean;
  onEdit: () => void;
  onDelete: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (!menuRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setConfirm(false);
      }
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        setConfirm(false);
      }
    }
    const timer = window.setTimeout(() => {
      document.addEventListener("pointerdown", onPointer);
    }, 0);
    document.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="relative shrink-0" ref={menuRef}>
      <button
        type="button"
        aria-label="Więcej"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => {
          setConfirm(false);
          setOpen((value) => !value);
        }}
        className="grid h-full w-11 place-items-center rounded-r-2xl text-muted outline-none hover:bg-paper hover:text-ink focus-visible:bg-paper focus-visible:text-ink"
      >
        <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden>
          <circle cx="10" cy="4.5" r="1.4" />
          <circle cx="10" cy="10" r="1.4" />
          <circle cx="10" cy="15.5" r="1.4" />
        </svg>
      </button>
      {open ? (
        <div role="menu" className="absolute right-0 top-full z-50 mt-1.5 w-52 rounded-2xl border border-line bg-card p-1.5 shadow-[0_8px_30px_rgba(28,25,21,0.12)]">
          {confirm ? (
            <div className="px-2 py-1.5">
              <p className="text-sm text-clay">Usunie tę godzinę i jej ćwiczenia.</p>
              <div className="mt-2 flex gap-1">
                <Button
                  variant="danger"
                  size="sm"
                  disabled={pending}
                  onClick={() => {
                    void onDelete();
                  }}
                >
                  Potwierdź
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setConfirm(false);
                    setOpen(false);
                  }}
                >
                  Anuluj
                </Button>
              </div>
            </div>
          ) : (
            <>
              <button
                type="button"
                role="menuitem"
                className="block w-full rounded-xl px-3 py-2.5 text-left text-sm hover:bg-paper"
                onClick={() => {
                  setOpen(false);
                  onEdit();
                }}
              >
                Edytuj trening
              </button>
              <button
                type="button"
                role="menuitem"
                className="block w-full rounded-xl px-3 py-2.5 text-left text-sm text-clay hover:bg-clay-soft"
                onClick={() => setConfirm(true)}
              >
                Usuń trening
              </button>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
