"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { InfoTip } from "@/components/info-tip";
import { useSessionDetail, useTrainingActions } from "@/components/training-offline";
import { IntervalTimer } from "@/components/interval-timer";
import { Button, Drawer } from "@/components/ui";
import { cn } from "@/lib/cn";
import { dateInputToUtc, errorText } from "@/lib/format";
import { describePlan, timerTitle, timingDetail, type PlanStep, type Timing } from "@/lib/interval";
import type { ExampleExercise, MuscleId, MuscleOption, TrainingBlock, TrainingItem, TrainingSession, TrainingSlot } from "@/lib/training-model";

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
type Muscle = MuscleOption;
type Example = ExampleExercise;
type Slot = TrainingSlot;
type SessionSummary = TrainingSession;
type Block = TrainingBlock;
type Item = TrainingItem;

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

export function exerciseTotal(session: SessionSummary) {
  if (session.blocks.length > 0) {
    return session.blocks.reduce((sum, block) => sum + block.items.length, 0);
  }
  return session.items.length;
}

export const seriesKinds = [
  { id: "Obwód", label: "Obwód", detail: "40s praca, 20s przerwa" },
  { id: "EMOM", label: "EMOM", detail: "co 1 min" },
  { id: "AMRAP", label: "AMRAP", detail: "min" },
  { id: "Tabata", label: "Tabata", detail: "20s praca, 10s przerwa" },
  { id: "For Time", label: "For Time", detail: "jak najszybciej" },
  { id: "E2MOM", label: "E2MOM", detail: "co 2 min" },
  { id: "Chipper", label: "Chipper", detail: "jedna runda, od góry" },
  { id: "Timer", label: "Timer", detail: "odliczanie" },
  { id: "Własny", label: "Własny", detail: "własna sekwencja" },
] as const;

const defaultSeriesKind = "Obwód";

export function blockKindLabel(sets: string, format?: string) {
  if (format && format !== "seria") return format;
  return setsWord(sets);
}

