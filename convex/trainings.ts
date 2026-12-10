import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { internalMutation, mutation, query } from "./_generated/server";
import { requireAdmin } from "./lib/guard";
import { muscleValue, type MuscleId } from "./lib/muscles";
import { optionalText, requiredText } from "./lib/text";
import { weekdayValue } from "./lib/weekdays";
import { timerPlanValue, trainingDetailView, trainingSlotView } from "./validators";
import type { Infer } from "convex/values";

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

type ReadCtx = QueryCtx | MutationCtx;

function blockFormat(value: string | undefined) {
  if (!value || value === "seria") return undefined;
  if (!blockFormats.has(value)) {
    throw new ConvexError("Nieznany rodzaj treningu.");
  }
  return value;
}

function presetSets(format: string | undefined) {
  if (!format) return "";
  return blockPresetSets[format] ?? "";
}

function clock(value: string) {
  const match = timePattern.exec(value.trim());
  if (!match) {
    throw new ConvexError("Godzina musi być w formacie HH:MM.");
  }
  return `${match[1]}:${match[2]}`;
}

function trainedAtValue(value: number) {
  if (!Number.isFinite(value) || value < earliest || value > latest) {
    throw new ConvexError("Podaj prawidłową datę treningu.");
  }
  return value;
}

function presentItem(item: {
  _id: Id<"trainingItems">;
  name: string;
  muscle: MuscleId;
  sets: string;
  reps: string;
  note: string;
  sortOrder: number;
  exampleExerciseId?: Id<"exampleExercises">;
}) {
  return {
    id: item._id,
    name: item.name,
    muscle: item.muscle,
    sets: item.sets,
    reps: item.reps,
    note: item.note,
    sortOrder: item.sortOrder,
    ...(item.exampleExerciseId ? { exampleExerciseId: item.exampleExerciseId } : {}),
  };
}

function compareItems(a: { sortOrder: number; name: string }, b: { sortOrder: number; name: string }) {
  return a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "pl");
}

async function itemsFor(ctx: ReadCtx, sessionId: Id<"trainingSessions">) {
  const items = await ctx.db
    .query("trainingItems")
    .withIndex("by_session", (q) => q.eq("sessionId", sessionId))
    .take(100);
  return items.sort(compareItems);
}

async function itemsForBlock(ctx: ReadCtx, blockId: Id<"trainingBlocks">) {
  const items = await ctx.db
    .query("trainingItems")
    .withIndex("by_block", (q) => q.eq("blockId", blockId))
    .take(100);
  return items.sort(compareItems);
}

async function blocksFor(ctx: ReadCtx, sessionId: Id<"trainingSessions">) {
  const blocks = await ctx.db
    .query("trainingBlocks")
    .withIndex("by_session", (q) => q.eq("sessionId", sessionId))
    .take(50);
  return blocks.sort((a, b) => a.sortOrder - b.sortOrder);
}

type TimerPlan = Infer<typeof timerPlanValue>;

function timingFields(block: { workSec?: number; restSec?: number; prepareSec?: number; plan?: TimerPlan }) {
  return {
    ...(block.workSec !== undefined ? { workSec: block.workSec } : {}),
    ...(block.restSec !== undefined ? { restSec: block.restSec } : {}),
    ...(block.prepareSec !== undefined ? { prepareSec: block.prepareSec } : {}),
    ...(block.plan ? { plan: block.plan } : {}),
  };
}

function secondsField(value: number | null, max: number, label: string) {
  if (value === null) return undefined;
  if (!Number.isInteger(value) || value < 0 || value > max) {
    throw new ConvexError(`${label} musi być liczbą od 0 do ${max}.`);
  }
  return value;
}

function cleanPlan(plan: TimerPlan) {
  try {
    countPlanPhases(plan, 0);
  } catch (error) {
    throw new ConvexError(error instanceof Error ? error.message : "Ułóż sekwencję jeszcze raz.");
  }
  return plan;
}

function countPlanPhases(list: ReadonlyArray<{ kind: string; sec?: number; count?: number; steps?: readonly { kind: string; sec?: number; count?: number; steps?: readonly { kind: string; sec?: number }[] }[] }>, depth: number) {
  if (list.length === 0) throw new Error(depth === 0 ? "Dodaj choć jeden krok." : "Uzupełnij puste powtórzenia.");
  if (list.length > 24) throw new Error("Za dużo kroków.");
  let total = 0;
  for (const step of list) {
    if (step.kind === "repeat") {
      if (depth >= 2) throw new Error("Powtórzenie może mieć tylko jeden poziom wewnątrz.");
      if (typeof step.count !== "number" || !Number.isInteger(step.count) || step.count < 1 || step.count > 99) {
        throw new Error("Liczba powtórzeń musi być od 1 do 99.");
      }
      total += countPlanPhases(step.steps ?? [], depth + 1) * step.count;
    } else if (step.kind === "prepare" || step.kind === "work" || step.kind === "rest" || step.kind === "timer" || step.kind === "stopwatch") {
      const sec = step.sec;
      const open = step.kind === "work" || step.kind === "stopwatch";
      if (typeof sec !== "number" || !Number.isInteger(sec) || sec > 3599 || sec < (open ? 0 : 1)) {
        throw new Error("Czas kroku jest poza zakresem.");
      }
      total += 1;
    } else {
      throw new Error("Nieznany krok.");
    }
    if (total > 500) throw new Error("Za dużo faz w tej sekwencji.");
  }
  return total;
}

function groupedBlocks<
  T extends { _id: Id<"trainingItems">; blockId?: Id<"trainingBlocks">; sortOrder: number; name: string },
>(
  blocks: {
    _id: Id<"trainingBlocks">;
    sets: string;
    sortOrder: number;
    format?: string;
    workSec?: number;
    restSec?: number;
    prepareSec?: number;
    plan?: TimerPlan;
  }[],
  items: T[],
) {
  const used = new Set<string>();
  const groups = blocks.map((block) => {
    const rows = items.filter((item) => item.blockId === block._id);
    for (const row of rows) used.add(row._id);
    return { block, items: rows };
  });
  const orphans = items.filter((item) => !used.has(item._id));
  if (orphans.length > 0 && groups.length > 0) {
    groups[0] = {
      block: groups[0].block,
      items: [...groups[0].items, ...orphans].sort(compareItems),
    };
  }
  return groups;
}

