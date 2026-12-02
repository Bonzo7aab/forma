"use client";

import { FormEvent, useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import { closestCenter, DndContext, DragOverlay, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from "@dnd-kit/core";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import type { Id } from "@convex/_generated/dataModel";
import { api } from "@convex/_generated/api";
import { InfoTip } from "@/components/info-tip";
import { IntervalTimer } from "@/components/interval-timer";
import { useRegisterTimer } from "@/components/timer-nav";
import { Button, FormSheet, Loader, SelectField, TextField } from "@/components/ui";
import { cn } from "@/lib/cn";
import { dateInputToUtc, errorText } from "@/lib/format";
import { timerTitle, timingDetail, type Timing } from "@/lib/interval";

export const weekdays = [
  { value: 1, label: "Poniedziałek" },
  { value: 2, label: "Wtorek" },
  { value: 3, label: "Środa" },
  { value: 4, label: "Czwartek" },
  { value: 5, label: "Piątek" },
  { value: 6, label: "Sobota" },
  { value: 7, label: "Niedziela" },
] as const;

type Weekday = (typeof weekdays)[number]["value"];
type Muscle = FunctionReturnType<typeof api.exampleExercises.muscles>[number];
type Example = FunctionReturnType<typeof api.exampleExercises.list>[number];
type Slot = FunctionReturnType<typeof api.trainings.board>[number];
type SessionSummary = Slot["sessions"][number];
type Detail = NonNullable<FunctionReturnType<typeof api.trainings.sessionDetail>>;
type Block = Detail["blocks"][number];
type Item = Block["items"][number];

export function weekdayFromInput(value: string): Weekday {
  const match = weekdays.find((day) => String(day.value) === value);
  if (!match) {
    throw new Error("Wybierz dzień tygodnia.");
  }
  return match.value;
}

export function weekdayLabel(value: Weekday) {
  return weekdays.find((day) => day.value === value)?.label ?? "";
}

function shortMuscle(id: string, label: string) {
  const short: Record<string, string> = {
    klatka: "Klatka",
    przedramiona: "Przedr.",
    czworoglowe: "Uda prz.",
    dwuglowe: "Uda tył",
    caleCialo: "Całe",
  };
  return short[id] ?? label;
}

function muscleFromInput(muscles: Muscle[], value: string) {
  const match = muscles.find((muscle) => muscle.id === value);
  if (!match) {
    throw new Error("Wybierz partię mięśniową.");
  }
  return match.id;
}

export function exerciseTotal(session: SessionSummary) {
  if (session.blocks.length > 0) {
    return session.blocks.reduce((sum, block) => sum + block.items.length, 0);
  }
  return session.items.length;
}

export const seriesKinds = [
  { id: "seria", label: "seria", detail: "" },
  { id: "EMOM", label: "EMOM", detail: "co 1 min" },
  { id: "AMRAP", label: "AMRAP", detail: "min" },
  { id: "Tabata", label: "Tabata", detail: "20s praca, 10s przerwa" },
  { id: "For Time", label: "For Time", detail: "jak najszybciej" },
  { id: "Obwód", label: "Obwód", detail: "40s praca, 20s przerwa" },
  { id: "E2MOM", label: "E2MOM", detail: "co 2 min" },
  { id: "Chipper", label: "Chipper", detail: "jedna runda, od góry" },
] as const;

export function blockKindLabel(sets: string, format?: string) {
  if (format && format !== "seria") return format;
  return setsWord(sets);
}

export function blockTiming(format?: string, timing?: Partial<Timing>) {
  const preset = seriesKinds.find((kind) => kind.id === format)?.detail ?? "";
  return timingDetail(format, timing, preset);
}

export function setsWord(sets: string) {
  const count = Number(sets);
  if (!Number.isInteger(count) || count < 1 || String(count) !== sets.trim()) return "serie";
  if (count === 1) return "seria";
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "serie";
  return "serii";
}

export function planSession(slot: Slot) {
  return orderedSessions(slot)[0];
}

export function pastSessions(slot: Slot) {
  return orderedSessions(slot).slice(1);
}

function nextDateForWeekday(weekday: Weekday) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const jsDay = weekday === 7 ? 0 : weekday;
  const delta = (jsDay - today.getDay() + 7) % 7;
  const next = new Date(today);
  next.setDate(today.getDate() + delta);
  const month = String(next.getMonth() + 1).padStart(2, "0");
  const day = String(next.getDate()).padStart(2, "0");
  return `${next.getFullYear()}-${month}-${day}`;
}

function addWeeks(isoDate: string, weeks: number) {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(year, (month ?? 1) - 1, day);
  date.setDate(date.getDate() + weeks * 7);
  const nextMonth = String(date.getMonth() + 1).padStart(2, "0");
  const nextDay = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${nextMonth}-${nextDay}`;
}

function nextFreeTrainingDate(weekday: Weekday, taken: number[]) {
  const start = nextDateForWeekday(weekday);
  const used = new Set(taken);
  for (let week = 0; week < 60; week += 1) {
    const utc = dateInputToUtc(addWeeks(start, week));
    if (!used.has(utc)) return utc;
  }
  throw new Error("Brak wolnego terminu w najbliższym roku.");
}

export function orderedSessions(slot: Slot) {
  return [...slot.sessions].sort((a, b) => b.trainedAt - a.trainedAt);
}

export function useTrainingBoard() {
  const viewer = useQuery(api.currentUser.viewer);
  const ensureBlocks = useMutation(api.trainings.ensureBlocks);
  const board = useQuery(api.trainings.board, viewer ? {} : "skip");
  const muscles = useQuery(api.exampleExercises.muscles, viewer ? {} : "skip");
  const library = useQuery(api.exampleExercises.list, viewer ? {} : "skip");
  const [migrated, setMigrated] = useState(false);

  useEffect(() => {
    if (!viewer) return;
    let cancelled = false;
    let timer = 0;
    const run = () => {
      ensureBlocks({})
        .then(() => {
          if (!cancelled) setMigrated(true);
        })
        .catch(() => {
          if (!cancelled) timer = window.setTimeout(run, 1000);
        });
    };
    run();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [viewer, ensureBlocks]);

  return {
    board,
    muscles: muscles ?? [],
    library: library ?? [],
    ready: viewer !== undefined && board !== undefined && muscles !== undefined && library !== undefined && migrated,
  };
}

export function useAddTraining(slot: Pick<Slot, "id" | "weekday" | "sessions">) {
  const createSession = useMutation(api.trainings.createSession);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add() {
    setPending(true);
    setError(null);
    try {
      return await createSession({
        slotId: slot.id,
        trainedAt: nextFreeTrainingDate(
          slot.weekday,
          slot.sessions.map((session) => session.trainedAt),
        ),
        note: "",
      });
    } catch (cause) {
      setError(errorText(cause));
      return null;
    } finally {
      setPending(false);
    }
  }

  return { add, pending, error };
}

export function WorkoutPlan({
  sessionId,
  muscles,
  library,
  composeToken = 0,
  onHistory,
}: {
  sessionId: Id<"trainingSessions">;
  muscles: Muscle[];
  library: Example[];
  composeToken?: number;
  onHistory?: () => void;
}) {
  const detail = useQuery(api.trainings.sessionDetail, { sessionId });
  const [composer, setComposer] = useState<Id<"trainingBlocks"> | null>(null);
  const openedToken = useRef(0);

  useEffect(() => {
    if (!composeToken || composeToken === openedToken.current || !detail?.blocks[0]) return;
    openedToken.current = composeToken;
    setComposer(detail.blocks[0].id);
  }, [composeToken, detail]);

  if (detail === undefined) {
    return <Loader label="Ładowanie planu" />;
  }
  if (detail === null) {
    return <p className="text-sm text-muted">Nie znaleziono tego treningu.</p>;
  }

  const blank = detail.blocks.every((block) => block.items.length === 0);
  const firstBlock = detail.blocks[0];

  if (blank) {
    return (
      <div className="px-4 sm:px-0">
        <p className="text-sm text-muted">Nowy trening</p>
        {firstBlock && composer === firstBlock.id ? (
          <AddExercise
            sessionId={sessionId}
            blockId={firstBlock.id}
            muscles={muscles}
            library={library}
            onClose={() => setComposer(null)}
          />
        ) : firstBlock ? null : (
          <p className="mt-3 text-sm text-muted">Przygotowuję ćwiczenia.</p>
        )}
        {firstBlock ? (
          <PlanActions composing={composer === firstBlock.id} onAdd={() => setComposer(firstBlock.id)} onHistory={onHistory} />
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col gap-3 sm:gap-4">
      {detail.blocks.map((block, index) => (
        <ExercisePackage
          key={block.id}
          sessionId={sessionId}
          block={block}
          timerLabel={timerMenuLabel(block, index, detail.blocks)}
          timerOrder={index}
          canRemove={detail.blocks.length > 1}
          muscles={muscles}
          library={library}
          composing={composer === block.id}
          onCompose={() => setComposer(block.id)}
          onStop={() => setComposer(null)}
          onHistory={index === detail.blocks.length - 1 ? onHistory : undefined}
          onAddBlock={index === detail.blocks.length - 1 ? true : undefined}
        />
      ))}
    </div>
  );
}

function ExercisePackage({
  sessionId,
  block,
  timerLabel,
  timerOrder,
  canRemove,
  muscles,
  library,
  composing,
  onCompose,
  onStop,
  onHistory,
  onAddBlock,
}: {
  sessionId: Id<"trainingSessions">;
  block: Block;
  timerLabel: string;
  timerOrder: number;
  canRemove: boolean;
  muscles: Muscle[];
  library: Example[];
  composing: boolean;
  onCompose: () => void;
  onStop: () => void;
  onHistory?: () => void;
  onAddBlock?: boolean;
}) {
  const setBlockSets = useMutation(api.trainings.setBlockSets);
  const setBlockTiming = useMutation(api.trainings.setBlockTiming);
  const removeBlock = useMutation(api.trainings.removeBlock);
  const createBlock = useMutation(api.trainings.createBlock);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [adding, setAdding] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [timerOpen, setTimerOpen] = useState(false);
  const openTimer = useCallback(() => setTimerOpen(true), []);
  useRegisterTimer(block.id, timerLabel, timerOrder, openTimer);

  async function onSetsBlur(value: string) {
    if (value === block.sets) return;
    setError(null);
    try {
      await setBlockSets({ blockId: block.id, sets: value });
    } catch (cause) {
      setError(errorText(cause));
    }
  }

  const timingLine = blockTiming(block.format, block);

  return (
    <section className="bg-gold-soft/70 p-4 sm:rounded-2xl">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1.5">
          <input
            key={block.sets}
            defaultValue={block.sets}
            maxLength={24}
            placeholder={block.format ? "" : "4"}
            inputMode="numeric"
            aria-label="Serie"
            onBlur={(event) => onSetsBlur(event.target.value)}
            className="h-9 w-12 rounded-lg border border-line bg-card text-center text-base font-semibold text-ink outline-none focus:border-pine"
          />
          <span className="text-sm font-medium text-muted">{blockKindLabel(block.sets, block.format)}</span>
        </label>
        {onAddBlock ? (
          <AddSeriesMenu
            pending={adding}
            onAdd={async (format) => {
              setAdding(true);
              setError(null);
              try {
                await createBlock({ sessionId, ...(format ? { format } : {}) });
              } catch (cause) {
                setError(errorText(cause));
              } finally {
                setAdding(false);
              }
            }}
          />
        ) : null}
        {canRemove ? (
          <div className="ml-auto">
          <QuietMenu label="Opcje serii" onClose={() => setConfirm(false)}>
            {confirm ? (
              <div className="px-2 py-1.5">
                <p className="text-sm text-clay">Usunąć tę serię i jej ćwiczenia?</p>
                <div className="mt-2 flex gap-1">
                  <Button
                    variant="danger"
                    size="sm"
                    disabled={pending}
                    onClick={async () => {
                      setPending(true);
                      setError(null);
                      try {
                        await removeBlock({ blockId: block.id });
                      } catch (cause) {
                        setError(errorText(cause));
                        setPending(false);
                      }
                    }}
                  >
                    Potwierdź
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setConfirm(false)}>
                    Anuluj
                  </Button>
                </div>
              </div>
            ) : (
              <MenuButton tone="danger" keep onClick={() => setConfirm(true)}>
                Usuń serię
              </MenuButton>
            )}
          </QuietMenu>
          </div>
        ) : null}
      </div>
      {timingLine ? <p className="mt-1 text-xs text-muted">{timingLine}</p> : null}
      {block.items.length === 0 && !composing ? (
        <p className="mt-4 text-sm text-muted">Dodaj pierwsze ćwiczenie.</p>
      ) : block.items.length > 0 ? (
        <ExerciseList items={block.items} muscles={muscles} library={library} />
      ) : null}
      {composing ? <AddExercise sessionId={sessionId} blockId={block.id} muscles={muscles} library={library} onClose={onStop} /> : null}
      <PlanActions composing={composing} onAdd={onCompose} onHistory={onHistory} />
      {error ? <p className="mt-3 text-sm text-clay">{error}</p> : null}
      <IntervalTimer
        open={timerOpen}
        format={block.format}
        sets={block.sets}
        workSec={block.workSec}
        restSec={block.restSec}
        prepareSec={block.prepareSec}
        exercises={block.items.map((item) => item.name)}
        descriptions={block.items.map((item) => exerciseDescription(item, library))}
        onClose={() => setTimerOpen(false)}
        onSave={async (value) => {
          await setBlockTiming({
            blockId: block.id,
            sets: value.sets ?? block.sets,
            format: value.format,
            workSec: value.workSec,
            restSec: value.restSec,
            prepareSec: value.prepareSec,
          });
        }}
      />
    </section>
  );
}

function timerMenuLabel(block: Block, index: number, blocks: Block[]) {
  const title = timerTitle(block.format);
  const same = blocks.filter((item) => timerTitle(item.format) === title).length;
  return same > 1 ? `${title} ${index + 1}` : title;
}

function AddSeriesMenu({
  pending,
  onAdd,
}: {
  pending: boolean;
  onAdd: (format?: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const tapTimer = useRef<number | null>(null);

  function close() {
    setOpen(false);
  }

  function clearTap() {
    if (tapTimer.current === null) return;
    window.clearTimeout(tapTimer.current);
    tapTimer.current = null;
  }

  useEffect(() => {
    const timer = tapTimer;
    const menu = menuRef;
    function cancel() {
      if (timer.current === null) return;
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    function onPointer(event: PointerEvent) {
      if (menu.current?.contains(event.target as Node)) return;
      cancel();
      setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      cancel();
      setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
      cancel();
    };
  }, []);

  function onPlusClick() {
    if (pending) return;
    if (open) {
      clearTap();
      close();
      return;
    }
    if (tapTimer.current !== null) {
      clearTap();
      void onAdd(undefined);
      return;
    }
    tapTimer.current = window.setTimeout(() => {
      tapTimer.current = null;
      setOpen(true);
    }, 280);
  }

  function pick(id: string) {
    if (pending) return;
    clearTap();
    close();
    void onAdd(id === "seria" ? undefined : id);
  }

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        aria-label="Dodaj serię. Dwukrotne stuknięcie dodaje serię."
        title="Dwukrotne stuknięcie dodaje serię"
        aria-expanded={open}
        aria-haspopup="menu"
        disabled={pending}
        onClick={onPlusClick}
        className="grid h-9 w-9 place-items-center rounded-full text-pine outline-none hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine disabled:opacity-50"
      >
        <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
          <path d="M10 4v12M4 10h12" />
        </svg>
      </button>
      {open ? (
        <div role="menu" className="absolute left-0 top-full z-30 mt-1 w-56 rounded-2xl border border-line bg-card p-1.5 shadow-lg">
          {seriesKinds.map((kind) => (
            <div key={kind.id}>
              <button
                type="button"
                role="menuitem"
                onClick={() => pick(kind.id)}
                className="block w-full rounded-xl px-3 py-2 text-left text-sm hover:bg-paper"
              >
                <span>{kind.label}</span>
                {kind.detail ? <span className="mt-0.5 block text-xs text-muted">{kind.detail}</span> : null}
              </button>
              {kind.id === "seria" ? <div className="my-1 border-t border-line" /> : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function PlanActions({
  composing,
  onAdd,
  onHistory,
}: {
  composing: boolean;
  onAdd: () => void;
  onHistory?: () => void;
}) {
  if (composing && !onHistory) return null;
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
      {composing ? null : (
        <Button type="button" variant="secondary" size="sm" onClick={onAdd}>
          Dodaj ćwiczenie
        </Button>
      )}
      {onHistory ? (
        <Button type="button" size="sm" className="ml-auto" onClick={onHistory}>
          Historia
        </Button>
      ) : null}
    </div>
  );
}

function AddExercise({
  sessionId,
  blockId,
  muscles,
  library,
  onClose,
}: {
  sessionId: Id<"trainingSessions">;
  blockId: Id<"trainingBlocks">;
  muscles: Muscle[];
  library: Example[];
  onClose: () => void;
}) {
  const createItem = useMutation(api.trainings.createItem);
  const [name, setName] = useState("");
  const [reps, setReps] = useState("");
  const [muscle, setMuscle] = useState<Muscle["id"] | "">(muscles[0]?.id ?? "");
  const [highlight, setHighlight] = useState(-1);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const saving = useRef(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const query = name.trim().toLocaleLowerCase("pl");
  const matches = query.length < 2
    ? []
    : library.filter((exercise) => exercise.name.toLocaleLowerCase("pl").includes(query)).slice(0, 6);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => nameRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, []);

  function nextEntry(nextMuscle: Muscle["id"] | "") {
    setName("");
    setReps("");
    setMuscle(nextMuscle || muscles[0]?.id || "");
    setHighlight(-1);
    setError(null);
    window.requestAnimationFrame(() => nameRef.current?.focus());
  }

  async function saveEntry(entryName: string, entryMuscle: string) {
    const trimmed = entryName.trim();
    if (!trimmed) {
      onClose();
      return;
    }
    if (saving.current) return;
    saving.current = true;
    setPending(true);
    setError(null);
    try {
      await createItem({
        sessionId,
        blockId,
        name: trimmed,
        muscle: muscleFromInput(muscles, entryMuscle),
        sets: "",
        reps,
        note: "",
      });
      nextEntry(entryMuscle as Muscle["id"]);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  function commit() {
    if (pending) return;
    const chosen = highlight >= 0 ? matches[highlight] : undefined;
    if (chosen) {
      void saveEntry(chosen.name, chosen.muscle);
      return;
    }
    void saveEntry(name, muscle);
  }

  function onFormKeyDown(event: ReactKeyboardEvent<HTMLFormElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key === "Enter" && (event.target as HTMLElement).tagName !== "SELECT") {
      event.preventDefault();
      commit();
      return;
    }
    if (event.target !== nameRef.current || matches.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlight((current) => Math.min(matches.length - 1, current + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlight((current) => Math.max(-1, current - 1));
    }
  }

  return (
    <form onSubmit={(event) => event.preventDefault()} onKeyDown={onFormKeyDown} className="relative mt-3">
      <div className="flex h-10 items-center rounded-xl border border-line bg-card focus-within:border-pine">
        <input
          ref={nameRef}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setHighlight(-1);
          }}
          placeholder="Ćwiczenie"
          aria-label="Nazwa ćwiczenia"
          aria-autocomplete="list"
          aria-expanded={matches.length > 0}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={80}
          disabled={pending}
          className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm text-ink outline-none placeholder:text-muted/70"
        />
        <span className="h-4 w-px shrink-0 bg-line" aria-hidden />
        <input
          value={reps}
          onChange={(event) => setReps(event.target.value)}
          placeholder="powt."
          aria-label="Powtórzenia"
          maxLength={40}
          disabled={pending}
          className="h-full w-16 shrink-0 bg-transparent px-2 text-center text-sm text-ink outline-none placeholder:text-muted/70"
        />
        <span className="h-4 w-px shrink-0 bg-line" aria-hidden />
        <select
          value={muscle}
          onChange={(event) => setMuscle(event.target.value as Muscle["id"])}
          aria-label="Partia"
          title={muscles.find((item) => item.id === muscle)?.label}
          disabled={pending || muscles.length === 0}
          className="h-full w-[6.5rem] shrink-0 bg-transparent px-2 text-sm text-ink outline-none"
        >
          {muscles.map((item) => (
            <option key={item.id} value={item.id}>
              {shortMuscle(item.id, item.label)}
            </option>
          ))}
        </select>
        <button
          type="button"
          aria-label="Zamknij"
          onClick={onClose}
          className="mr-1 grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted outline-none hover:bg-paper hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine"
        >
          <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
            <path d="M5 5l10 10M15 5L5 15" />
          </svg>
        </button>
      </div>
      {matches.length > 0 ? (
        <ul role="listbox" aria-label="Propozycje z biblioteki" className="absolute z-30 mt-1 max-h-52 w-full overflow-auto rounded-xl border border-line bg-card py-1 shadow-lg">
          {matches.map((exercise, index) => (
            <li key={exercise.id} role="option" aria-selected={index === highlight}>
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setHighlight(index)}
                onClick={() => void saveEntry(exercise.name, exercise.muscle)}
                className={cn(
                  "flex w-full items-baseline justify-between gap-3 px-3 py-1.5 text-left text-sm",
                  index === highlight ? "bg-moss" : "hover:bg-paper",
                )}
              >
                <span className="truncate">{exercise.name}</span>
                <span className="shrink-0 text-xs text-muted">{muscles.find((item) => item.id === exercise.muscle)?.label}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {error ? <p className="mt-2 text-sm text-clay">{error}</p> : null}
    </form>
  );
}

function sameExerciseSet(left: Item[], right: Item[]) {
  if (left.length !== right.length) return false;
  const ids = new Set(left.map((item) => item.id));
  return right.every((item) => ids.has(item.id));
}

function sameExerciseOrder(left: Item[], right: Item[]) {
  return left.every((item, index) => item.id === right[index]?.id);
}

function GripIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden>
      <circle cx="7" cy="6" r="1.2" />
      <circle cx="13" cy="6" r="1.2" />
      <circle cx="7" cy="10" r="1.2" />
      <circle cx="13" cy="10" r="1.2" />
      <circle cx="7" cy="14" r="1.2" />
      <circle cx="13" cy="14" r="1.2" />
    </svg>
  );
}

function exerciseDescription(item: Item, library: Example[]) {
  const linked = item.exampleExerciseId ? library.find((exercise) => exercise.id === item.exampleExerciseId) : undefined;
  const named = library.find((exercise) => exercise.name.trim().toLocaleLowerCase("pl") === item.name.trim().toLocaleLowerCase("pl"));
  return (linked?.description || named?.description || "").trim();
}

function ExerciseLabel({ item, description }: { item: Item; description: string }) {
  return (
    <div className="min-w-0 flex-1 touch-manipulation">
      <div className="flex min-w-0 items-center gap-1">
        <p className="min-w-0 truncate font-medium tracking-tight">{item.name}</p>
        <InfoTip label={`Co to jest: ${item.name}`} text={description} className="text-muted" />
      </div>
      {item.reps ? <p className="mt-0.5 text-sm text-muted">{item.reps}</p> : null}
    </div>
  );
}

function ExerciseList({ items, muscles, library }: { items: Item[]; muscles: Muscle[]; library: Example[] }) {
  const reorderItem = useMutation(api.trainings.reorderItem);
  const [pendingOrder, setPendingOrder] = useState<Item[] | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const order = pendingOrder && sameExerciseSet(pendingOrder, items) && !sameExerciseOrder(pendingOrder, items) ? pendingOrder : items;
  const active = order.find((item) => item.id === activeId) ?? null;

  function onDragStart(event: DragStartEvent) {
    setActiveId(String(event.active.id));
  }

  async function onDragEnd(event: DragEndEvent) {
    const { active: dragged, over } = event;
    setActiveId(null);
    if (!over || dragged.id === over.id) return;
    const from = order.findIndex((item) => item.id === dragged.id);
    const to = order.findIndex((item) => item.id === over.id);
    if (from < 0 || to < 0 || from === to) return;
    const next = arrayMove(order, from, to);
    setPendingOrder(next);
    try {
      await reorderItem({ itemId: dragged.id as Id<"trainingItems">, toIndex: to });
    } catch (cause) {
      setPendingOrder(null);
      setError(errorText(cause));
    }
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[restrictToVerticalAxis]}
      onDragStart={onDragStart}
      onDragCancel={() => setActiveId(null)}
      onDragEnd={(event) => void onDragEnd(event)}
    >
      <SortableContext items={order.map((item) => item.id)} strategy={verticalListSortingStrategy}>
        <ol className="mt-2">
          {order.map((item, itemIndex) => (
            <WorkoutItem key={item.id} item={item} index={itemIndex} muscles={muscles} description={exerciseDescription(item, library)} />
          ))}
        </ol>
      </SortableContext>
      <DragOverlay dropAnimation={{ duration: 180, easing: "ease" }}>
        {active ? (
          <div className="flex items-center gap-1 rounded-xl bg-card px-1 py-2 shadow-[0_8px_24px_rgba(28,25,21,0.16)]">
            <GripIcon />
            <span className="w-5 shrink-0 text-sm tabular-nums text-muted">{order.findIndex((item) => item.id === active.id) + 1}</span>
            <ExerciseLabel item={active} description={exerciseDescription(active, library)} />
          </div>
        ) : null}
      </DragOverlay>
      {error ? <p className="mt-2 text-sm text-clay">{error}</p> : null}
    </DndContext>
  );
}

function WorkoutItem({ item, index, muscles, description }: { item: Item; index: number; muscles: Muscle[]; description: string }) {
  const updateItem = useMutation(api.trainings.updateItem);
  const removeItem = useMutation(api.trainings.removeItem);
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: item.id });
  const [editing, setEditing] = useState(false);
  const [showPart, setShowPart] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const lastTap = useRef(0);
  const armed = useRef(false);
  const deleteRef = useRef<HTMLDivElement>(null);

  async function onSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    try {
      await updateItem({
        itemId: item.id,
        name: String(data.get("name") ?? ""),
        muscle: muscleFromInput(muscles, String(data.get("muscle") ?? "")),
        sets: "",
        reps: String(data.get("reps") ?? ""),
        note: "",
      });
      setEditing(false);
      setShowPart(false);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setPending(false);
    }
  }

  function disarm() {
    armed.current = false;
    setConfirm(false);
  }

  useEffect(() => {
    if (!confirm) return;
    function onPointer(event: PointerEvent) {
      if (deleteRef.current?.contains(event.target as Node)) return;
      disarm();
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") disarm();
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [confirm]);

  function onExerciseClick(event: ReactMouseEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest("button")) return;
    const now = performance.now();
    if (now - lastTap.current < 500) {
      lastTap.current = 0;
      disarm();
      setShowPart(false);
      setEditing(true);
      return;
    }
    lastTap.current = now;
  }

  async function onDeleteClick() {
    if (pending) return;
    if (!armed.current) {
      armed.current = true;
      setConfirm(true);
      return;
    }
    armed.current = false;
    setConfirm(false);
    setPending(true);
    setError(null);
    try {
      await removeItem({ itemId: item.id });
    } catch (cause) {
      setError(errorText(cause));
      setPending(false);
    }
  }

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("py-2.5", isDragging && "relative z-10 opacity-40")}
    >
      {editing ? (
        <FormSheet
          open
          title="Edytuj ćwiczenie"
          onClose={() => {
            setShowPart(false);
            setEditing(false);
          }}
        >
        <form onSubmit={onSave} className="flex flex-col gap-3">
          <TextField name="name" required minLength={2} maxLength={80} defaultValue={item.name} aria-label="Nazwa" autoComplete="off" className="h-12 text-base" />
          <div className="flex items-center gap-2">
            <TextField name="reps" maxLength={40} defaultValue={item.reps} aria-label="Powtórzenia" placeholder="Powtórzenia" className="h-12 min-w-0 flex-1 text-base" />
            <label className="flex shrink-0 items-center gap-1.5 text-xs text-muted">
              <input
                type="checkbox"
                checked={showPart}
                onChange={(event) => setShowPart(event.target.checked)}
                aria-label="Partia"
                className="size-4 accent-pine"
              />
              Partia
            </label>
          </div>
          {showPart ? (
            <SelectField name="muscle" required defaultValue={item.muscle} aria-label="Partia" className="h-12 text-base">
              {muscles.map((muscle) => (
                <option key={muscle.id} value={muscle.id}>
                  {muscle.label}
                </option>
              ))}
            </SelectField>
          ) : (
            <input type="hidden" name="muscle" value={item.muscle} />
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" disabled={pending}>
              Zapisz
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setShowPart(false);
                setEditing(false);
              }}
            >
              Anuluj
            </Button>
          </div>
        </form>
        </FormSheet>
      ) : (
        <div className="flex touch-manipulation items-center gap-1" onClick={onExerciseClick} onDoubleClick={onExerciseClick}>
          <button
            type="button"
            ref={setActivatorNodeRef}
            aria-label="Przeciągnij"
            className="grid h-8 w-6 shrink-0 cursor-grab touch-none place-items-center rounded-full text-muted outline-none hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine active:cursor-grabbing"
            {...attributes}
            {...listeners}
          >
            <GripIcon />
          </button>
          <span className="w-5 shrink-0 text-sm tabular-nums text-muted">{index + 1}</span>
          <ExerciseLabel item={item} description={description} />
          <div ref={deleteRef} className="flex shrink-0 items-center gap-1.5">
            {confirm ? <span className="text-sm text-clay">Usunąć?</span> : null}
            <button
              type="button"
              aria-label={confirm ? "Potwierdź usunięcie" : "Usuń"}
              disabled={pending}
              onClick={() => void onDeleteClick()}
              className={cn(
                "grid h-8 w-8 place-items-center rounded-full outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine disabled:opacity-50",
                confirm ? "text-clay hover:bg-clay-soft" : "text-muted hover:bg-card hover:text-clay",
              )}
            >
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
                <path d="M5 5l10 10M15 5 5 15" />
              </svg>
            </button>
          </div>
        </div>
      )}
      {error ? <p className="mt-2 text-sm text-clay">{error}</p> : null}
    </li>
  );
}

function QuietMenu({
  label,
  children,
  onClose,
}: {
  label: string;
  children: ReactNode;
  onClose?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  function close() {
    setOpen(false);
    onClose?.();
  }

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (!menuRef.current?.contains(event.target as Node)) close();
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="relative shrink-0" ref={menuRef}>
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => (open ? close() : setOpen(true))}
        className="grid h-8 w-8 place-items-center rounded-full text-muted outline-none hover:bg-paper hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine"
      >
        <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden>
          <circle cx="10" cy="4.5" r="1.4" />
          <circle cx="10" cy="10" r="1.4" />
          <circle cx="10" cy="15.5" r="1.4" />
        </svg>
      </button>
      {open ? (
        <div
          role="menu"
          className="absolute right-0 z-30 mt-1 w-52 rounded-2xl border border-line bg-card p-1.5 shadow-lg"
          onClick={(event) => {
            const item = (event.target as HTMLElement).closest("[data-menu-item]");
            if (item && !item.hasAttribute("data-keep")) close();
          }}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}

function MenuButton({
  children,
  onClick,
  disabled,
  tone = "default",
  keep = false,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  tone?: "default" | "danger";
  keep?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      data-menu-item=""
      data-keep={keep ? "" : undefined}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "block w-full rounded-xl px-3 py-2 text-left text-sm disabled:opacity-40",
        tone === "danger" ? "text-clay hover:bg-clay-soft" : "hover:bg-paper",
      )}
    >
      {children}
    </button>
  );
}