export function blockTiming(format?: string, timing?: Partial<Timing> & { plan?: PlanStep[] }) {
  if (format === "Własny") {
    const text = timing?.plan && timing.plan.length > 0 ? describePlan(timing.plan) : "własna sekwencja";
    return text.length > 90 ? `${text.slice(0, 87)}…` : text;
  }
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

export function useAddTraining(slot: Pick<Slot, "id" | "weekday" | "sessions">) {
  const { createSession } = useTrainingActions();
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

function bySeriesOrder(left: { sortOrder: number; id: string }, right: { sortOrder: number; id: string }) {
  return left.sortOrder - right.sortOrder || left.id.localeCompare(right.id);
}

type EditorLock = { mode: "add"; blockId: string } | { mode: "edit"; itemId: string };

let editorLock: EditorLock | null = null;
const editorListeners = new Set<() => void>();

function subscribeEditor(listener: () => void) {
  editorListeners.add(listener);
  return () => {
    editorListeners.delete(listener);
  };
}

function currentEditor() {
  return editorLock;
}

function serverEditor() {
  return null;
}

function sameEditor(left: EditorLock | null, right: EditorLock | null) {
  if (left === right) return true;
  if (!left || !right || left.mode !== right.mode) return false;
  if (left.mode === "add" && right.mode === "add") return left.blockId === right.blockId;
  if (left.mode === "edit" && right.mode === "edit") return left.itemId === right.itemId;
  return false;
}

function replaceEditor(next: EditorLock | null) {
  if (sameEditor(editorLock, next)) return;
  editorLock = next;
  for (const listener of editorListeners) listener();
}

function endEditor(token: EditorLock) {
  if (!sameEditor(editorLock, token)) return;
  replaceEditor(null);
}

function useEditorLock() {
  return useSyncExternalStore(subscribeEditor, currentEditor, serverEditor);
}

export function WorkoutPlan({
  sessionId,
  muscles,
  library,
  composeToken = 0,
}: {
  sessionId: string;
  muscles: Muscle[];
  library: Example[];
  composeToken?: number;
}) {
  const detail = useSessionDetail(sessionId);
  const { createBlock } = useTrainingActions();
  const [addingSeries, setAddingSeries] = useState(false);
  const [seriesError, setSeriesError] = useState<string | null>(null);
  const openedToken = useRef(0);
  const createdBlock = useRef(false);

  const blocks = detail ? [...detail.blocks].sort(bySeriesOrder) : [];
  const firstBlockId = blocks[0]?.id ?? "";

  useEffect(() => {
    if (!composeToken || !detail || detail.blocks.length > 0 || createdBlock.current) return;
    createdBlock.current = true;
    createBlock({ sessionId });
  }, [composeToken, detail, sessionId, createBlock]);

  useEffect(() => {
    if (!composeToken || composeToken === openedToken.current || !firstBlockId) return;
    openedToken.current = composeToken;
    replaceEditor({ mode: "add", blockId: firstBlockId });
  }, [composeToken, firstBlockId]);

  if (detail === null) {
    return <p className="text-sm text-muted">Nie znaleziono tego treningu.</p>;
  }

  if (blocks.length === 0) {
    return <p className="px-4 text-sm text-muted sm:px-0">Przygotowuję ćwiczenia.</p>;
  }

  return (
    <div className="flex w-full flex-col gap-3 sm:gap-4">
      <SeriesList sessionId={sessionId} blocks={blocks} muscles={muscles} library={library} />
      <AddSeriesMenu
        pending={addingSeries}
        onAdd={async (format) => {
          setAddingSeries(true);
          setSeriesError(null);
          try {
            await createBlock({ sessionId, format: format || defaultSeriesKind });
          } catch (cause) {
            setSeriesError(errorText(cause));
          } finally {
            setAddingSeries(false);
          }
        }}
      />
      {seriesError ? <p className="px-4 text-sm text-clay sm:px-0">{seriesError}</p> : null}
    </div>
  );
}

type DragKind = "block" | "item";

function SeriesList({
  sessionId,
  blocks,
  muscles,
  library,
}: {
  sessionId: string;
  blocks: Block[];
  muscles: Muscle[];
  library: Example[];
}) {
  const { reorderBlock, reorderItem, moveItem } = useTrainingActions();
  const [pendingBlocks, setPendingBlocks] = useState<Block[] | null>(null);
  const [activeDrag, setActiveDrag] = useState<{ kind: DragKind; id: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const sorted = [...blocks].sort(bySeriesOrder);
  const order =
    pendingBlocks &&
    sameBlockSet(pendingBlocks, sorted) &&
    sameItemMembership(pendingBlocks, sorted) &&
    !sameBlocksItems(pendingBlocks, sorted)
      ? pendingBlocks
      : sorted;
  const canReorder = order.length > 1;
  const blockIdKey = order.map((block) => block.id).join("\n");
  const activeBlock = activeDrag?.kind === "block" ? order.find((block) => block.id === activeDrag.id) ?? null : null;
  const activeItem =
    activeDrag?.kind === "item"
      ? order.flatMap((block) => block.items).find((item) => item.id === activeDrag.id) ?? null
      : null;

  function blockIdFor(id: string) {
    if (id.startsWith("drop:")) return id.slice(5);
    if (order.some((block) => block.id === id)) return id;
    for (const block of order) {
      if (block.items.some((item) => item.id === id)) return block.id;
    }
    return null;
  }

  const collisionDetection = useCallback<CollisionDetection>(
    (args) => {
      const blockIds = new Set(blockIdKey.split("\n").filter(Boolean));
      const kind = args.active.data.current?.kind as DragKind | undefined;
      if (kind === "block") {
        return closestCenter({
          ...args,
          droppableContainers: args.droppableContainers.filter((container) => blockIds.has(String(container.id))),
        });
      }
      return closestCenter({
        ...args,
        droppableContainers: args.droppableContainers.filter((container) => {
          const id = String(container.id);
          return id.startsWith("drop:") || !blockIds.has(id);
        }),
      });
    },
    [blockIdKey],
  );

  function onDragStart(event: DragStartEvent) {
    const kind = event.active.data.current?.kind as DragKind | undefined;
    if (kind !== "block" && kind !== "item") return;
    setActiveDrag({ kind, id: String(event.active.id) });
  }

  function onDragOver(event: DragOverEvent) {
    const { active, over } = event;
    const kind = (active.data.current?.kind as DragKind | undefined) ?? activeDrag?.kind;
    if (!over || kind !== "item" || active.id === over.id) return;
    const fromBlockId = blockIdFor(String(active.id));
    const toBlockId = blockIdFor(String(over.id));
    if (!fromBlockId || !toBlockId) return;

    setPendingBlocks((prev) => {
      const base = (prev && sameBlockSet(prev, sorted) ? prev : order).map((block) => ({
        ...block,
        items: [...block.items],
      }));
      const fromBlock = base.find((block) => block.id === fromBlockId);
      const toBlock = base.find((block) => block.id === toBlockId);
      if (!fromBlock || !toBlock) return prev;
      const fromIndex = fromBlock.items.findIndex((item) => item.id === active.id);
      if (fromIndex < 0) return prev;

      if (fromBlockId === toBlockId) {
        const toIndex = toBlock.items.findIndex((item) => item.id === over.id);
        if (toIndex < 0 || fromIndex === toIndex) return prev;
        return base.map((block) =>
          block.id === fromBlockId
            ? {
                ...block,
                items: arrayMove(block.items, fromIndex, toIndex).map((item, sortOrder) => ({ ...item, sortOrder })),
              }
            : block,
        );
      }

      const [moved] = fromBlock.items.splice(fromIndex, 1);
      if (!moved) return prev;
      const overIndex = toBlock.items.findIndex((item) => item.id === over.id);
      const insertAt = overIndex >= 0 ? overIndex : toBlock.items.length;
      toBlock.items.splice(insertAt, 0, moved);
      return base.map((block) => ({
        ...block,
        items: block.items.map((item, sortOrder) => ({ ...item, sortOrder })),
      }));
    });
  }

  function onDragEnd(event: DragEndEvent) {
    const { active: dragged, over } = event;
    const kind = (dragged.data.current?.kind as DragKind | undefined) ?? activeDrag?.kind;
    setActiveDrag(null);
    if (!kind || !over) {
      setPendingBlocks(null);
      return;
    }

    if (kind === "block") {
      const from = order.findIndex((block) => block.id === dragged.id);
      const toBlockId = blockIdFor(String(over.id));
      const to = toBlockId ? order.findIndex((block) => block.id === toBlockId) : -1;
      setPendingBlocks(null);
      if (from < 0 || to < 0 || from === to) return;
      const next = arrayMove(order, from, to);
      setPendingBlocks(next);
      try {
        reorderBlock({ blockId: String(dragged.id), toIndex: to });
      } catch (cause) {
        setPendingBlocks(null);
        setError(errorText(cause));
      }
      return;
    }

    const view = pendingBlocks && sameBlockSet(pendingBlocks, sorted) ? pendingBlocks : order;
    const toBlock = view.find((block) => block.items.some((item) => item.id === dragged.id));
    const fromBlock = sorted.find((block) => block.items.some((item) => item.id === dragged.id));
    const toIndex = toBlock?.items.findIndex((item) => item.id === dragged.id) ?? -1;
    const fromIndex = fromBlock?.items.findIndex((item) => item.id === dragged.id) ?? -1;
    if (!toBlock || !fromBlock || toIndex < 0 || fromIndex < 0 || (fromBlock.id === toBlock.id && fromIndex === toIndex)) {
      setPendingBlocks(null);
      return;
    }
    setPendingBlocks(view);
    try {
      if (fromBlock.id === toBlock.id) {
        reorderItem({ itemId: String(dragged.id), toIndex });
      } else {
        moveItem({ itemId: String(dragged.id), toBlockId: toBlock.id, toIndex });
      }
    } catch (cause) {
      setPendingBlocks(null);
      setError(errorText(cause));
    }
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      modifiers={[restrictToVerticalAxis]}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragCancel={() => {
        setActiveDrag(null);
        setPendingBlocks(null);
      }}
      onDragEnd={onDragEnd}
    >
      <SortableContext items={order.map((block) => block.id)} strategy={verticalListSortingStrategy}>
        <div className="flex flex-col gap-3 sm:gap-4">
          {order.map((block, index) => (
            <ExercisePackage
              key={block.id}
              sessionId={sessionId}
              block={block}
              timerLabel={timerMenuLabel(block, index, order)}
              canRemove={order.length > 1}
              canReorder={canReorder}
              draggingKind={activeDrag?.kind ?? null}
              muscles={muscles}
              library={library}
            />
          ))}
        </div>
      </SortableContext>
      <DragOverlay dropAnimation={{ duration: 180, easing: "ease" }}>
        {activeBlock ? <SeriesPreview block={activeBlock} /> : null}
        {activeItem ? (
          <div className="flex items-center gap-2 rounded-xl bg-card px-2 py-1 shadow-[0_8px_24px_rgba(28,25,21,0.16)] sm:py-2">
            <ExerciseLabel item={activeItem} description={exerciseDescription(activeItem, library)} />
          </div>
        ) : null}
      </DragOverlay>
      {error ? <p className="px-4 text-sm text-clay sm:px-0">{error}</p> : null}
    </DndContext>
  );
}

function sameBlockSet(left: Block[], right: Block[]) {
  if (left.length !== right.length) return false;
  const ids = new Set(left.map((block) => block.id));
  return right.every((block) => ids.has(block.id));
}

function sameBlocksItems(left: Block[], right: Block[]) {
  if (left.length !== right.length) return false;
  return left.every((block, index) => {
    const other = right[index];
    if (!other || block.id !== other.id || block.items.length !== other.items.length) return false;
    return block.items.every((item, itemIndex) => item.id === other.items[itemIndex]?.id);
  });
}

function sameItemMembership(left: Block[], right: Block[]) {
  if (left.length !== right.length) return false;
  const rightById = new Map(right.map((block) => [block.id, block]));
  for (const block of left) {
    const other = rightById.get(block.id);
    if (!other || other.items.length !== block.items.length) return false;
    const ids = new Set(block.items.map((item) => item.id));
    if (!other.items.every((item) => ids.has(item.id))) return false;
  }
  return true;
}

function SeriesPreview({ block }: { block: Block }) {
  const names = block.items.map((item) => item.name).filter(Boolean);
  return (
    <div className="rounded-2xl bg-gold-soft px-3 py-2.5 shadow-[0_8px_24px_rgba(28,25,21,0.16)]">
      <p className="text-sm font-medium">{blockKindLabel(block.sets, block.format)}</p>
      <p className="mt-0.5 truncate text-sm text-muted">{names.length > 0 ? names.join(", ") : "Pusta seria"}</p>
    </div>
  );
}

function ExercisePackage({
  sessionId,
  block,
  timerLabel,
  canRemove,
  canReorder,
  draggingKind,
  muscles,
  library,
}: {
  sessionId: string;
  block: Block;
  timerLabel: string;
  canRemove: boolean;
  canReorder: boolean;
  draggingKind: DragKind | null;
  muscles: Muscle[];
  library: Example[];
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: block.id,
    data: { kind: "block" satisfies DragKind },
    disabled: !canReorder || draggingKind === "item",
  });
  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: `drop:${block.id}`,
    data: { kind: "item", blockId: block.id },
    disabled: draggingKind === "block",
  });
  const { setBlockSets, setBlockTiming, removeBlock } = useTrainingActions();
  const lock = useEditorLock();
  const composing = lock?.mode === "add" && lock.blockId === block.id;
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [timerOpen, setTimerOpen] = useState(false);
  const [kindOpen, setKindOpen] = useState(false);
  const [kindPending, setKindPending] = useState(false);
  const lastKindTap = useRef(0);

  async function onSetsBlur(value: string) {
    if (value === block.sets) return;
    setError(null);
    try {
      await setBlockSets({ blockId: block.id, sets: value });
    } catch (cause) {
      setError(errorText(cause));
    }
  }

  function onKindClick() {
    const now = performance.now();
    if (now - lastKindTap.current < 500) {
      lastKindTap.current = 0;
      setKindOpen(true);
      return;
    }
    lastKindTap.current = now;
  }

  async function onPickKind(format: string) {
    if (kindPending) return;
    setKindPending(true);
    setError(null);
    try {
      const sets =
        format === "Obwód"
          ? "3"
          : format === "Tabata"
            ? "8"
            : format === "EMOM" || format === "E2MOM" || format === "AMRAP"
              ? "10"
              : format === "For Time" || format === "Chipper"
                ? ""
                : block.sets;
      await setBlockTiming({
        blockId: block.id,
        sets,
        format,
        workSec: null,
        restSec: null,
        prepareSec: null,
        plan: null,
      });
      setKindOpen(false);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setKindPending(false);
    }
  }

  const timingLine = blockTiming(block.format, block);
  const kindLabel = blockKindLabel(block.sets, block.format);

  return (
    <section
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("bg-gold-soft/70 px-3 py-2.5 sm:rounded-2xl sm:p-4", isDragging && "relative z-10 opacity-40")}
    >
      <div className="flex flex-wrap items-center gap-2">
        {canReorder ? (
          <button
            type="button"
            ref={setActivatorNodeRef}
            className="grid h-10 w-10 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-muted outline-none hover:bg-card hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine active:cursor-grabbing"
            {...attributes}
            {...listeners}
            aria-label="Zmień kolejność serii"
          >
            <GripIcon />
          </button>
        ) : null}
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
          <button
            type="button"
            onClick={onKindClick}
            onDoubleClick={() => setKindOpen(true)}
            title="Dwukrotne stuknięcie zmienia rodzaj serii"
            className="rounded-md px-1 py-0.5 text-sm font-medium text-muted outline-none hover:bg-card hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine"
          >
            {kindLabel}
          </button>
        </label>
        <div className="ml-auto flex items-center">
          <button
            type="button"
            aria-label={`Stoper: ${timerLabel}`}
            onClick={() => setTimerOpen(true)}
            className="grid h-8 w-8 place-items-center rounded-full text-pine-text outline-none hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine"
          >
            <PlayIcon />
          </button>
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
      </div>
      {timingLine ? <p className="mt-1 text-xs text-muted">{timingLine}</p> : null}
      <div
        ref={setDropRef}
        className={cn("rounded-xl transition-colors", isOver && draggingKind === "item" && "bg-pine/5")}
      >
        {block.items.length === 0 && !composing ? (
          <p className="mt-4 text-sm text-muted">Dodaj pierwsze ćwiczenie.</p>
        ) : block.items.length > 0 ? (
          <ExerciseList
            items={block.items}
            blockId={block.id}
            draggingKind={draggingKind}
            muscles={muscles}
            library={library}
          />
        ) : null}
      </div>
      {composing ? (
        <AddExercise
          sessionId={sessionId}
          blockId={block.id}
          muscles={muscles}
          library={library}
          onClose={() => endEditor({ mode: "add", blockId: block.id })}
        />
      ) : null}
      <PlanActions composing={composing} onAdd={() => replaceEditor({ mode: "add", blockId: block.id })} />
      {error ? <p className="mt-3 text-sm text-clay">{error}</p> : null}
      <Drawer open={kindOpen} title="Rodzaj serii" onClose={() => setKindOpen(false)}>
        <div className="flex flex-col gap-1">
          {seriesKinds.map((kind) => {
            const active = (block.format || defaultSeriesKind) === kind.id;
            return (
              <button
                key={kind.id}
                type="button"
                disabled={kindPending}
                onClick={() => void onPickKind(kind.id)}
                className={cn(
                  "block w-full rounded-xl px-3 py-3 text-left text-sm outline-none hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine disabled:opacity-50",
                  active && "bg-moss",
                )}
              >
                <span className="font-medium">{kind.label}</span>
                {kind.detail ? <span className="mt-0.5 block text-xs text-muted">{kind.detail}</span> : null}
              </button>
            );
          })}
        </div>
      </Drawer>
      <IntervalTimer
        open={timerOpen}
        format={block.format}
        sets={block.sets}
        workSec={block.workSec}
        restSec={block.restSec}
        prepareSec={block.prepareSec}
        plan={block.plan}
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
            plan: value.plan,
          });
        }}
      />
    </section>
  );
}

function GripIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden>
      <circle cx="7" cy="5.5" r="1.15" />
      <circle cx="13" cy="5.5" r="1.15" />
      <circle cx="7" cy="10" r="1.15" />
      <circle cx="13" cy="10" r="1.15" />
      <circle cx="7" cy="14.5" r="1.15" />
      <circle cx="13" cy="14.5" r="1.15" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden>
      <path d="M7 4.8v10.4L15.2 10 7 4.8Z" />
    </svg>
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
  const [narrow, setNarrow] = useState(false);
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
    const query = window.matchMedia("(max-width: 639px)");
    const update = () => setNarrow(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!open || narrow) return;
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
  }, [open, narrow]);

  function onPlusClick() {
    if (pending) return;
    if (open) {
      clearTap();
      close();
      return;
    }
    if (tapTimer.current !== null) {
      clearTap();
      void onAdd(defaultSeriesKind);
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
    void onAdd(id);
  }

  const options = (
    <div className={narrow ? "flex flex-col gap-1" : undefined}>
      {seriesKinds.map((kind) => (
        <button
          key={kind.id}
          type="button"
          role="menuitem"
          onClick={() => pick(kind.id)}
          className={cn(
            "block w-full rounded-xl px-3 text-left text-sm hover:bg-paper",
            narrow ? "py-3" : "py-2",
          )}
        >
          <span className="font-medium">{kind.label}</span>
          {kind.detail ? <span className="mt-0.5 block text-xs text-muted">{kind.detail}</span> : null}
        </button>
      ))}
    </div>
  );

  return (
    <div className="relative px-4 sm:px-0" ref={menuRef}>
      <button
        type="button"
        aria-label="Dodaj serię. Dwukrotne stuknięcie dodaje Obwód."
        title="Dwukrotne stuknięcie dodaje Obwód"
        aria-expanded={open}
        aria-haspopup="menu"
        disabled={pending}
        onClick={onPlusClick}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-line bg-card/80 text-sm font-medium text-ink outline-none hover:border-pine/40 hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine disabled:opacity-50"
      >
        <svg viewBox="0 0 20 20" className="h-4 w-4 text-pine-text" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
          <path d="M10 4v12M4 10h12" strokeLinecap="round" />
        </svg>
        Dodaj serię
      </button>
      {open && narrow ? (
        <Drawer open title="Rodzaj serii" onClose={close}>
          {options}
        </Drawer>
      ) : null}
      {open && !narrow ? (
        <div role="menu" className="absolute bottom-full left-1/2 z-30 mb-2 w-72 -translate-x-1/2 rounded-2xl border border-line bg-card p-1.5 shadow-lg">
          {options}
        </div>
      ) : null}
    </div>
  );
}