function lineSummary(item: { _id: Id<"trainingItems">; name: string; muscle: MuscleId; sets: string; reps: string }) {
  return {
    id: item._id,
    name: item.name,
    muscle: item.muscle,
    sets: item.sets,
    reps: item.reps,
  };
}

async function requireSlot(ctx: ReadCtx, slotId: Id<"trainingSlots">) {
  const slot = await ctx.db.get("trainingSlots", slotId);
  if (slot === null) {
    throw new ConvexError("Nie znaleziono tej godziny treningu.");
  }
  return slot;
}

async function requireSession(ctx: ReadCtx, sessionId: Id<"trainingSessions">) {
  const session = await ctx.db.get("trainingSessions", sessionId);
  if (session === null) {
    throw new ConvexError("Nie znaleziono treningu.");
  }
  return session;
}

async function assertSlotFree(
  ctx: ReadCtx,
  weekday: 1 | 2 | 3 | 4 | 5 | 6 | 7,
  time: string,
  except?: Id<"trainingSlots">,
) {
  const existing = await ctx.db
    .query("trainingSlots")
    .withIndex("by_weekday_and_time", (q) => q.eq("weekday", weekday).eq("time", time))
    .unique();
  if (existing && existing._id !== except) {
    throw new ConvexError("Ta godzina w tym dniu już istnieje.");
  }
}

async function assertDateFree(
  ctx: ReadCtx,
  slotId: Id<"trainingSlots">,
  trainedAt: number,
  except?: Id<"trainingSessions">,
) {
  const existing = await ctx.db
    .query("trainingSessions")
    .withIndex("by_slot_and_date", (q) => q.eq("slotId", slotId).eq("trainedAt", trainedAt))
    .unique();
  if (existing && existing._id !== except) {
    throw new ConvexError("Ten dzień jest już zapisany w tej godzinie.");
  }
}

async function deleteItems(ctx: MutationCtx, sessionId: Id<"trainingSessions">) {
  for (let round = 0; round < 20; round += 1) {
    const items = await ctx.db
      .query("trainingItems")
      .withIndex("by_session", (q) => q.eq("sessionId", sessionId))
      .take(50);
    if (items.length === 0) return;
    for (const item of items) {
      await ctx.db.delete("trainingItems", item._id);
    }
    if (items.length < 50) return;
  }
  throw new ConvexError("Nie udało się usunąć wszystkich ćwiczeń treningu.");
}

async function deleteSession(ctx: MutationCtx, sessionId: Id<"trainingSessions">) {
  await deleteItems(ctx, sessionId);
  const blocks = await blocksFor(ctx, sessionId);
  for (const block of blocks) {
    await ctx.db.delete("trainingBlocks", block._id);
  }
  await ctx.db.delete("trainingSessions", sessionId);
}

async function requireBlock(ctx: ReadCtx, blockId: Id<"trainingBlocks">) {
  const block = await ctx.db.get("trainingBlocks", blockId);
  if (block === null) {
    throw new ConvexError("Nie znaleziono pakietu.");
  }
  return block;
}

async function ensureSessionBlocks(
  ctx: MutationCtx,
  session: { _id: Id<"trainingSessions">; sets?: string },
) {
  let blocks = await blocksFor(ctx, session._id);
  if (blocks.length === 0) {
    await ctx.db.insert("trainingBlocks", {
      sessionId: session._id,
      sets: session.sets ?? "",
      sortOrder: 0,
    });
    blocks = await blocksFor(ctx, session._id);
  }
  const target = blocks[0];
  if (!target) return;
  const items = await itemsFor(ctx, session._id);
  for (const item of items) {
    if (item.blockId === undefined) {
      await ctx.db.patch("trainingItems", item._id, { blockId: target._id });
    }
  }
}

async function ensureAllBlocks(ctx: MutationCtx) {
  const sessions = await ctx.db.query("trainingSessions").take(200);
  for (const session of sessions) {
    await ensureSessionBlocks(ctx, session);
  }
}

async function deleteBlock(ctx: MutationCtx, blockId: Id<"trainingBlocks">) {
  for (let round = 0; round < 20; round += 1) {
    const items = await ctx.db
      .query("trainingItems")
      .withIndex("by_block", (q) => q.eq("blockId", blockId))
      .take(50);
    if (items.length === 0) break;
    for (const item of items) {
      await ctx.db.delete("trainingItems", item._id);
    }
    if (items.length < 50) break;
  }
  const remaining = await ctx.db
    .query("trainingItems")
    .withIndex("by_block", (q) => q.eq("blockId", blockId))
    .take(1);
  if (remaining.length > 0) {
    throw new ConvexError("Nie udało się usunąć ćwiczeń pakietu.");
  }
  const block = await ctx.db.get("trainingBlocks", blockId);
  if (block) await ctx.db.delete("trainingBlocks", block._id);
}

export const board = query({
  args: {},
  returns: v.array(trainingSlotView),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const slots = await ctx.db.query("trainingSlots").withIndex("by_weekday_and_time").take(100);
    const sorted = slots.sort((a, b) => a.weekday - b.weekday || a.time.localeCompare(b.time));
    const rows = [];
    for (const slot of sorted) {
      const sessions = await ctx.db
        .query("trainingSessions")
        .withIndex("by_slot_and_date", (q) => q.eq("slotId", slot._id))
        .take(200);
      const summaries = [];
      for (const session of sessions) {
        const items = await itemsFor(ctx, session._id);
        const groups = groupedBlocks(await blocksFor(ctx, session._id), items);
        summaries.push({
          id: session._id,
          trainedAt: session.trainedAt,
          note: session.note,
          blocks: groups.map(({ block, items: rows }) => ({
            id: block._id,
            sets: block.sets,
            ...(block.format ? { format: block.format } : {}),
            ...timingFields(block),
            items: rows.map(lineSummary),
          })),
          items: items.map(lineSummary),
        });
      }
      summaries.sort((a, b) => b.trainedAt - a.trainedAt);
      rows.push({
        id: slot._id,
        weekday: slot.weekday,
        time: slot.time,
        note: slot.note,
        sessions: summaries,
      });
    }
    return rows;
  },
});

