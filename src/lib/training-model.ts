import { planIssue, sanitizePlan, type PlanStep } from "@/lib/interval";

export type TrainingWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type MuscleId =
  | "klatka"
  | "plecy"
  | "barki"
  | "biceps"
  | "triceps"
  | "przedramiona"
  | "brzuch"
  | "posladki"
  | "czworoglowe"
  | "dwuglowe"
  | "lydki"
  | "caleCialo";

export type MuscleOption = { id: MuscleId; label: string };

export type SkillId = "frontLever" | "muscleUp" | "flaga" | "planche" | "handstand";

export type ExampleExercise = {
  id: string;
  name: string;
  muscle: MuscleId;
  description: string;
  sortOrder: number;
  equipment: "cialo" | "kettlebell";
  catalogKey: string | null;
  skills: SkillId[];
};

export type TrainingLine = {
  id: string;
  name: string;
  muscle: MuscleId;
  sets: string;
  reps: string;
};

export type TrainingBlockSummary = {
  id: string;
  sets: string;
  format?: string;
  workSec?: number;
  restSec?: number;
  prepareSec?: number;
  plan?: PlanStep[];
  items: TrainingLine[];
};

export type TrainingSession = {
  id: string;
  trainedAt: number;
  note: string;
  blocks: TrainingBlockSummary[];
  items: TrainingLine[];
};

export type TrainingSlot = {
  id: string;
  weekday: TrainingWeekday;
  time: string;
  note: string;
  sessions: TrainingSession[];
};

export type TrainingItem = TrainingLine & {
  note: string;
  sortOrder: number;
  exampleExerciseId?: string;
};

export type TrainingBlock = {
  id: string;
  sets: string;
  format?: string;
  workSec?: number;
  restSec?: number;
  prepareSec?: number;
  plan?: PlanStep[];
  sortOrder: number;
  items: TrainingItem[];
};

export type TrainingDetail = {
  id: string;
  slotId: string;
  weekday: TrainingWeekday;
  time: string;
  slotNote: string;
  trainedAt: number;
  note: string;
  blocks: TrainingBlock[];
};

export type CopiedItem = {
  clientId: string;
  name: string;
  muscle: MuscleId;
  sets: string;
  reps: string;
  note: string;
  exampleExerciseId?: string;
};

export type CopiedBlock = {
  clientId: string;
  sets: string;
  format?: string;
  workSec?: number;
  restSec?: number;
  prepareSec?: number;
  plan?: PlanStep[];
  items: CopiedItem[];
};

export type TrainingOp =
  | { kind: "createSlot"; clientId: string; weekday: TrainingWeekday; time: string; note: string }
  | { kind: "updateSlot"; clientId: string; slotId: string; weekday: TrainingWeekday; time: string; note: string }
  | { kind: "removeSlot"; clientId: string; slotId: string }
  | { kind: "createSession"; clientId: string; blockClientId: string; slotId: string; trainedAt: number; note: string }
  | { kind: "createBlock"; clientId: string; sessionId: string; format?: string }
  | {
      kind: "setBlockSets";
      clientId: string;
      blockId: string;
      sets: string;
    }
  | {
      kind: "setBlockTiming";
      clientId: string;
      blockId: string;
      sets: string;
      format: string | null;
      workSec: number | null;
      restSec: number | null;
      prepareSec: number | null;
      plan?: PlanStep[] | null;
    }
  | { kind: "removeBlock"; clientId: string; blockId: string }
  | {
      kind: "createItem";
      clientId: string;
      sessionId: string;
      blockId: string;
      name: string;
      muscle: MuscleId;
      sets: string;
      reps: string;
      note: string;
    }
  | {
      kind: "updateItem";
      clientId: string;
      itemId: string;
      name: string;
      muscle: MuscleId;
      sets: string;
      reps: string;
      note: string;
    }
  | { kind: "removeItem"; clientId: string; itemId: string }
  | { kind: "reorderItem"; clientId: string; itemId: string; toIndex: number }
  | { kind: "moveItem"; clientId: string; itemId: string; toBlockId: string; toIndex: number }
  | { kind: "reorderBlock"; clientId: string; blockId: string; toIndex: number }
  | {
      kind: "copyIntoSession";
      clientId: string;
      sourceSessionId: string;
      targetSessionId: string;
      replaceEmpty: boolean;
      replaceExisting?: boolean;
      blocks: CopiedBlock[];
    }
  | {
      kind: "copyItemIntoSession";
      clientId: string;
      sourceSessionId: string;
      targetSessionId: string;
      blockId: string;
      name: string;
      muscle: MuscleId;
      sets: string;
      reps: string;
      note: string;
      exampleExerciseId?: string;
    };