function PlanActions({ composing, onAdd }: { composing: boolean; onAdd: () => void }) {
  if (composing) return null;
  return (
    <button
      type="button"
      onClick={onAdd}
      className="mt-2 flex h-10 w-full items-center justify-center rounded-xl border border-dashed border-pine/40 bg-card/60 text-sm font-medium text-pine-text outline-none hover:border-pine hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine sm:mt-3 sm:h-11"
    >
      Dodaj ćwiczenie
    </button>
  );
}

function AddExercise({
  sessionId,
  blockId,
  muscles,
  library,
  onClose,
}: {
  sessionId: string;
  blockId: string;
  muscles: Muscle[];
  library: Example[];
  onClose: () => void;
}) {
  const { createItem } = useTrainingActions();
  const [name, setName] = useState("");
  const [reps, setReps] = useState("");
  const [highlight, setHighlight] = useState(-1);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const saving = useRef(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const defaultMuscle = muscles[0]?.id ?? "";
  const query = name.trim().toLocaleLowerCase("pl");
  const matches = query.length < 2
    ? []
    : library.filter((exercise) => exercise.name.toLocaleLowerCase("pl").includes(query)).slice(0, 6);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => nameRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, []);

  function nextEntry() {
    setName("");
    setReps("");
    setHighlight(-1);
    setError(null);
    window.requestAnimationFrame(() => nameRef.current?.focus());
  }

  async function saveEntry(entryName: string, entryMuscle: string, entryReps: string, after: "next" | "close" | "stay") {
    const trimmed = entryName.trim();
    if (!trimmed) {
      if (after === "close") onClose();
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
        muscle: muscleFromInput(muscles, entryMuscle || defaultMuscle) as MuscleId,
        sets: "",
        reps: entryReps,
        note: "",
      });
      if (after === "next") nextEntry();
      else if (after === "close") onClose();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  function commit(after: "next" | "close" | "stay") {
    if (pending || saving.current) return;
    const chosen = after === "next" && highlight >= 0 ? matches[highlight] : undefined;
    if (chosen) {
      void saveEntry(chosen.name, chosen.muscle, reps, "next");
      return;
    }
    const exact = library.find((exercise) => exercise.name.toLocaleLowerCase("pl") === name.trim().toLocaleLowerCase("pl"));
    void saveEntry(name, exact?.muscle ?? defaultMuscle, reps, after);
  }

  const awayRef = useRef<() => void>(() => {});
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    awayRef.current = () => commit("stay");
  });

  useEffect(() => {
    function outside(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Node) || formRef.current?.contains(target)) return;
      awayRef.current();
    }
    function onClick(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Node) || formRef.current?.contains(target)) return;
      onClose();
    }
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("click", onClick);
    };
  }, [onClose]);

  function onFormKeyDown(event: ReactKeyboardEvent<HTMLFormElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      commit("next");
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
    <form ref={formRef} onSubmit={(event) => event.preventDefault()} onKeyDown={onFormKeyDown} className="relative mt-3">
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
          enterKeyHint="done"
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
          enterKeyHint="done"
          maxLength={40}
          disabled={pending}
          className="h-full w-20 shrink-0 bg-transparent px-2 text-center text-sm text-ink outline-none placeholder:text-muted/70"
        />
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
                onClick={() => void saveEntry(exercise.name, exercise.muscle, reps, "next")}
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

function exerciseDescription(item: Item, library: Example[]) {
  const linked = item.exampleExerciseId ? library.find((exercise) => exercise.id === item.exampleExerciseId) : undefined;
  const named = library.find((exercise) => exercise.name.trim().toLocaleLowerCase("pl") === item.name.trim().toLocaleLowerCase("pl"));
  return (linked?.description || named?.description || "").trim();
}

function stopDrag(event: { stopPropagation: () => void }) {
  event.stopPropagation();
}

function ExerciseLabel({ item, description }: { item: Item; description: string }) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1.5">
      <p className="min-w-0 truncate text-sm font-medium leading-5 tracking-tight sm:text-base">{item.name}</p>
      {item.reps ? <span className="shrink-0 text-sm leading-5 text-muted">{item.reps}</span> : null}
      <span className="empty:hidden" onPointerDown={stopDrag} onMouseDown={stopDrag} onTouchStart={stopDrag}>
        <InfoTip label={`Co to jest: ${item.name}`} text={description} className="text-muted" />
      </span>
    </div>
  );
}

