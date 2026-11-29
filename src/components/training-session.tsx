"use client";

import { FormEvent, useEffect, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import type { Id } from "@convex/_generated/dataModel";
import { api } from "@convex/_generated/api";
import { Button, Field, SelectField, TextField } from "@/components/ui";
import { cn } from "@/lib/cn";
import { dateInputToUtc, errorText } from "@/lib/format";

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

function muscleFromInput(muscles: Muscle[], value: string) {
  const match = muscles.find((muscle) => muscle.id === value);
  if (!match) {
    throw new Error("Wybierz partię mięśniową.");
  }
  return match.id;
}

function exerciseTotal(session: SessionSummary) {
  if (session.blocks.length > 0) {
    return session.blocks.reduce((sum, block) => sum + block.items.length, 0);
  }
  return session.items.length;
}

function setsWord(sets: string) {
  const count = Number(sets);
  if (!Number.isInteger(count) || count < 1 || String(count) !== sets.trim()) return "serie";
  if (count === 1) return "seria";
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "serie";
  return "serii";
}

export function planSession(slot: Slot) {
  const ordered = orderedSessions(slot);
  return ordered.find((session) => exerciseTotal(session) > 0) ?? ordered[0];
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
  const muscles = useQuery(api.exampleExercises.muscles, viewer ? {} : "skip") ?? [];
  const library = useQuery(api.exampleExercises.list, viewer ? {} : "skip") ?? [];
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
    muscles,
    library,
    ready: viewer !== undefined && board !== undefined && migrated,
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
  composing,
}: {
  sessionId: Id<"trainingSessions">;
  muscles: Muscle[];
  library: Example[];
  composing: boolean;
}) {
  const detail = useQuery(api.trainings.sessionDetail, { sessionId });

  if (detail === undefined) {
    return <div className="h-24 animate-pulse rounded-2xl bg-paper" />;
  }
  if (detail === null) {
    return <p className="text-sm text-muted">Nie znaleziono tego treningu.</p>;
  }

  const composeIndex = composing ? detail.blocks.length - 1 : -1;

  return (
    <div className="flex w-full flex-col gap-3 sm:gap-4">
      {detail.blocks.length === 0 ? (
        <p className="text-sm text-muted">Przygotowuję ćwiczenia.</p>
      ) : (
        detail.blocks.map((block, index) => (
          <ExercisePackage
            key={block.id}
            sessionId={sessionId}
            block={block}
            canRemove={detail.blocks.length > 1}
            compose={index === composeIndex}
            muscles={muscles}
            library={library}
          />
        ))
      )}
    </div>
  );
}

function ExercisePackage({
  sessionId,
  block,
  canRemove,
  compose,
  muscles,
  library,
}: {
  sessionId: Id<"trainingSessions">;
  block: Block;
  canRemove: boolean;
  compose: boolean;
  muscles: Muscle[];
  library: Example[];
}) {
  const setBlockSets = useMutation(api.trainings.setBlockSets);
  const removeBlock = useMutation(api.trainings.removeBlock);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [adding, setAdding] = useState(compose);

  async function onSetsBlur(value: string) {
    if (value === block.sets) return;
    setError(null);
    try {
      await setBlockSets({ blockId: block.id, sets: value });
    } catch (cause) {
      setError(errorText(cause));
    }
  }

  return (
    <section className="bg-gold-soft/70 p-4 sm:rounded-2xl">
      <div className="flex items-baseline justify-between gap-3">
        <label className="flex items-center gap-2">
          <input
            key={block.sets}
            defaultValue={block.sets}
            maxLength={24}
            placeholder="4"
            inputMode="numeric"
            aria-label="Serie"
            onBlur={(event) => onSetsBlur(event.target.value)}
            className="h-11 w-16 rounded-xl border border-line bg-card text-center text-lg font-semibold text-ink outline-none focus:border-pine"
          />
          <span className="text-sm font-medium text-muted">{setsWord(block.sets)}</span>
        </label>
        {canRemove ? (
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
        ) : null}
      </div>
      {block.items.length === 0 ? (
        <p className="mt-4 text-sm text-muted">Dodaj pierwsze ćwiczenie.</p>
      ) : (
        <ol className="mt-2 divide-y divide-line/80">
          {block.items.map((item, itemIndex) => (
            <WorkoutItem key={item.id} item={item} index={itemIndex} total={block.items.length} muscles={muscles} />
          ))}
        </ol>
      )}
      {adding ? (
        <div className="mt-3 rounded-2xl border border-line bg-card p-3 sm:p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold">Nowe ćwiczenie</p>
            {block.items.length > 0 ? (
              <Button type="button" variant="ghost" size="sm" onClick={() => setAdding(false)}>
                Zamknij
              </Button>
            ) : null}
          </div>
          <AddExercise sessionId={sessionId} blockId={block.id} muscles={muscles} library={library} />
        </div>
      ) : (
        <Button type="button" variant="secondary" size="sm" className="mt-4" onClick={() => setAdding(true)}>
          Dodaj ćwiczenie
        </Button>
      )}
      {error ? <p className="mt-3 text-sm text-clay">{error}</p> : null}
    </section>
  );
}