export type TrainingSnapshot = {
  board: TrainingSlot[] | null;
  details: Record<string, TrainingDetail>;
  muscles: MuscleOption[];
  library: ExampleExercise[];
};

export type PersistedTraining = {
  snapshot: TrainingSnapshot;
  outbox: TrainingOp[];
  syncError: string | null;
};

export type AppliedWrite = { clientId: string; serverId?: string };

export type PushResult = {
  applied: AppliedWrite[];
  failed?: { clientId: string; message: string };
};

export class TrainingInputError extends Error {}

const muscleIds: MuscleId[] = [
  "klatka",
  "plecy",
  "barki",
  "biceps",
  "triceps",
  "przedramiona",
  "brzuch",
  "posladki",
  "czworoglowe",
  "dwuglowe",
  "lydki",
  "caleCialo",
];

const blockFormats = new Set(["EMOM", "E2MOM", "AMRAP", "Tabata", "For Time", "Obwód", "Chipper", "Timer", "Własny"]);

const blockPresetSets: Record<string, string> = {
  EMOM: "10",
  E2MOM: "10",
  AMRAP: "10",
  Tabata: "8",
  "For Time": "",
  Obwód: "3",
  Chipper: "",
};

const timePattern = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/;
const earliest = Date.parse("2000-01-01T00:00:00.000Z");
const latest = Date.parse("2100-01-01T00:00:00.000Z");

export function localId() {
  return `local:${crypto.randomUUID()}`;
}

export function emptyPersisted(): PersistedTraining {
  return {
    snapshot: { board: null, details: {}, muscles: [], library: [] },
    outbox: [],
    syncError: null,
  };
}

export function project(state: PersistedTraining): TrainingSnapshot {
  return state.outbox.reduce(applyOp, state.snapshot);
}

export function visibleDetail(state: PersistedTraining, sessionId: string) {
  const snapshot = project(state);
  return snapshot.details[sessionId] ?? detailFromBoard(snapshot.board ?? [], sessionId);
}

export function appendOp(state: PersistedTraining, op: TrainingOp): PersistedTraining {
  applyOp(project(state), op);
  return { ...state, outbox: [...state.outbox, op], syncError: null };
}

export function settleWrites(state: PersistedTraining, sent: TrainingOp[], result: PushResult): PersistedTraining {
  const sentIds = new Set(sent.map((op) => op.clientId));
  if (!state.outbox.some((op) => sentIds.has(op.clientId))) return state;
  const appliedIds = new Set(result.applied.map((item) => item.clientId));
  const sentApplied = sent.filter((op) => appliedIds.has(op.clientId));
  if (sentApplied.length === 0) {
    const syncError = result.failed?.message ?? state.syncError;
    if (syncError === state.syncError) return state;
    return { ...state, syncError };
  }
  const idMap = new Map<string, string>();
  for (const item of result.applied) {
    if (item.serverId) idMap.set(item.clientId, item.serverId);
  }
  const sentRest = sent.filter((op) => !appliedIds.has(op.clientId));
  const addedDuring = state.outbox.filter((op) => !sentIds.has(op.clientId));
  const snapshot = rewriteIds(sentApplied.reduce(applyOp, state.snapshot), idMap);
  return {
    snapshot,
    outbox: [...sentRest, ...addedDuring].map((op) => rewriteIds(op, idMap)),
    syncError: result.failed?.message ?? null,
  };
}

