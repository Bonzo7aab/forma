import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { mutation, query } from "./_generated/server";
import { starterTrainings, type CatalogTraining, type CatalogTrainingBlock } from "./lib/trainingCatalog";
import { requireAdmin } from "./lib/guard";
import { exampleTrainingView } from "./validators";

function present(training: {
  _id: Id<"exampleTrainings">;
  catalogKey: string;
  title: string;
  note: string;
  sortOrder: number;
  blocks: CatalogTrainingBlock[];
}) {
  return {
    id: training._id,
    catalogKey: training.catalogKey,
    title: training.title,
    note: training.note,
    sortOrder: training.sortOrder,
    blocks: training.blocks.map((block) => ({
      title: block.title,
      sets: block.sets,
      ...(block.format ? { format: block.format } : {}),
      ...(block.workSec != null ? { workSec: block.workSec } : {}),
      ...(block.restSec != null ? { restSec: block.restSec } : {}),
      ...(block.prepareSec != null ? { prepareSec: block.prepareSec } : {}),
      items: block.items.map((item) => ({
        name: item.name,
        muscle: item.muscle,
        reps: item.reps,
        note: item.note ?? "",
        catalogKey: item.catalogKey ?? null,
      })),
    })),
  };
}

function sameJson(left: unknown, right: unknown) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function catalogBlocks(training: CatalogTraining) {
  return training.blocks.map((block) => ({
    title: block.title,
    sets: block.sets,
    ...(block.format ? { format: block.format } : {}),
    ...(block.workSec != null ? { workSec: block.workSec } : {}),
    ...(block.restSec != null ? { restSec: block.restSec } : {}),
    ...(block.prepareSec != null ? { prepareSec: block.prepareSec } : {}),
    items: block.items.map((item) => ({
      name: item.name,
      muscle: item.muscle,
      reps: item.reps,
      note: item.note ?? "",
      ...(item.catalogKey ? { catalogKey: item.catalogKey } : {}),
    })),
  }));
}

export const list = query({
  args: {},
  returns: v.array(exampleTrainingView),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const rows = await ctx.db.query("exampleTrainings").withIndex("by_order").take(100);
    return rows.map(present).sort((a, b) => a.sortOrder - b.sortOrder || a.title.localeCompare(b.title, "pl"));
  },
});

export const ensureCatalog = mutation({
  args: {},
  returns: v.object({ inserted: v.number(), updated: v.number() }),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const rows = await ctx.db.query("exampleTrainings").take(100);
    const byKey = new Map(rows.map((row) => [row.catalogKey, row]));
    let inserted = 0;
    let updated = 0;
    for (let index = 0; index < starterTrainings.length; index += 1) {
      const example = starterTrainings[index];
      const blocks = catalogBlocks(example);
      const existing = byKey.get(example.catalogKey);
      if (!existing) {
        await ctx.db.insert("exampleTrainings", {
          catalogKey: example.catalogKey,
          title: example.title,
          note: example.note,
          sortOrder: index,
          blocks,
        });
        inserted += 1;
        continue;
      }
      if (
        existing.title !== example.title ||
        existing.note !== example.note ||
        existing.sortOrder !== index ||
        !sameJson(existing.blocks, blocks)
      ) {
        await ctx.db.patch("exampleTrainings", existing._id, {
          title: example.title,
          note: example.note,
          sortOrder: index,
          blocks,
        });
        updated += 1;
      }
    }
    return { inserted, updated };
  },
});

async function exampleIdsByCatalog(ctx: MutationCtx) {
  const rows = await ctx.db.query("exampleExercises").take(500);
  const map = new Map<string, Id<"exampleExercises">>();
  for (const row of rows) {
    if (row.catalogKey) map.set(row.catalogKey, row._id);
  }
  return map;
}

async function nextBlockOrder(ctx: MutationCtx, sessionId: Id<"trainingSessions">) {
  const blocks = await ctx.db
    .query("trainingBlocks")
    .withIndex("by_session", (q) => q.eq("sessionId", sessionId))
    .take(100);
  return blocks.reduce((max, block) => Math.max(max, block.sortOrder), -1) + 1;
}

export const copyIntoSession = mutation({
  args: {
    exampleTrainingId: v.id("exampleTrainings"),
    targetSessionId: v.id("trainingSessions"),
  },
  returns: v.object({ blocks: v.number(), items: v.number() }),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const example = await ctx.db.get("exampleTrainings", args.exampleTrainingId);
    if (example === null) {
      throw new ConvexError("Nie znaleziono przykładowego treningu.");
    }
    const target = await ctx.db.get("trainingSessions", args.targetSessionId);
    if (target === null) {
      throw new ConvexError("Nie znaleziono treningu.");
    }
    if (example.blocks.every((block) => block.items.length === 0)) {
      throw new ConvexError("Ten przykład nie ma ćwiczeń.");
    }

    const existingItems = await ctx.db
      .query("trainingItems")
      .withIndex("by_session", (q) => q.eq("sessionId", target._id))
      .take(500);
    if (existingItems.length === 0) {
      const emptyBlocks = await ctx.db
        .query("trainingBlocks")
        .withIndex("by_session", (q) => q.eq("sessionId", target._id))
        .take(100);
      for (const block of emptyBlocks) {
        await ctx.db.delete("trainingBlocks", block._id);
      }
    }

    const exerciseIds = await exampleIdsByCatalog(ctx);
    let blockOrder = await nextBlockOrder(ctx, target._id);
    let blockCount = 0;
    let itemCount = 0;

    for (const block of example.blocks) {
      if (block.items.length === 0 && !block.sets.trim() && !block.format) continue;
      const blockId = await ctx.db.insert("trainingBlocks", {
        sessionId: target._id,
        sets: block.sets,
        ...(block.format ? { format: block.format } : {}),
        ...(block.workSec != null ? { workSec: block.workSec } : {}),
        ...(block.restSec != null ? { restSec: block.restSec } : {}),
        ...(block.prepareSec != null ? { prepareSec: block.prepareSec } : {}),
        sortOrder: blockOrder,
      });
      blockOrder += 1;
      blockCount += 1;
      for (let index = 0; index < block.items.length; index += 1) {
        const item = block.items[index];
        const exampleExerciseId = item.catalogKey ? exerciseIds.get(item.catalogKey) : undefined;
        await ctx.db.insert("trainingItems", {
          sessionId: target._id,
          blockId,
          name: item.name,
          muscle: item.muscle,
          sets: "",
          reps: item.reps,
          note: item.note,
          sortOrder: index,
          ...(exampleExerciseId ? { exampleExerciseId } : {}),
        });
        itemCount += 1;
      }
    }

    return { blocks: blockCount, items: itemCount };
  },
});
