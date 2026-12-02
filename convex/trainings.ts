import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { internalMutation, mutation, query } from "./_generated/server";
import { requireAdmin } from "./lib/guard";
import { muscleValue, type MuscleId } from "./lib/muscles";
import { optionalText, requiredText } from "./lib/text";
import { weekdayValue } from "./lib/weekdays";
import { trainingDetailView, trainingSlotView } from "./validators";

const blockFormats = new Set(["EMOM", "E2MOM", "AMRAP", "Tabata", "For Time", "Obwód", "Chipper"]);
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

function timingFields(block: { workSec?: number; restSec?: number; prepareSec?: number }) {
  return {
    ...(block.workSec !== undefined ? { workSec: block.workSec } : {}),
    ...(block.restSec !== undefined ? { restSec: block.restSec } : {}),
    ...(block.prepareSec !== undefined ? { prepareSec: block.prepareSec } : {}),
  };
}

function secondsField(value: number | null, max: number, label: string) {
  if (value === null) return undefined;
  if (!Number.isInteger(value) || value < 0 || value > max) {
    throw new ConvexError(`${label} musi być liczbą od 0 do ${max}.`);
  }
  return value;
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