export function buildCopyIntoOp(
  snapshot: TrainingSnapshot,
  sourceSessionId: string,
  targetSessionId: string,
  replaceExisting = false,
): TrainingOp {
  if (sourceSessionId === targetSessionId) {
    throw new TrainingInputError("Nie można skopiować treningu do samego siebie.");
  }
  const source = requireDetail(snapshot, sourceSessionId);
  const target = requireDetail(snapshot, targetSessionId);
  const groups = source.blocks.filter((block) => block.items.length > 0 || block.sets.trim() !== "" || Boolean(block.format));
  if (!groups.some((block) => block.items.length > 0)) {
    throw new TrainingInputError("Ten trening nie ma ćwiczeń.");
  }
  const replaceEmpty = !replaceExisting && target.blocks.every((block) => block.items.length === 0);
  return {
    kind: "copyIntoSession",
    clientId: localId(),
    sourceSessionId,
    targetSessionId,
    replaceEmpty,
    ...(replaceExisting ? { replaceExisting: true } : {}),
    blocks: groups.map((block) => ({
      clientId: localId(),
      sets: block.sets,
      ...(block.format ? { format: block.format } : {}),
      ...timingOf(block),
      items: block.items.map((item) => ({
        clientId: localId(),
        name: item.name,
        muscle: item.muscle,
        sets: item.sets,
        reps: item.reps,
        note: item.note,
        ...(item.exampleExerciseId ? { exampleExerciseId: item.exampleExerciseId } : {}),
      })),
    })),
  };
}

export function buildCopyItemOp(snapshot: TrainingSnapshot, itemId: string, targetSessionId: string): TrainingOp {
  const found = findItem(snapshot, itemId);
  if (!found) throw new TrainingInputError("Nie znaleziono ćwiczenia w treningu.");
  const target = requireDetail(snapshot, targetSessionId);
  if (found.detail.id === target.id) {
    throw new TrainingInputError("To ćwiczenie jest już w bieżącym treningu.");
  }
  const destination = [...target.blocks].sort((a, b) => a.sortOrder - b.sortOrder).at(-1);
  if (!destination) throw new TrainingInputError("Nie znaleziono pakietu w bieżącym treningu.");
  return {
    kind: "copyItemIntoSession",
    clientId: localId(),
    sourceSessionId: found.detail.id,
    targetSessionId,
    blockId: destination.id,
    name: found.item.name,
    muscle: found.item.muscle,
    sets: found.item.sets,
    reps: found.item.reps,
    note: found.item.note,
    ...(found.item.exampleExerciseId ? { exampleExerciseId: found.item.exampleExerciseId } : {}),
  };
}

export function opMentionsSession(op: TrainingOp, detail: TrainingDetail) {
  const ids = new Set<string>([detail.id, detail.slotId]);
  for (const block of detail.blocks) {
    ids.add(block.id);
    for (const item of block.items) ids.add(item.id);
  }
  const blob = JSON.stringify(op);
  for (const id of ids) {
    if (blob.includes(`"${id}"`)) return true;
  }
  return false;
}

function applyOp(snapshot: TrainingSnapshot, op: TrainingOp): TrainingSnapshot {
  switch (op.kind) {
    case "createSlot":
      return createSlot(snapshot, op);
    case "updateSlot":
      return updateSlot(snapshot, op);
    case "removeSlot":
      return removeSlot(snapshot, op);
    case "createSession":
      return createSession(snapshot, op);
    case "createBlock":
      return createBlock(snapshot, op);
    case "setBlockSets":
      return updateBlock(snapshot, op.blockId, (block) => ({ ...block, sets: optionalText(op.sets, 24, "Serie") }));
    case "setBlockTiming":
      return updateBlock(snapshot, op.blockId, (block) => applyTiming(block, op));
    case "removeBlock":
      return removeBlock(snapshot, op.blockId);
    case "createItem":
      return createItem(snapshot, op);
    case "updateItem":
      return updateItem(snapshot, op);
    case "removeItem":
      return removeItem(snapshot, op.itemId);
    case "reorderItem":
      return reorderItem(snapshot, op);
    case "moveItem":
      return moveItem(snapshot, op);
    case "reorderBlock":
      return reorderBlock(snapshot, op);
    case "copyIntoSession":
      return copyIntoSession(snapshot, op);
    case "copyItemIntoSession":
      return copyItemIntoSession(snapshot, op);
    default:
      return snapshot;
  }
}

function createSlot(snapshot: TrainingSnapshot, op: Extract<TrainingOp, { kind: "createSlot" }>): TrainingSnapshot {
  const time = clock(op.time);
  const note = optionalText(op.note, 120, "Notatka");
  const board = snapshot.board ?? [];
  if (board.some((slot) => slot.weekday === op.weekday && slot.time === time)) {
    throw new TrainingInputError("Ta godzina w tym dniu już istnieje.");
  }
  const slot: TrainingSlot = { id: op.clientId, weekday: op.weekday, time, note, sessions: [] };
  return { ...snapshot, board: sortSlots([...board, slot]) };
}