function ExerciseList({
  items,
  blockId,
  draggingKind,
  muscles,
  library,
}: {
  items: Item[];
  blockId: string;
  draggingKind: DragKind | null;
  muscles: Muscle[];
  library: Example[];
}) {
  return (
    <SortableContext items={items.map((item) => item.id)} strategy={verticalListSortingStrategy}>
      <ol className="mt-1 divide-y divide-ink/15 sm:mt-2">
        {items.map((item, itemIndex) => (
          <WorkoutItem
            key={item.id}
            item={item}
            index={itemIndex}
            blockId={blockId}
            disabled={draggingKind === "block"}
            muscles={muscles}
            description={exerciseDescription(item, library)}
          />
        ))}
      </ol>
    </SortableContext>
  );
}

function WorkoutItem({
  item,
  index,
  blockId,
  disabled,
  muscles,
  description,
}: {
  item: Item;
  index: number;
  blockId: string;
  disabled: boolean;
  muscles: Muscle[];
  description: string;
}) {
  const { updateItem, removeItem } = useTrainingActions();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    data: { kind: "item" satisfies DragKind, blockId },
    disabled,
  });
  const lock = useEditorLock();
  const editing = lock?.mode === "edit" && lock.itemId === item.id;
  const editToken: EditorLock = { mode: "edit", itemId: item.id };
  const [name, setName] = useState(item.name);
  const [reps, setReps] = useState(item.reps);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const lastTap = useRef(0);
  const armed = useRef(false);
  const deleteRef = useRef<HTMLDivElement>(null);
  const editRef = useRef<HTMLFormElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const saving = useRef(false);
  const discardRef = useRef(false);
  const draftRef = useRef({ name: item.name, reps: item.reps });
  const sourceRef = useRef(item);

  useEffect(() => {
    draftRef.current = { name, reps };
    sourceRef.current = item;
  });

  useEffect(() => {
    if (!editing) return;
    setName(sourceRef.current.name);
    setReps(sourceRef.current.reps);
    const frame = window.requestAnimationFrame(() => nameRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [editing]);

  const pointerAway = useRef(false);

  async function saveEdit(openNext: boolean, close = true) {
    const token = editToken;
    const trimmed = draftRef.current.name.trim();
    const nextReps = draftRef.current.reps;
    if (!trimmed) {
      if (close) endEditor(token);
      return;
    }
    const changed = trimmed !== item.name || nextReps !== item.reps;
    if (!changed) {
      if (close) endEditor(token);
      if (openNext) replaceEditor({ mode: "add", blockId });
      return;
    }
    if (saving.current) return;
    saving.current = true;
    setPending(true);
    setError(null);
    try {
      await updateItem({
        itemId: item.id,
        name: trimmed,
        muscle: muscleFromInput(muscles, item.muscle) as MuscleId,
        sets: "",
        reps: nextReps,
        note: "",
      });
      if (close) endEditor(token);
      if (openNext) replaceEditor({ mode: "add", blockId });
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  const saveRef = useRef(saveEdit);

  useEffect(() => {
    saveRef.current = saveEdit;
  });

  useEffect(() => {
    if (!editing) return;
    function outside(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Node) || editRef.current?.contains(target)) return;
      pointerAway.current = true;
      void saveRef.current(false, false);
    }
    function onClick(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Node) || editRef.current?.contains(target)) return;
      pointerAway.current = false;
      endEditor({ mode: "edit", itemId: item.id });
    }
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("click", onClick);
    };
  }, [editing, item.id]);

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
    if ((event.target as HTMLElement).closest("button,a")) return;
    const now = performance.now();
    if (now - lastTap.current < 500) {
      lastTap.current = 0;
      disarm();
      replaceEditor({ mode: "edit", itemId: item.id });
      return;
    }
    lastTap.current = now;
  }

  function onEditKeyDown(event: ReactKeyboardEvent<HTMLFormElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      discardRef.current = true;
      endEditor(editToken);
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      void saveEdit(true);
    }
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
      className={cn("py-1.5 sm:py-2.5", isDragging && "relative z-10 opacity-40")}
    >
      {editing ? (
        <form
          ref={editRef}
          onSubmit={(event) => event.preventDefault()}
          onKeyDown={onEditKeyDown}
          onBlur={(event) => {
            if (discardRef.current) {
              discardRef.current = false;
              return;
            }
            if (saving.current || pointerAway.current) return;
            const next = event.relatedTarget;
            if (next instanceof Node && editRef.current?.contains(next)) return;
            void saveRef.current(false);
          }}
          className="relative"
        >
          <div className="flex h-10 items-center rounded-xl border border-line bg-card focus-within:border-pine">
            <input
              ref={nameRef}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ćwiczenie"
              aria-label="Nazwa"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="done"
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
              enterKeyHint="done"
              maxLength={40}
              disabled={pending}
              className="h-full w-20 shrink-0 bg-transparent px-2 text-center text-sm text-ink outline-none placeholder:text-muted/70"
            />
            <button
              type="button"
              aria-label="Zamknij"
              onPointerDown={() => {
                discardRef.current = true;
              }}
              onClick={() => {
                discardRef.current = true;
                endEditor(editToken);
              }}
              className="mr-1 grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted outline-none hover:bg-paper hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine"
            >
              <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
                <path d="M5 5l10 10M15 5L5 15" />
              </svg>
            </button>
          </div>
        </form>
      ) : (
        <div className="flex touch-manipulation select-none items-center gap-1.5 [-webkit-touch-callout:none] sm:gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2" onClick={onExerciseClick} onDoubleClick={onExerciseClick}>
            <span className="w-4 shrink-0 text-sm tabular-nums leading-5 text-muted">{index + 1}</span>
            <ExerciseLabel item={item} description={description} />
          </div>
          {!disabled ? (
            <button
              type="button"
              ref={setActivatorNodeRef}
              className="grid h-11 w-14 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-muted outline-none hover:bg-card hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine active:cursor-grabbing"
              {...attributes}
              {...listeners}
              aria-label="Zmień kolejność ćwiczenia"
            >
              <GripIcon />
            </button>
          ) : null}
          <div
            ref={deleteRef}
            className="flex shrink-0 items-center gap-1.5"
            onPointerDown={stopDrag}
            onMouseDown={stopDrag}
            onTouchStart={stopDrag}
          >
            {confirm ? <span className="text-sm text-clay">Usunąć?</span> : null}
            <button
              type="button"
              aria-label={confirm ? "Potwierdź usunięcie" : "Usuń"}
              disabled={pending}
              onClick={() => void onDeleteClick()}
              className={cn(
                "grid size-6 place-items-center rounded-full outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine disabled:opacity-50 sm:size-8",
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