function AddExercise({
  sessionId,
  blockId,
  muscles,
  library,
}: {
  sessionId: Id<"trainingSessions">;
  blockId: Id<"trainingBlocks">;
  muscles: Muscle[];
  library: Example[];
}) {
  const createItem = useMutation(api.trainings.createItem);
  const addFromExample = useMutation(api.trainings.addFromExample);
  const [mode, setMode] = useState<"custom" | "library">("custom");
  const [libraryMuscle, setLibraryMuscle] = useState<Muscle["id"] | "">("");
  const [pickedId, setPickedId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const activeMuscle = libraryMuscle || muscles[0]?.id || "";
  const choices = library.filter((exercise) => exercise.muscle === activeMuscle);
  const picked = choices.find((exercise) => exercise.id === pickedId) ?? choices[0];

  async function onAddCustom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setPending(true);
    setError(null);
    try {
      await createItem({
        sessionId,
        blockId,
        name: String(data.get("name") ?? ""),
        muscle: muscleFromInput(muscles, String(data.get("muscle") ?? "")),
        sets: "",
        reps: String(data.get("reps") ?? ""),
        note: "",
      });
      form.reset();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setPending(false);
    }
  }

  async function onAddExample() {
    if (!picked) return;
    setPending(true);
    setError(null);
    try {
      await addFromExample({
        sessionId,
        blockId,
        exampleExerciseId: picked.id,
      });
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mt-3">
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-card p-1">
        <button
          type="button"
          aria-pressed={mode === "custom"}
          onClick={() => setMode("custom")}
          className={cn("h-11 rounded-lg text-sm font-medium", mode === "custom" ? "bg-pine text-paper" : "text-muted")}
        >
          Własne
        </button>
        <button
          type="button"
          aria-pressed={mode === "library"}
          onClick={() => setMode("library")}
          className={cn("h-11 rounded-lg text-sm font-medium", mode === "library" ? "bg-pine text-paper" : "text-muted")}
        >
          Biblioteka
        </button>
      </div>
      {mode === "custom" ? (
        <form onSubmit={onAddCustom} className="mt-3 flex flex-col gap-3">
          <Field label="Nazwa">
            <TextField name="name" required minLength={2} maxLength={80} placeholder="Nazwa ćwiczenia" autoComplete="off" className="h-12 text-base" />
          </Field>
          <Field label="Partia">
            <SelectField name="muscle" required defaultValue={muscles[0]?.id ?? ""} disabled={muscles.length === 0} className="h-12 text-base">
              {muscles.map((muscle) => (
                <option key={muscle.id} value={muscle.id}>
                  {muscle.label}
                </option>
              ))}
            </SelectField>
          </Field>
          <Field label="Powtórzenia">
            <TextField name="reps" maxLength={40} placeholder="8-12" className="h-12 text-base" />
          </Field>
          <Button type="submit" className="h-12 w-full" disabled={pending || muscles.length === 0}>
            {pending ? "Zapisywanie…" : "Dodaj ćwiczenie"}
          </Button>
        </form>
      ) : (
        <div className="mt-3 flex flex-col gap-3">
          <div className="flex max-w-full gap-2 overflow-x-auto pb-1">
            {muscles.map((muscle) => {
              const selected = muscle.id === activeMuscle;
              return (
                <button
                  key={muscle.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setLibraryMuscle(muscle.id);
                    setPickedId("");
                  }}
                  className={cn(
                    "h-10 shrink-0 rounded-full px-3 text-sm",
                    selected ? "bg-pine text-paper" : "bg-card text-muted ring-1 ring-line",
                  )}
                >
                  {muscle.label}
                </button>
              );
            })}
          </div>
          {choices.length === 0 ? (
            <p className="text-sm text-muted">Brak ćwiczeń w tej partii.</p>
          ) : (
            <div className="flex max-h-52 flex-col gap-2 overflow-y-auto">
              {choices.map((exercise) => {
                const selected = exercise.id === picked?.id;
                return (
                  <button
                    key={exercise.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setPickedId(exercise.id)}
                    className={cn(
                      "min-h-11 rounded-xl px-3 text-left text-sm",
                      selected ? "bg-gold-soft font-medium ring-1 ring-gold" : "bg-card ring-1 ring-line",
                    )}
                  >
                    {exercise.name}
                  </button>
                );
              })}
            </div>
          )}
          <Button type="button" className="h-12 w-full" disabled={pending || !picked} onClick={onAddExample}>
            {pending ? "Zapisywanie…" : "Dodaj z biblioteki"}
          </Button>
        </div>
      )}
      {error ? <p className="mt-3 text-sm text-clay">{error}</p> : null}
    </div>
  );
}