function updateSlot(snapshot: TrainingSnapshot, op: Extract<TrainingOp, { kind: "updateSlot" }>): TrainingSnapshot {
  const time = clock(op.time);
  const note = optionalText(op.note, 120, "Notatka");
  const board = snapshot.board ?? [];
  const current = board.find((slot) => slot.id === op.slotId);
  if (!current) throw new TrainingInputError("Nie znaleziono tej godziny treningu.");
  if (board.some((slot) => slot.id !== op.slotId && slot.weekday === op.weekday && slot.time === time)) {
    throw new TrainingInputError("Ta godzina w tym dniu już istnieje.");
  }
  const nextBoard = sortSlots(
    board.map((slot) => (slot.id === op.slotId ? { ...slot, weekday: op.weekday, time, note } : slot)),
  );
  const details: Record<string, TrainingDetail> = {};
  for (const [id, detail] of Object.entries(snapshot.details)) {
    details[id] = detail.slotId === op.slotId ? { ...detail, weekday: op.weekday, time, slotNote: note } : detail;
  }
  return { ...snapshot, board: nextBoard, details };
}

function removeSlot(snapshot: TrainingSnapshot, op: Extract<TrainingOp, { kind: "removeSlot" }>): TrainingSnapshot {
  const board = snapshot.board ?? [];
  if (!board.some((slot) => slot.id === op.slotId)) {
    throw new TrainingInputError("Nie znaleziono tej godziny treningu.");
  }
  const details: Record<string, TrainingDetail> = {};
  for (const [id, detail] of Object.entries(snapshot.details)) {
    if (detail.slotId !== op.slotId) details[id] = detail;
  }
  return { ...snapshot, board: board.filter((slot) => slot.id !== op.slotId), details };
}

function createSession(snapshot: TrainingSnapshot, op: Extract<TrainingOp, { kind: "createSession" }>): TrainingSnapshot {
  const trainedAt = trainedAtValue(op.trainedAt);
  const note = optionalText(op.note, 280, "Notatka");
  const slot = (snapshot.board ?? []).find((item) => item.id === op.slotId);
  if (!slot) throw new TrainingInputError("Nie znaleziono tej godziny treningu.");
  if (slot.sessions.some((session) => session.trainedAt === trainedAt)) {
    throw new TrainingInputError("Ten dzień jest już zapisany w tej godzinie.");
  }
  const detail: TrainingDetail = {
    id: op.clientId,
    slotId: slot.id,
    weekday: slot.weekday,
    time: slot.time,
    slotNote: slot.note,
    trainedAt,
    note,
    blocks: [{ id: op.blockClientId, sets: "", sortOrder: 0, items: [] }],
  };
  return upsertDetail(snapshot, detail);
}

function createBlock(snapshot: TrainingSnapshot, op: Extract<TrainingOp, { kind: "createBlock" }>): TrainingSnapshot {
  const format = cleanFormat(op.format);
  return updateDetail(snapshot, op.sessionId, (detail) => {
    const sortOrder = detail.blocks.reduce((max, block) => Math.max(max, block.sortOrder), -1) + 1;
    const block: TrainingBlock = {
      id: op.clientId,
      sets: format ? (blockPresetSets[format] ?? "") : "",
      sortOrder,
      items: [],
      ...(format ? { format } : {}),
    };
    return { ...detail, blocks: [...detail.blocks, block] };
  });
}

function createItem(snapshot: TrainingSnapshot, op: Extract<TrainingOp, { kind: "createItem" }>): TrainingSnapshot {
  const name = requiredText(op.name, 2, 80, "Nazwa ćwiczenia");
  const muscle = asMuscle(op.muscle);
  return updateDetail(snapshot, op.sessionId, (detail) => {
    if (!detail.blocks.some((block) => block.id === op.blockId)) {
      throw new TrainingInputError("Nie znaleziono pakietu.");
    }
    return {
    ...detail,
    blocks: detail.blocks.map((block) => {
      if (block.id !== op.blockId) return block;
      const sortOrder = block.items.reduce((max, item) => Math.max(max, item.sortOrder), -1) + 1;
      const item: TrainingItem = {
        id: op.clientId,
        name,
        muscle,
        sets: optionalText(op.sets, 24, "Serie"),
        reps: optionalText(op.reps, 40, "Powtórzenia"),
        note: optionalText(op.note, 280, "Notatka"),
        sortOrder,
      };
      return { ...block, items: [...block.items, item] };
    }),
    };
  });
}