export const sessionDetail = query({
  args: { sessionId: v.id("trainingSessions") },
  returns: v.union(trainingDetailView, v.null()),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const session = await ctx.db.get("trainingSessions", args.sessionId);
    if (session === null) return null;
    const slot = await ctx.db.get("trainingSlots", session.slotId);
    if (slot === null) return null;
    const items = await itemsFor(ctx, session._id);
    const groups = groupedBlocks(await blocksFor(ctx, session._id), items);
    return {
      id: session._id,
      slotId: slot._id,
      weekday: slot.weekday,
      time: slot.time,
      slotNote: slot.note,
      trainedAt: session.trainedAt,
      note: session.note,
      blocks: groups.map(({ block, items: rows }) => ({
        id: block._id,
        sets: block.sets,
        ...(block.format ? { format: block.format } : {}),
        ...timingFields(block),
        sortOrder: block.sortOrder,
        items: rows.map(presentItem),
      })),
    };
  },
});

export const createSlot = mutation({
  args: { weekday: weekdayValue, time: v.string(), note: v.string() },
  returns: v.id("trainingSlots"),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const time = clock(args.time);
    await assertSlotFree(ctx, args.weekday, time);
    return await ctx.db.insert("trainingSlots", {
      weekday: args.weekday,
      time,
      note: optionalText(args.note, 120, "Notatka"),
    });
  },
});

export const updateSlot = mutation({
  args: {
    slotId: v.id("trainingSlots"),
    weekday: weekdayValue,
    time: v.string(),
    note: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const slot = await requireSlot(ctx, args.slotId);
    const time = clock(args.time);
    await assertSlotFree(ctx, args.weekday, time, slot._id);
    await ctx.db.patch("trainingSlots", slot._id, {
      weekday: args.weekday,
      time,
      note: optionalText(args.note, 120, "Notatka"),
    });
    return null;
  },
});

export const removeSlot = mutation({
  args: { slotId: v.id("trainingSlots") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const slot = await requireSlot(ctx, args.slotId);
    for (let round = 0; round < 20; round += 1) {
      const sessions = await ctx.db
        .query("trainingSessions")
        .withIndex("by_slot_and_date", (q) => q.eq("slotId", slot._id))
        .take(20);
      if (sessions.length === 0) break;
      for (const session of sessions) {
        await deleteSession(ctx, session._id);
      }
      if (sessions.length < 20) break;
    }
    const remaining = await ctx.db
      .query("trainingSessions")
      .withIndex("by_slot_and_date", (q) => q.eq("slotId", slot._id))
      .take(1);
    if (remaining.length > 0) {
      throw new ConvexError("Nie udało się usunąć wszystkich dat tej godziny.");
    }
    await ctx.db.delete("trainingSlots", slot._id);
    return null;
  },
});

export const createSession = mutation({
  args: { slotId: v.id("trainingSlots"), trainedAt: v.number(), note: v.string() },
  returns: v.id("trainingSessions"),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    await requireSlot(ctx, args.slotId);
    const trainedAt = trainedAtValue(args.trainedAt);
    await assertDateFree(ctx, args.slotId, trainedAt);
    const sessionId = await ctx.db.insert("trainingSessions", {
      slotId: args.slotId,
      trainedAt,
      note: optionalText(args.note, 280, "Notatka"),
      sets: "",
    });
    await ctx.db.insert("trainingBlocks", {
      sessionId,
      sets: "",
      sortOrder: 0,
    });
    return sessionId;
  },
});

export const ensureBlocks = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    await ensureAllBlocks(ctx);
    return null;
  },
});

export const backfillBlocks = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    await ensureAllBlocks(ctx);
    return null;
  },
});

export const createBlock = mutation({
  args: { sessionId: v.id("trainingSessions"), format: v.optional(v.string()) },
  returns: v.id("trainingBlocks"),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    await requireSession(ctx, args.sessionId);
    const blocks = await blocksFor(ctx, args.sessionId);
    const sortOrder = blocks.reduce((max, block) => Math.max(max, block.sortOrder), -1) + 1;
    const format = blockFormat(args.format);
    return await ctx.db.insert("trainingBlocks", {
      sessionId: args.sessionId,
      sets: presetSets(format),
      ...(format ? { format } : {}),
      sortOrder,
    });
  },
});

export const setBlockSets = mutation({
  args: { blockId: v.id("trainingBlocks"), sets: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const block = await requireBlock(ctx, args.blockId);
    await ctx.db.patch("trainingBlocks", block._id, {
      sets: optionalText(args.sets, 24, "Serie"),
    });
    return null;
  },
});

export const setBlockTiming = mutation({
  args: {
    blockId: v.id("trainingBlocks"),
    sets: v.string(),
    format: v.union(v.string(), v.null()),
    workSec: v.union(v.number(), v.null()),
    restSec: v.union(v.number(), v.null()),
    prepareSec: v.union(v.number(), v.null()),
    plan: v.optional(v.union(timerPlanValue, v.null())),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const block = await requireBlock(ctx, args.blockId);
    await ctx.db.patch("trainingBlocks", block._id, {
      sets: optionalText(args.sets, 24, "Serie"),
      format: args.format === null ? undefined : blockFormat(args.format),
      workSec: secondsField(args.workSec, 3599, "Praca"),
      restSec: secondsField(args.restSec, 3599, "Przerwa"),
      prepareSec: secondsField(args.prepareSec, 120, "Przygotowanie"),
      ...(args.plan !== undefined ? { plan: args.plan === null ? undefined : cleanPlan(args.plan) } : {}),
    });
    return null;
  },
});

export const removeBlock = mutation({
  args: { blockId: v.id("trainingBlocks") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    await requireBlock(ctx, args.blockId);
    await deleteBlock(ctx, args.blockId);
    return null;
  },
});

export const updateSession = mutation({
  args: { sessionId: v.id("trainingSessions"), trainedAt: v.number(), note: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const session = await requireSession(ctx, args.sessionId);
    const trainedAt = trainedAtValue(args.trainedAt);
    await assertDateFree(ctx, session.slotId, trainedAt, session._id);
    await ctx.db.patch("trainingSessions", session._id, {
      trainedAt,
      note: optionalText(args.note, 280, "Notatka"),
    });
    return null;
  },
});

export const removeSession = mutation({
  args: { sessionId: v.id("trainingSessions") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const session = await requireSession(ctx, args.sessionId);
    await deleteSession(ctx, session._id);
    return null;
  },
});