function WorkoutItem({
  item,
  index,
  total,
  muscles,
}: {
  item: Item;
  index: number;
  total: number;
  muscles: Muscle[];
}) {
  const updateItem = useMutation(api.trainings.updateItem);
  const removeItem = useMutation(api.trainings.removeItem);
  const moveItem = useMutation(api.trainings.moveItem);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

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
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setPending(false);
    }
  }

  return (
    <li className="py-2.5">
      {editing ? (
        <form onSubmit={onSave} className="flex flex-col gap-3">
          <TextField name="name" required minLength={2} maxLength={80} defaultValue={item.name} aria-label="Nazwa" autoComplete="off" className="h-12 text-base" />
          <SelectField name="muscle" required defaultValue={item.muscle} aria-label="Partia" className="h-12 text-base">
            {muscles.map((muscle) => (
              <option key={muscle.id} value={muscle.id}>
                {muscle.label}
              </option>
            ))}
          </SelectField>
          <TextField name="reps" maxLength={40} defaultValue={item.reps} aria-label="Powtórzenia" placeholder="Powtórzenia" className="h-12 text-base" />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" disabled={pending}>
              Zapisz
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(false)}>
              Anuluj
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex items-center gap-2">
          <span className="w-6 shrink-0 text-sm tabular-nums text-muted">{index + 1}</span>
          <div className="min-w-0 flex-1">
            <p className="font-medium tracking-tight">{item.name}</p>
            {item.reps ? <p className="mt-0.5 text-sm text-muted">{item.reps}</p> : null}
          </div>
          <div className="flex shrink-0 items-center">
            <button
              type="button"
              aria-label="Wyżej"
              disabled={index === 0}
              onClick={() => moveItem({ itemId: item.id, direction: "up" })}
              className="grid h-8 w-8 place-items-center rounded-full text-muted outline-none hover:bg-card hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine disabled:pointer-events-none disabled:opacity-30"
            >
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
                <path d="M6 12l4-4 4 4" />
              </svg>
            </button>
            <button
              type="button"
              aria-label="Niżej"
              disabled={index === total - 1}
              onClick={() => moveItem({ itemId: item.id, direction: "down" })}
              className="grid h-8 w-8 place-items-center rounded-full text-muted outline-none hover:bg-card hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine disabled:pointer-events-none disabled:opacity-30"
            >
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
                <path d="M6 8l4 4 4-4" />
              </svg>
            </button>
          </div>
          <QuietMenu label="Opcje ćwiczenia" onClose={() => setConfirm(false)}>
            {confirm ? (
              <div className="px-2 py-1.5">
                <p className="text-sm text-clay">Usunąć to ćwiczenie?</p>
                <div className="mt-2 flex gap-1">
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={async () => {
                      setError(null);
                      try {
                        await removeItem({ itemId: item.id });
                      } catch (cause) {
                        setError(errorText(cause));
                        setConfirm(false);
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
              <>
                <MenuButton onClick={() => setEditing(true)}>Edytuj</MenuButton>
                <MenuButton tone="danger" keep onClick={() => setConfirm(true)}>
                  Usuń
                </MenuButton>
              </>
            )}
          </QuietMenu>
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