function updateItem(snapshot: TrainingSnapshot, op: Extract<TrainingOp, { kind: "updateItem" }>): TrainingSnapshot {
  const name = requiredText(op.name, 2, 80, "Nazwa ćwiczenia");
  const muscle = asMuscle(op.muscle);
  const sets = optionalText(op.sets, 24, "Serie");
  const reps = optionalText(op.reps, 40, "Powtórzenia");
  const note = optionalText(op.note, 280, "Notatka");
  const sessionId = sessionIdForItem(snapshot, op.itemId);
  if (!sessionId) throw new TrainingInputError("Nie znaleziono ćwiczenia w treningu.");
  return updateDetail(snapshot, sessionId, (detail) => ({
    ...detail,
    blocks: detail.blocks.map((block) => ({
      ...block,
      items: block.items.map((item) => (item.id === op.itemId ? { ...item, name, muscle, sets, reps, note } : item)),
    })),
  }));
}

function removeItem(snapshot: TrainingSnapshot, itemId: string): TrainingSnapshot {
  const sessionId = sessionIdForItem(snapshot, itemId);
  if (!sessionId) throw new TrainingInputError("Nie znaleziono ćwiczenia w treningu.");
  return updateDetail(snapshot, sessionId, (detail) => ({
    ...detail,
    blocks: detail.blocks.map((block) => ({ ...block, items: block.items.filter((item) => item.id !== itemId) })),
  }));
}

function reorderItem(snapshot: TrainingSnapshot, op: Extract<TrainingOp, { kind: "reorderItem" }>): TrainingSnapshot {
  const found = findItem(snapshot, op.itemId);
  if (!found) throw new TrainingInputError("Nie znaleziono ćwiczenia w treningu.");
  return updateDetail(snapshot, found.detail.id, (detail) => ({
    ...detail,
    blocks: detail.blocks.map((block) => {
      if (block.id !== found.block.id) return block;
      const items = [...block.items];
      const index = items.findIndex((item) => item.id === op.itemId);
      if (index < 0) return block;
      const [moved] = items.splice(index, 1);
      if (!moved) return block;
      const target = Math.max(0, Math.min(Math.trunc(op.toIndex), items.length));
      items.splice(target, 0, moved);
      return { ...block, items: items.map((item, sortOrder) => ({ ...item, sortOrder })) };
    }),
  }));
}

function moveItem(snapshot: TrainingSnapshot, op: Extract<TrainingOp, { kind: "moveItem" }>): TrainingSnapshot {
  const found = findItem(snapshot, op.itemId);
  if (!found) throw new TrainingInputError("Nie znaleziono ćwiczenia w treningu.");
  if (!found.detail.blocks.some((block) => block.id === op.toBlockId)) {
    throw new TrainingInputError("Nie znaleziono pakietu.");
  }
  if (found.block.id === op.toBlockId) {
    return reorderItem(snapshot, { kind: "reorderItem", clientId: op.clientId, itemId: op.itemId, toIndex: op.toIndex });
  }
  return updateDetail(snapshot, found.detail.id, (detail) => {
    let moved: TrainingItem | null = null;
    const without = detail.blocks.map((block) => {
      if (block.id !== found.block.id) return block;
      const items = block.items.filter((item) => {
        if (item.id !== op.itemId) return true;
        moved = item;
        return false;
      });
      return { ...block, items: items.map((item, sortOrder) => ({ ...item, sortOrder })) };
    });
    if (!moved) return detail;
    return {
      ...detail,
      blocks: without.map((block) => {
        if (block.id !== op.toBlockId) return block;
        const items = [...block.items];
        const target = Math.max(0, Math.min(Math.trunc(op.toIndex), items.length));
        items.splice(target, 0, moved as TrainingItem);
        return { ...block, items: items.map((item, sortOrder) => ({ ...item, sortOrder })) };
      }),
    };
  });
}