function copiedItem(
  sessionId: Id<"trainingSessions">,
  blockId: Id<"trainingBlocks">,
  item: {
    name: string;
    muscle: MuscleId;
    sets: string;
    reps: string;
    note: string;
    exampleExerciseId?: Id<"exampleExercises">;
  },
  sortOrder: number,
) {
  return {
    sessionId,
    blockId,
    name: item.name,
    muscle: item.muscle,
    sets: item.sets,
    reps: item.reps,
    note: item.note,
    sortOrder,
    ...(item.exampleExerciseId ? { exampleExerciseId: item.exampleExerciseId } : {}),
  };
}

export const copyIntoSession = mutation({
  args: {
    sourceSessionId: v.id("trainingSessions"),
    targetSessionId: v.id("trainingSessions"),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    if (args.sourceSessionId === args.targetSessionId) {
      throw new ConvexError("Nie można skopiować treningu do samego siebie.");
    }
    const source = await requireSession(ctx, args.sourceSessionId);
    const target = await requireSession(ctx, args.targetSessionId);
    const groups = groupedBlocks(await blocksFor(ctx, source._id), await itemsFor(ctx, source._id)).filter(
      (group) => group.items.length > 0 || group.block.sets.trim() !== "" || Boolean(group.block.format),
    );
    if (!groups.some((group) => group.items.length > 0)) {
      throw new ConvexError("Ten trening nie ma ćwiczeń.");
    }

    const targetItems = await itemsFor(ctx, target._id);
    if (targetItems.length === 0) {
      for (const block of await blocksFor(ctx, target._id)) {
        await ctx.db.delete("trainingBlocks", block._id);
      }
    }
    const kept = targetItems.length === 0 ? [] : await blocksFor(ctx, target._id);
    let blockOrder = kept.reduce((max, block) => Math.max(max, block.sortOrder), -1) + 1;
    for (const { block, items } of groups) {
      const blockId = await ctx.db.insert("trainingBlocks", {
        sessionId: target._id,
        sets: block.sets,
        ...(block.format ? { format: block.format } : {}),
        ...timingFields(block),
        sortOrder: blockOrder,
      });
      blockOrder += 1;
      for (let index = 0; index < items.length; index += 1) {
        await ctx.db.insert("trainingItems", copiedItem(target._id, blockId, items[index], index));
      }
    }
    return null;
  },
});

export const copyItemIntoSession = mutation({
  args: {
    itemId: v.id("trainingItems"),
    targetSessionId: v.id("trainingSessions"),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const item = await ctx.db.get("trainingItems", args.itemId);
    if (item === null) {
      throw new ConvexError("Nie znaleziono ćwiczenia w treningu.");
    }
    const target = await requireSession(ctx, args.targetSessionId);
    if (item.sessionId === target._id) {
      throw new ConvexError("To ćwiczenie jest już w bieżącym treningu.");
    }
    await ensureSessionBlocks(ctx, target);
    const destination = (await blocksFor(ctx, target._id)).at(-1);
    if (!destination) {
      throw new ConvexError("Nie znaleziono pakietu w bieżącym treningu.");
    }
    await ctx.db.insert("trainingItems", copiedItem(target._id, destination._id, item, await nextSortOrder(ctx, destination._id)));
    return null;
  },
});

async function nextSortOrder(ctx: MutationCtx, blockId: Id<"trainingBlocks">) {
  const items = await itemsForBlock(ctx, blockId);
  return items.reduce((max, item) => Math.max(max, item.sortOrder), -1) + 1;
}

async function blockOnSession(ctx: ReadCtx, sessionId: Id<"trainingSessions">, blockId: Id<"trainingBlocks">) {
  const block = await requireBlock(ctx, blockId);
  if (block.sessionId !== sessionId) {
    throw new ConvexError("Ten pakiet nie należy do tego treningu.");
  }
  return block;
}

export const createItem = mutation({
  args: {
    sessionId: v.id("trainingSessions"),
    blockId: v.id("trainingBlocks"),
    name: v.string(),
    muscle: muscleValue,
    sets: v.string(),
    reps: v.string(),
    note: v.string(),
  },
  returns: v.id("trainingItems"),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    await requireSession(ctx, args.sessionId);
    await blockOnSession(ctx, args.sessionId, args.blockId);
    return await ctx.db.insert("trainingItems", {
      sessionId: args.sessionId,
      blockId: args.blockId,
      name: requiredText(args.name, 2, 80, "Nazwa ćwiczenia"),
      muscle: args.muscle,
      sets: optionalText(args.sets, 24, "Serie"),
      reps: optionalText(args.reps, 40, "Powtórzenia"),
      note: optionalText(args.note, 280, "Notatka"),
      sortOrder: await nextSortOrder(ctx, args.blockId),
    });
  },
});

export const addFromExample = mutation({
  args: {
    sessionId: v.id("trainingSessions"),
    blockId: v.id("trainingBlocks"),
    exampleExerciseId: v.id("exampleExercises"),
  },
  returns: v.id("trainingItems"),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    await requireSession(ctx, args.sessionId);
    await blockOnSession(ctx, args.sessionId, args.blockId);
    const example = await ctx.db.get("exampleExercises", args.exampleExerciseId);
    if (example === null) {
      throw new ConvexError("Nie znaleziono ćwiczenia w bibliotece.");
    }
    return await ctx.db.insert("trainingItems", {
      sessionId: args.sessionId,
      blockId: args.blockId,
      name: example.name,
      muscle: example.muscle,
      sets: "",
      reps: "",
      note: "",
      sortOrder: await nextSortOrder(ctx, args.blockId),
      exampleExerciseId: example._id,
    });
  },
});

export const updateItem = mutation({
  args: {
    itemId: v.id("trainingItems"),
    name: v.string(),
    muscle: muscleValue,
    sets: v.string(),
    reps: v.string(),
    note: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const item = await ctx.db.get("trainingItems", args.itemId);
    if (item === null) {
      throw new ConvexError("Nie znaleziono ćwiczenia w treningu.");
    }
    await ctx.db.patch("trainingItems", item._id, {
      name: requiredText(args.name, 2, 80, "Nazwa ćwiczenia"),
      muscle: args.muscle,
      sets: optionalText(args.sets, 24, "Serie"),
      reps: optionalText(args.reps, 40, "Powtórzenia"),
      note: optionalText(args.note, 280, "Notatka"),
    });
    return null;
  },
});

export const removeItem = mutation({
  args: { itemId: v.id("trainingItems") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const item = await ctx.db.get("trainingItems", args.itemId);
    if (item === null) {
      throw new ConvexError("Nie znaleziono ćwiczenia w treningu.");
    }
    await ctx.db.delete("trainingItems", item._id);
    return null;
  },
});

export const moveItem = mutation({
  args: {
    itemId: v.id("trainingItems"),
    direction: v.union(v.literal("up"), v.literal("down")),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const item = await ctx.db.get("trainingItems", args.itemId);
    if (item === null) {
      throw new ConvexError("Nie znaleziono ćwiczenia w treningu.");
    }
    if (item.blockId === undefined) {
      throw new ConvexError("To ćwiczenie nie jest w pakiecie.");
    }
    const items = await itemsForBlock(ctx, item.blockId);
    const index = items.findIndex((row) => row._id === item._id);
    const swap = args.direction === "up" ? index - 1 : index + 1;
    if (index < 0 || swap < 0 || swap >= items.length) {
      return null;
    }
    const next = items.slice();
    const [moved] = next.splice(index, 1);
    next.splice(swap, 0, moved);
    for (let position = 0; position < next.length; position += 1) {
      if (next[position].sortOrder !== position) {
        await ctx.db.patch("trainingItems", next[position]._id, { sortOrder: position });
      }
    }
    return null;
  },
});

export const reorderItem = mutation({
  args: {
    itemId: v.id("trainingItems"),
    toIndex: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const item = await ctx.db.get("trainingItems", args.itemId);
    if (item === null) {
      throw new ConvexError("Nie znaleziono ćwiczenia w treningu.");
    }
    if (item.blockId === undefined) {
      throw new ConvexError("To ćwiczenie nie jest w pakiecie.");
    }
    const items = await itemsForBlock(ctx, item.blockId);
    const index = items.findIndex((row) => row._id === item._id);
    if (index < 0) return null;
    const next = items.slice();
    const [moved] = next.splice(index, 1);
    const target = Math.max(0, Math.min(Math.trunc(args.toIndex), next.length));
    next.splice(target, 0, moved);
    for (let position = 0; position < next.length; position += 1) {
      if (next[position].sortOrder !== position) {
        await ctx.db.patch("trainingItems", next[position]._id, { sortOrder: position });
      }
    }
    return null;
  },
});

const offlineItem = v.object({
  clientId: v.string(),
  name: v.string(),
  muscle: muscleValue,
  sets: v.string(),
  reps: v.string(),
  note: v.string(),
  exampleExerciseId: v.optional(v.string()),
});

const offlineBlock = v.object({
  clientId: v.string(),
  sets: v.string(),
  format: v.optional(v.string()),
  workSec: v.optional(v.number()),
  restSec: v.optional(v.number()),
  prepareSec: v.optional(v.number()),
  plan: v.optional(timerPlanValue),
  items: v.array(offlineItem),
});

const offlineOp = v.union(
  v.object({ kind: v.literal("createSlot"), clientId: v.string(), weekday: weekdayValue, time: v.string(), note: v.string() }),
  v.object({
    kind: v.literal("updateSlot"),
    clientId: v.string(),
    slotId: v.string(),
    weekday: weekdayValue,
    time: v.string(),
    note: v.string(),
  }),
  v.object({ kind: v.literal("removeSlot"), clientId: v.string(), slotId: v.string() }),
  v.object({
    kind: v.literal("createSession"),
    clientId: v.string(),
    blockClientId: v.string(),
    slotId: v.string(),
    trainedAt: v.number(),
    note: v.string(),
  }),
  v.object({ kind: v.literal("createBlock"), clientId: v.string(), sessionId: v.string(), format: v.optional(v.string()) }),
  v.object({ kind: v.literal("setBlockSets"), clientId: v.string(), blockId: v.string(), sets: v.string() }),
  v.object({
    kind: v.literal("setBlockTiming"),
    clientId: v.string(),
    blockId: v.string(),
    sets: v.string(),
    format: v.union(v.string(), v.null()),
    workSec: v.union(v.number(), v.null()),
    restSec: v.union(v.number(), v.null()),
    prepareSec: v.union(v.number(), v.null()),
    plan: v.optional(v.union(timerPlanValue, v.null())),
  }),
  v.object({ kind: v.literal("removeBlock"), clientId: v.string(), blockId: v.string() }),
  v.object({
    kind: v.literal("createItem"),
    clientId: v.string(),
    sessionId: v.string(),
    blockId: v.string(),
    name: v.string(),
    muscle: muscleValue,
    sets: v.string(),
    reps: v.string(),
    note: v.string(),
  }),
  v.object({
    kind: v.literal("updateItem"),
    clientId: v.string(),
    itemId: v.string(),
    name: v.string(),
    muscle: muscleValue,
    sets: v.string(),
    reps: v.string(),
    note: v.string(),
  }),
  v.object({ kind: v.literal("removeItem"), clientId: v.string(), itemId: v.string() }),
  v.object({ kind: v.literal("reorderItem"), clientId: v.string(), itemId: v.string(), toIndex: v.number() }),
  v.object({
    kind: v.literal("moveItem"),
    clientId: v.string(),
    itemId: v.string(),
    toBlockId: v.string(),
    toIndex: v.number(),
  }),
  v.object({ kind: v.literal("reorderBlock"), clientId: v.string(), blockId: v.string(), toIndex: v.number() }),
  v.object({
    kind: v.literal("copyIntoSession"),
    clientId: v.string(),
    sourceSessionId: v.string(),
    targetSessionId: v.string(),
    replaceEmpty: v.boolean(),
    blocks: v.array(offlineBlock),
  }),
  v.object({
    kind: v.literal("copyItemIntoSession"),
    clientId: v.string(),
    sourceSessionId: v.string(),
    targetSessionId: v.string(),
    blockId: v.string(),
    name: v.string(),
    muscle: muscleValue,
    sets: v.string(),
    reps: v.string(),
    note: v.string(),
    exampleExerciseId: v.optional(v.string()),
  }),
);