function reorderBlock(snapshot: TrainingSnapshot, op: Extract<TrainingOp, { kind: "reorderBlock" }>): TrainingSnapshot {
  const sessionId = sessionIdForBlock(snapshot, op.blockId);
  if (!sessionId) throw new TrainingInputError("Nie znaleziono pakietu.");
  return updateDetail(snapshot, sessionId, (detail) => {
    const blocks = [...detail.blocks].sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
    const index = blocks.findIndex((block) => block.id === op.blockId);
    if (index < 0) return detail;
    const [moved] = blocks.splice(index, 1);
    if (!moved) return detail;
    const target = Math.max(0, Math.min(Math.trunc(op.toIndex), blocks.length));
    blocks.splice(target, 0, moved);
    return { ...detail, blocks: blocks.map((block, sortOrder) => ({ ...block, sortOrder })) };
  });
}

function removeBlock(snapshot: TrainingSnapshot, blockId: string): TrainingSnapshot {
  const sessionId = sessionIdForBlock(snapshot, blockId);
  if (!sessionId) throw new TrainingInputError("Nie znaleziono pakietu.");
  return updateDetail(snapshot, sessionId, (detail) => ({
    ...detail,
    blocks: detail.blocks.filter((block) => block.id !== blockId),
  }));
}

function copyIntoSession(snapshot: TrainingSnapshot, op: Extract<TrainingOp, { kind: "copyIntoSession" }>): TrainingSnapshot {
  if (op.sourceSessionId === op.targetSessionId) {
    throw new TrainingInputError("Nie można skopiować treningu do samego siebie.");
  }
  const target = requireDetail(snapshot, op.targetSessionId);
  if (op.replaceExisting) {
    const added = op.blocks.map((block, index) => copiedBlock(block, index));
    return upsertDetail(snapshot, { ...target, blocks: added });
  }
  const hasItems = target.blocks.some((block) => block.items.length > 0);
  if (op.replaceEmpty && hasItems) throw new TrainingInputError("Ten trening ma już ćwiczenia.");
  const start = op.replaceEmpty ? -1 : target.blocks.reduce((max, block) => Math.max(max, block.sortOrder), -1);
  const added = op.blocks.map((block, index) => copiedBlock(block, start + 1 + index));
  return upsertDetail(snapshot, {
    ...target,
    blocks: op.replaceEmpty ? added : [...target.blocks, ...added],
  });
}

function copyItemIntoSession(snapshot: TrainingSnapshot, op: Extract<TrainingOp, { kind: "copyItemIntoSession" }>): TrainingSnapshot {
  if (op.sourceSessionId === op.targetSessionId) {
    throw new TrainingInputError("To ćwiczenie jest już w bieżącym treningu.");
  }
  const muscle = asMuscle(op.muscle);
  return updateDetail(snapshot, op.targetSessionId, (detail) => {
    if (!detail.blocks.some((block) => block.id === op.blockId)) {
      throw new TrainingInputError("Nie znaleziono pakietu w bieżącym treningu.");
    }
    return {
    ...detail,
    blocks: detail.blocks.map((block) => {
      if (block.id !== op.blockId) return block;
      const sortOrder = block.items.reduce((max, item) => Math.max(max, item.sortOrder), -1) + 1;
      const item: TrainingItem = {
        id: op.clientId,
        name: requiredText(op.name, 2, 80, "Nazwa ćwiczenia"),
        muscle,
        sets: optionalText(op.sets, 24, "Serie"),
        reps: optionalText(op.reps, 40, "Powtórzenia"),
        note: optionalText(op.note, 280, "Notatka"),
        sortOrder,
        ...(op.exampleExerciseId ? { exampleExerciseId: op.exampleExerciseId } : {}),
      };
      return { ...block, items: [...block.items, item] };
    }),
    };
  });
}

function updateBlock(snapshot: TrainingSnapshot, blockId: string, update: (block: TrainingBlock) => TrainingBlock) {
  const sessionId = sessionIdForBlock(snapshot, blockId);
  if (!sessionId) throw new TrainingInputError("Nie znaleziono pakietu.");
  return updateDetail(snapshot, sessionId, (detail) => ({
    ...detail,
    blocks: detail.blocks.map((block) => (block.id === blockId ? update(block) : block)),
  }));
}