export const pushOffline = mutation({
  args: { ops: v.array(offlineOp) },
  returns: v.object({
    applied: v.array(v.object({ clientId: v.string(), serverId: v.optional(v.string()) })),
    failed: v.optional(v.object({ clientId: v.string(), message: v.string() })),
  }),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const ids = new Map<string, string>();
    const applied: { clientId: string; serverId?: string }[] = [];
    for (const op of args.ops) {
      try {
        await applyOfflineOp(ctx, ids, applied, op);
      } catch (error) {
        const message = offlineFailure(error);
        if (message === null) throw error;
        return { applied, failed: { clientId: op.clientId, message } };
      }
    }
    return { applied };
  },
});

function offlineFailure(error: unknown) {
  if (!(error instanceof ConvexError)) return null;
  const message = typeof error.data === "string" ? error.data : "Nie udało się zapisać zmian.";
  if (message.startsWith("Nie udało się usunąć")) return null;
  return message;
}

function resolveOfflineId<TableName extends "trainingSlots" | "trainingSessions" | "trainingBlocks" | "trainingItems" | "exampleExercises">(
  ctx: MutationCtx,
  table: TableName,
  ids: Map<string, string>,
  ref: string,
) {
  const value = ids.get(ref) ?? ref;
  if (value.startsWith("local:")) {
    throw new ConvexError("Nie znaleziono powiązanego zapisu.");
  }
  const id = ctx.db.normalizeId(table, value);
  if (id === null) throw new ConvexError("Nie znaleziono powiązanego zapisu.");
  return id;
}