function applyTiming(block: TrainingBlock, op: Extract<TrainingOp, { kind: "setBlockTiming" }>): TrainingBlock {
  const format = op.format === null ? undefined : cleanFormat(op.format);
  const next: TrainingBlock = {
    id: block.id,
    sets: optionalText(op.sets, 24, "Serie"),
    sortOrder: block.sortOrder,
    items: block.items,
  };
  if (format) next.format = format;
  const workSec = secondsField(op.workSec, 3599, "Praca");
  const restSec = secondsField(op.restSec, 3599, "Przerwa");
  const prepareSec = secondsField(op.prepareSec, 120, "Przygotowanie");
  if (workSec !== undefined) next.workSec = workSec;
  if (restSec !== undefined) next.restSec = restSec;
  if (prepareSec !== undefined) next.prepareSec = prepareSec;
  if (op.plan === undefined) {
    if (block.plan) next.plan = block.plan;
  } else if (op.plan !== null) {
    next.plan = requirePlan(op.plan);
  }
  return next;
}

function updateDetail(snapshot: TrainingSnapshot, sessionId: string, update: (detail: TrainingDetail) => TrainingDetail) {
  return upsertDetail(snapshot, update(requireDetail(snapshot, sessionId)));
}

function upsertDetail(snapshot: TrainingSnapshot, detail: TrainingDetail): TrainingSnapshot {
  const summary = summaryOf(detail);
  let found = false;
  const board = (snapshot.board ?? []).map((slot) => {
    if (slot.id !== detail.slotId) return slot;
    found = true;
    const sessions = slot.sessions.some((session) => session.id === detail.id)
      ? slot.sessions.map((session) => (session.id === detail.id ? summary : session))
      : [...slot.sessions, summary];
    return { ...slot, sessions: sortSessions(sessions) };
  });
  if (!found) throw new TrainingInputError("Nie znaleziono tej godziny treningu.");
  return {
    ...snapshot,
    board,
    details: { ...snapshot.details, [detail.id]: detail },
  };
}

function requireDetail(snapshot: TrainingSnapshot, sessionId: string) {
  const detail = snapshot.details[sessionId] ?? detailFromBoard(snapshot.board ?? [], sessionId);
  if (!detail) throw new TrainingInputError("Nie znaleziono treningu.");
  return detail;
}

function detailFromBoard(board: TrainingSlot[], sessionId: string): TrainingDetail | null {
  for (const slot of board) {
    const session = slot.sessions.find((item) => item.id === sessionId);
    if (!session) continue;
    return {
      id: session.id,
      slotId: slot.id,
      weekday: slot.weekday,
      time: slot.time,
      slotNote: slot.note,
      trainedAt: session.trainedAt,
      note: session.note,
      blocks: session.blocks.map((block, index) => ({
        id: block.id,
        sets: block.sets,
        ...(block.format ? { format: block.format } : {}),
        ...timingOf(block),
        sortOrder: index,
        items: block.items.map((item, itemIndex) => ({
          ...item,
          note: "",
          sortOrder: itemIndex,
        })),
      })),
    };
  }
  return null;
}

function summaryOf(detail: TrainingDetail): TrainingSession {
  const blocks = [...detail.blocks].sort((a, b) => a.sortOrder - b.sortOrder).map((block) => ({
    id: block.id,
    sets: block.sets,
    ...(block.format ? { format: block.format } : {}),
    ...timingOf(block),
    items: [...block.items]
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "pl"))
      .map((item) => ({ id: item.id, name: item.name, muscle: item.muscle, sets: item.sets, reps: item.reps })),
  }));
  return {
    id: detail.id,
    trainedAt: detail.trainedAt,
    note: detail.note,
    blocks,
    items: blocks.flatMap((block) => block.items),
  };
}

function copiedBlock(block: CopiedBlock, sortOrder: number): TrainingBlock {
  const format = block.format ? cleanFormat(block.format) : undefined;
  const { plan, ...timing } = block;
  return {
    id: block.clientId,
    sets: optionalText(block.sets, 24, "Serie"),
    sortOrder,
    ...(format ? { format } : {}),
    ...timingOf(timing),
    ...(plan ? { plan: requirePlan(plan) } : {}),
    items: block.items.map((item, index) => ({
      id: item.clientId,
      name: requiredText(item.name, 2, 80, "Nazwa ćwiczenia"),
      muscle: asMuscle(item.muscle),
      sets: optionalText(item.sets, 24, "Serie"),
      reps: optionalText(item.reps, 40, "Powtórzenia"),
      note: optionalText(item.note, 280, "Notatka"),
      sortOrder: index,
      ...(item.exampleExerciseId ? { exampleExerciseId: item.exampleExerciseId } : {}),
    })),
  };
}