async function applyOfflineOp(
  ctx: MutationCtx,
  ids: Map<string, string>,
  applied: { clientId: string; serverId?: string }[],
  op: {
    kind: string;
    clientId: string;
    weekday?: 1 | 2 | 3 | 4 | 5 | 6 | 7;
    time?: string;
    note?: string;
    slotId?: string;
    blockClientId?: string;
    sessionId?: string;
    trainedAt?: number;
    format?: string | null;
    blockId?: string;
    sets?: string;
    workSec?: number | null;
    restSec?: number | null;
    prepareSec?: number | null;
    plan?: TimerPlan | null;
    name?: string;
    muscle?: MuscleId;
    reps?: string;
    itemId?: string;
    toBlockId?: string;
    toIndex?: number;
    sourceSessionId?: string;
    targetSessionId?: string;
    replaceEmpty?: boolean;
    blocks?: {
      clientId: string;
      sets: string;
      format?: string;
      workSec?: number;
      restSec?: number;
      prepareSec?: number;
      plan?: TimerPlan;
      items: {
        clientId: string;
        name: string;
        muscle: MuscleId;
        sets: string;
        reps: string;
        note: string;
        exampleExerciseId?: string;
      }[];
    }[];
    exampleExerciseId?: string;
  },
) {
  switch (op.kind) {
    case "createSlot": {
      const time = clock(op.time ?? "");
      const weekday = op.weekday;
      if (weekday === undefined) throw new ConvexError("Wybierz dzień tygodnia.");
      await assertSlotFree(ctx, weekday, time);
      const slotId = await ctx.db.insert("trainingSlots", {
        weekday,
        time,
        note: optionalText(op.note ?? "", 120, "Notatka"),
      });
      ids.set(op.clientId, slotId);
      applied.push({ clientId: op.clientId, serverId: slotId });
      return;
    }
    case "updateSlot": {
      const slotId = resolveOfflineId(ctx, "trainingSlots", ids, op.slotId ?? "");
      const slot = await requireSlot(ctx, slotId);
      const time = clock(op.time ?? "");
      const weekday = op.weekday;
      if (weekday === undefined) throw new ConvexError("Wybierz dzień tygodnia.");
      await assertSlotFree(ctx, weekday, time, slot._id);
      await ctx.db.patch("trainingSlots", slot._id, {
        weekday,
        time,
        note: optionalText(op.note ?? "", 120, "Notatka"),
      });
      applied.push({ clientId: op.clientId });
      return;
    }
    case "removeSlot": {
      const slotId = resolveOfflineId(ctx, "trainingSlots", ids, op.slotId ?? "");
      const slot = await requireSlot(ctx, slotId);
      for (let round = 0; round < 20; round += 1) {
        const sessions = await ctx.db
          .query("trainingSessions")
          .withIndex("by_slot_and_date", (q) => q.eq("slotId", slot._id))
          .take(20);
        if (sessions.length === 0) break;
        for (const session of sessions) await deleteSession(ctx, session._id);
        if (sessions.length < 20) break;
      }
      const remaining = await ctx.db
        .query("trainingSessions")
        .withIndex("by_slot_and_date", (q) => q.eq("slotId", slot._id))
        .take(1);
      if (remaining.length > 0) throw new ConvexError("Nie udało się usunąć wszystkich dat tej godziny.");
      await ctx.db.delete("trainingSlots", slot._id);
      applied.push({ clientId: op.clientId });
      return;
    }
    case "createSession": {
      const slotId = resolveOfflineId(ctx, "trainingSlots", ids, op.slotId ?? "");
      await requireSlot(ctx, slotId);
      const trainedAt = trainedAtValue(op.trainedAt ?? Number.NaN);
      await assertDateFree(ctx, slotId, trainedAt);
      const sessionId = await ctx.db.insert("trainingSessions", {
        slotId,
        trainedAt,
        note: optionalText(op.note ?? "", 280, "Notatka"),
        sets: "",
      });
      const blockId = await ctx.db.insert("trainingBlocks", { sessionId, sets: "", sortOrder: 0 });
      ids.set(op.clientId, sessionId);
      if (op.blockClientId) ids.set(op.blockClientId, blockId);
      applied.push({ clientId: op.clientId, serverId: sessionId });
      if (op.blockClientId) applied.push({ clientId: op.blockClientId, serverId: blockId });
      return;
    }
    case "createBlock": {
      const sessionId = resolveOfflineId(ctx, "trainingSessions", ids, op.sessionId ?? "");
      await requireSession(ctx, sessionId);
      const blocks = await blocksFor(ctx, sessionId);
      const sortOrder = blocks.reduce((max, block) => Math.max(max, block.sortOrder), -1) + 1;
      const format = blockFormat(op.format ?? undefined);
      const blockId = await ctx.db.insert("trainingBlocks", {
        sessionId,
        sets: presetSets(format),
        ...(format ? { format } : {}),
        sortOrder,
      });
      ids.set(op.clientId, blockId);
      applied.push({ clientId: op.clientId, serverId: blockId });
      return;
    }
    case "setBlockSets": {
      const blockId = resolveOfflineId(ctx, "trainingBlocks", ids, op.blockId ?? "");
      const block = await requireBlock(ctx, blockId);
      await ctx.db.patch("trainingBlocks", block._id, { sets: optionalText(op.sets ?? "", 24, "Serie") });
      applied.push({ clientId: op.clientId });
      return;
    }
    case "setBlockTiming": {
      const blockId = resolveOfflineId(ctx, "trainingBlocks", ids, op.blockId ?? "");
      const block = await requireBlock(ctx, blockId);
      await ctx.db.patch("trainingBlocks", block._id, {
        sets: optionalText(op.sets ?? "", 24, "Serie"),
        format: op.format === null || op.format === undefined ? undefined : blockFormat(op.format),
        workSec: secondsField(op.workSec ?? null, 3599, "Praca"),
        restSec: secondsField(op.restSec ?? null, 3599, "Przerwa"),
        prepareSec: secondsField(op.prepareSec ?? null, 120, "Przygotowanie"),
        ...(op.plan !== undefined ? { plan: op.plan === null ? undefined : cleanPlan(op.plan) } : {}),
      });
      applied.push({ clientId: op.clientId });
      return;
    }
    case "removeBlock": {
      const blockId = resolveOfflineId(ctx, "trainingBlocks", ids, op.blockId ?? "");
      await requireBlock(ctx, blockId);
      await deleteBlock(ctx, blockId);
      applied.push({ clientId: op.clientId });
      return;
    }
    case "createItem": {
      const sessionId = resolveOfflineId(ctx, "trainingSessions", ids, op.sessionId ?? "");
      const blockId = resolveOfflineId(ctx, "trainingBlocks", ids, op.blockId ?? "");
      await requireSession(ctx, sessionId);
      await blockOnSession(ctx, sessionId, blockId);
      const itemId = await ctx.db.insert("trainingItems", {
        sessionId,
        blockId,
        name: requiredText(op.name ?? "", 2, 80, "Nazwa ćwiczenia"),
        muscle: op.muscle ?? "caleCialo",
        sets: optionalText(op.sets ?? "", 24, "Serie"),
        reps: optionalText(op.reps ?? "", 40, "Powtórzenia"),
        note: optionalText(op.note ?? "", 280, "Notatka"),
        sortOrder: await nextSortOrder(ctx, blockId),
      });
      ids.set(op.clientId, itemId);
      applied.push({ clientId: op.clientId, serverId: itemId });
      return;
    }
    case "updateItem": {
      const itemId = resolveOfflineId(ctx, "trainingItems", ids, op.itemId ?? "");
      const item = await ctx.db.get("trainingItems", itemId);
      if (item === null) throw new ConvexError("Nie znaleziono ćwiczenia w treningu.");
      await ctx.db.patch("trainingItems", item._id, {
        name: requiredText(op.name ?? "", 2, 80, "Nazwa ćwiczenia"),
        muscle: op.muscle ?? item.muscle,
        sets: optionalText(op.sets ?? "", 24, "Serie"),
        reps: optionalText(op.reps ?? "", 40, "Powtórzenia"),
        note: optionalText(op.note ?? "", 280, "Notatka"),
      });
      applied.push({ clientId: op.clientId });
      return;
    }
    case "removeItem": {
      const itemId = resolveOfflineId(ctx, "trainingItems", ids, op.itemId ?? "");
      const item = await ctx.db.get("trainingItems", itemId);
      if (item === null) throw new ConvexError("Nie znaleziono ćwiczenia w treningu.");
      await ctx.db.delete("trainingItems", item._id);
      applied.push({ clientId: op.clientId });
      return;
    }
    case "reorderItem": {
      const itemId = resolveOfflineId(ctx, "trainingItems", ids, op.itemId ?? "");
      const item = await ctx.db.get("trainingItems", itemId);
      if (item === null) throw new ConvexError("Nie znaleziono ćwiczenia w treningu.");
      if (item.blockId === undefined) throw new ConvexError("To ćwiczenie nie jest w pakiecie.");
      const items = await itemsForBlock(ctx, item.blockId);
      const index = items.findIndex((row) => row._id === item._id);
      if (index >= 0) {
        const next = items.slice();
        const [moved] = next.splice(index, 1);
        const target = Math.max(0, Math.min(Math.trunc(op.toIndex ?? index), next.length));
        if (moved) next.splice(target, 0, moved);
        for (let position = 0; position < next.length; position += 1) {
          if (next[position].sortOrder !== position) {
            await ctx.db.patch("trainingItems", next[position]._id, { sortOrder: position });
          }
        }
      }
      applied.push({ clientId: op.clientId });
      return;
    }
    case "moveItem": {
      const itemId = resolveOfflineId(ctx, "trainingItems", ids, op.itemId ?? "");
      const item = await ctx.db.get("trainingItems", itemId);
      if (item === null) throw new ConvexError("Nie znaleziono ćwiczenia w treningu.");
      if (item.blockId === undefined) throw new ConvexError("To ćwiczenie nie jest w pakiecie.");
      const toBlockId = resolveOfflineId(ctx, "trainingBlocks", ids, op.toBlockId ?? "");
      const toBlock = await requireBlock(ctx, toBlockId);
      const fromBlock = await requireBlock(ctx, item.blockId);
      if (fromBlock.sessionId !== toBlock.sessionId) {
        throw new ConvexError("Ćwiczenie można przenieść tylko w ramach tego samego treningu.");
      }
      const fromItems = await itemsForBlock(ctx, item.blockId);
      const toItems = item.blockId === toBlock._id ? fromItems : await itemsForBlock(ctx, toBlock._id);
      const fromIndex = fromItems.findIndex((row) => row._id === item._id);
      if (fromIndex < 0) {
        applied.push({ clientId: op.clientId });
        return;
      }
      if (item.blockId === toBlock._id) {
        const next = fromItems.slice();
        const [moved] = next.splice(fromIndex, 1);
        const target = Math.max(0, Math.min(Math.trunc(op.toIndex ?? fromIndex), next.length));
        if (moved) next.splice(target, 0, moved);
        for (let position = 0; position < next.length; position += 1) {
          if (next[position].sortOrder !== position) {
            await ctx.db.patch("trainingItems", next[position]._id, { sortOrder: position });
          }
        }
      } else {
        const source = fromItems.slice();
        const [moved] = source.splice(fromIndex, 1);
        const destination = toItems.slice();
        const target = Math.max(0, Math.min(Math.trunc(op.toIndex ?? destination.length), destination.length));
        if (moved) destination.splice(target, 0, moved);
        await ctx.db.patch("trainingItems", item._id, { blockId: toBlock._id });
        for (let position = 0; position < source.length; position += 1) {
          if (source[position].sortOrder !== position) {
            await ctx.db.patch("trainingItems", source[position]._id, { sortOrder: position });
          }
        }
        for (let position = 0; position < destination.length; position += 1) {
          if (destination[position].sortOrder !== position || destination[position]._id === item._id) {
            await ctx.db.patch("trainingItems", destination[position]._id, { sortOrder: position });
          }
        }
      }
      applied.push({ clientId: op.clientId });
      return;
    }
    case "reorderBlock": {
      const blockId = resolveOfflineId(ctx, "trainingBlocks", ids, op.blockId ?? "");
      const block = await requireBlock(ctx, blockId);
      const blocks = await blocksFor(ctx, block.sessionId);
      const index = blocks.findIndex((row) => row._id === block._id);
      if (index >= 0) {
        const next = blocks.slice();
        const [moved] = next.splice(index, 1);
        const target = Math.max(0, Math.min(Math.trunc(op.toIndex ?? index), next.length));
        if (moved) next.splice(target, 0, moved);
        for (let position = 0; position < next.length; position += 1) {
          if (next[position].sortOrder !== position) {
            await ctx.db.patch("trainingBlocks", next[position]._id, { sortOrder: position });
          }
        }
      }
      applied.push({ clientId: op.clientId });
      return;
    }
    case "copyIntoSession": {
      const targetId = resolveOfflineId(ctx, "trainingSessions", ids, op.targetSessionId ?? "");
      await requireSession(ctx, targetId);
      if (op.replaceEmpty) {
        const existing = await itemsFor(ctx, targetId);
        if (existing.length > 0) throw new ConvexError("Ten trening ma już ćwiczenia.");
        for (const block of await blocksFor(ctx, targetId)) await deleteBlock(ctx, block._id);
      }
      const kept = op.replaceEmpty ? [] : await blocksFor(ctx, targetId);
      let sortOrder = kept.reduce((max, block) => Math.max(max, block.sortOrder), -1) + 1;
      for (const block of op.blocks ?? []) {
        const format = block.format ? blockFormat(block.format) : undefined;
        const blockId = await ctx.db.insert("trainingBlocks", {
          sessionId: targetId,
          sets: optionalText(block.sets, 24, "Serie"),
          ...(format ? { format } : {}),
          ...(block.workSec !== undefined ? { workSec: secondsField(block.workSec, 3599, "Praca") } : {}),
          ...(block.restSec !== undefined ? { restSec: secondsField(block.restSec, 3599, "Przerwa") } : {}),
          ...(block.prepareSec !== undefined ? { prepareSec: secondsField(block.prepareSec, 120, "Przygotowanie") } : {}),
          ...(block.plan ? { plan: cleanPlan(block.plan) } : {}),
          sortOrder,
        });
        sortOrder += 1;
        ids.set(block.clientId, blockId);
        applied.push({ clientId: block.clientId, serverId: blockId });
        for (let index = 0; index < block.items.length; index += 1) {
          const item = block.items[index];
          const exampleExerciseId = await optionalExample(ctx, ids, item.exampleExerciseId);
          const itemId = await ctx.db.insert("trainingItems", {
            sessionId: targetId,
            blockId,
            name: requiredText(item.name, 2, 80, "Nazwa ćwiczenia"),
            muscle: item.muscle,
            sets: optionalText(item.sets, 24, "Serie"),
            reps: optionalText(item.reps, 40, "Powtórzenia"),
            note: optionalText(item.note, 280, "Notatka"),
            sortOrder: index,
            ...(exampleExerciseId ? { exampleExerciseId } : {}),
          });
          ids.set(item.clientId, itemId);
          applied.push({ clientId: item.clientId, serverId: itemId });
        }
      }
      applied.push({ clientId: op.clientId });
      return;
    }
    case "copyItemIntoSession": {
      const targetId = resolveOfflineId(ctx, "trainingSessions", ids, op.targetSessionId ?? "");
      const blockId = resolveOfflineId(ctx, "trainingBlocks", ids, op.blockId ?? "");
      if ((ids.get(op.sourceSessionId ?? "") ?? op.sourceSessionId) === targetId) {
        throw new ConvexError("To ćwiczenie jest już w bieżącym treningu.");
      }
      await requireSession(ctx, targetId);
      await blockOnSession(ctx, targetId, blockId);
      const exampleExerciseId = await optionalExample(ctx, ids, op.exampleExerciseId);
      const itemId = await ctx.db.insert("trainingItems", {
        sessionId: targetId,
        blockId,
        name: requiredText(op.name ?? "", 2, 80, "Nazwa ćwiczenia"),
        muscle: op.muscle ?? "caleCialo",
        sets: optionalText(op.sets ?? "", 24, "Serie"),
        reps: optionalText(op.reps ?? "", 40, "Powtórzenia"),
        note: optionalText(op.note ?? "", 280, "Notatka"),
        sortOrder: await nextSortOrder(ctx, blockId),
        ...(exampleExerciseId ? { exampleExerciseId } : {}),
      });
      ids.set(op.clientId, itemId);
      applied.push({ clientId: op.clientId, serverId: itemId });
      return;
    }
    default:
      throw new ConvexError("Nieznana zmiana treningu.");
  }
}

async function optionalExample(ctx: MutationCtx, ids: Map<string, string>, ref: string | undefined) {
  if (!ref) return undefined;
  const value = ids.get(ref) ?? ref;
  if (value.startsWith("local:")) return undefined;
  const id = ctx.db.normalizeId("exampleExercises", value);
  if (id === null) return undefined;
  const example = await ctx.db.get("exampleExercises", id);
  return example ? id : undefined;
}