function findItem(snapshot: TrainingSnapshot, itemId: string) {
  for (const slot of snapshot.board ?? []) {
    for (const session of slot.sessions) {
      const detail = snapshot.details[session.id] ?? detailFromBoard(snapshot.board ?? [], session.id);
      const block = detail?.blocks.find((item) => item.items.some((row) => row.id === itemId));
      const item = block?.items.find((row) => row.id === itemId);
      if (detail && block && item) return { detail, block, item };
    }
  }
  return null;
}

function sessionIdForItem(snapshot: TrainingSnapshot, itemId: string) {
  return findItem(snapshot, itemId)?.detail.id ?? null;
}

function sessionIdForBlock(snapshot: TrainingSnapshot, blockId: string) {
  for (const slot of snapshot.board ?? []) {
    for (const session of slot.sessions) {
      if (session.blocks.some((block) => block.id === blockId)) return session.id;
      if (snapshot.details[session.id]?.blocks.some((block) => block.id === blockId)) return session.id;
    }
  }
  return null;
}

function sortSlots(slots: TrainingSlot[]) {
  return [...slots].sort((a, b) => a.weekday - b.weekday || a.time.localeCompare(b.time));
}

function sortSessions(sessions: TrainingSession[]) {
  return [...sessions].sort((a, b) => b.trainedAt - a.trainedAt);
}

function timingOf(block: { workSec?: number; restSec?: number; prepareSec?: number; plan?: PlanStep[] }) {
  return {
    ...(block.workSec !== undefined ? { workSec: block.workSec } : {}),
    ...(block.restSec !== undefined ? { restSec: block.restSec } : {}),
    ...(block.prepareSec !== undefined ? { prepareSec: block.prepareSec } : {}),
    ...(block.plan ? { plan: block.plan } : {}),
  };
}

function requirePlan(plan: PlanStep[]) {
  const clean = sanitizePlan(plan);
  if (!clean) throw new TrainingInputError(planIssue(plan) ?? "Ułóż sekwencję jeszcze raz.");
  return clean;
}

function clock(value: string) {
  const match = timePattern.exec(value.trim());
  if (!match) throw new TrainingInputError("Godzina musi być w formacie HH:MM.");
  return `${match[1]}:${match[2]}`;
}

function trainedAtValue(value: number) {
  if (!Number.isFinite(value) || value < earliest || value > latest) {
    throw new TrainingInputError("Podaj prawidłową datę treningu.");
  }
  return value;
}

function cleanFormat(value: string | undefined) {
  if (!value || value === "seria") return undefined;
  if (!blockFormats.has(value)) throw new TrainingInputError("Nieznany rodzaj treningu.");
  return value;
}

function secondsField(value: number | null, max: number, label: string) {
  if (value === null) return undefined;
  if (!Number.isInteger(value) || value < 0 || value > max) {
    throw new TrainingInputError(`${label} musi być liczbą od 0 do ${max}.`);
  }
  return value;
}

function requiredText(value: string, min: number, max: number, label: string) {
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (trimmed.length < min || trimmed.length > max) {
    throw new TrainingInputError(`${label} musi mieć od ${min} do ${max} znaków.`);
  }
  return trimmed;
}

function optionalText(value: string, max: number, label: string) {
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (trimmed.length > max) throw new TrainingInputError(`${label} może mieć najwyżej ${max} znaków.`);
  return trimmed;
}

function asMuscle(value: string): MuscleId {
  const muscle = muscleIds.find((item) => item === value);
  if (!muscle) throw new TrainingInputError("Wybierz partię mięśniową.");
  return muscle;
}

function rewriteIds<T>(value: T, map: Map<string, string>): T {
  if (typeof value === "string") return (map.get(value) ?? value) as T;
  if (Array.isArray(value)) return value.map((item) => rewriteIds(item, map)) as T;
  if (value && typeof value === "object") {
    const next: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      next[map.get(key) ?? key] = rewriteIds(item, map);
    }
    return next as T;
  }
  return value;
}
