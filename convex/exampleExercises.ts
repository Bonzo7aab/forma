import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { starterExamples, type Equipment } from "./lib/catalog";
import { requireAdmin } from "./lib/guard";
import { muscleList, muscleOrder, muscleValue, type MuscleId } from "./lib/muscles";
import { orderedSkills, skillValue, type SkillId } from "./lib/skills";
import { optionalText, requiredText } from "./lib/text";
import { equipmentValue, exampleExerciseView, muscleOption } from "./validators";

function present(exercise: {
  _id: import("./_generated/dataModel").Id<"exampleExercises">;
  name: string;
  muscle: MuscleId;
  description: string;
  sortOrder: number;
  equipment?: Equipment;
  catalogKey?: string;
  skills?: SkillId[];
}) {
  return {
    id: exercise._id,
    name: exercise.name,
    muscle: exercise.muscle,
    description: exercise.description,
    sortOrder: exercise.sortOrder,
    equipment: exercise.equipment ?? "cialo",
    catalogKey: exercise.catalogKey ?? null,
    skills: orderedSkills(exercise.skills),
  };
}

function sameSkills(left: SkillId[] | undefined, right: SkillId[]) {
  const current = left ?? [];
  return current.length === right.length && current.every((skill, index) => skill === right[index]);
}

export const muscles = query({
  args: {},
  returns: v.array(muscleOption),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return muscleList;
  },
});

export const list = query({
  args: {},
  returns: v.array(exampleExerciseView),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const exercises = await ctx.db.query("exampleExercises").take(500);
    return exercises
      .map(present)
      .sort(
        (a, b) => muscleOrder(a.muscle) - muscleOrder(b.muscle) || a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "pl"),
      );
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    muscle: muscleValue,
    description: v.string(),
    equipment: v.optional(equipmentValue),
    skills: v.optional(v.array(skillValue)),
  },
  returns: v.id("exampleExercises"),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const muscle = args.muscle;
    const existing = await ctx.db
      .query("exampleExercises")
      .withIndex("by_muscle_and_order", (q) => q.eq("muscle", muscle))
      .take(100);
    const sortOrder = existing.reduce((max, exercise) => Math.max(max, exercise.sortOrder), -1) + 1;
    return await ctx.db.insert("exampleExercises", {
      name: requiredText(args.name, 2, 80, "Nazwa ćwiczenia"),
      muscle,
      description: optionalText(args.description, 280, "Opis"),
      sortOrder,
      equipment: args.equipment ?? "cialo",
      skills: orderedSkills(args.skills),
    });
  },
});

export const update = mutation({
  args: {
    exampleExerciseId: v.id("exampleExercises"),
    name: v.string(),
    muscle: muscleValue,
    description: v.string(),
    equipment: equipmentValue,
    skills: v.array(skillValue),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const exercise = await ctx.db.get("exampleExercises", args.exampleExerciseId);
    if (exercise === null) {
      throw new ConvexError("Nie znaleziono ćwiczenia w bibliotece.");
    }
    const muscle = args.muscle;
    let sortOrder = exercise.sortOrder;
    if (muscle !== exercise.muscle) {
      const existing = await ctx.db
        .query("exampleExercises")
        .withIndex("by_muscle_and_order", (q) => q.eq("muscle", muscle))
        .take(100);
      sortOrder = existing.reduce((max, row) => Math.max(max, row.sortOrder), -1) + 1;
    }
    await ctx.db.patch("exampleExercises", exercise._id, {
      name: requiredText(args.name, 2, 80, "Nazwa ćwiczenia"),
      muscle,
      description: optionalText(args.description, 280, "Opis"),
      sortOrder,
      equipment: args.equipment,
      skills: orderedSkills(args.skills),
    });
    return null;
  },
});

export const remove = mutation({
  args: { exampleExerciseId: v.id("exampleExercises") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const exercise = await ctx.db.get("exampleExercises", args.exampleExerciseId);
    if (exercise === null) {
      throw new ConvexError("Nie znaleziono ćwiczenia w bibliotece.");
    }
    await ctx.db.delete("exampleExercises", exercise._id);
    return null;
  },
});

export const loadExamples = mutation({
  args: {},
  returns: v.object({ loaded: v.boolean(), count: v.number() }),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const existing = await ctx.db.query("exampleExercises").take(1);
    if (existing.length > 0) {
      return { loaded: false, count: 0 };
    }
    const counts = new Map<MuscleId, number>();
    for (const example of starterExamples) {
      const sortOrder = counts.get(example.muscle) ?? 0;
      counts.set(example.muscle, sortOrder + 1);
      await ctx.db.insert("exampleExercises", {
        name: example.name,
        muscle: example.muscle,
        description: example.description,
        sortOrder,
        equipment: example.equipment,
        catalogKey: example.catalogKey,
        skills: orderedSkills(example.skills),
      });
    }
    return { loaded: true, count: starterExamples.length };
  },
});

export const ensureCatalog = mutation({
  args: {},
  returns: v.object({ inserted: v.number(), stamped: v.number() }),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const rows = await ctx.db.query("exampleExercises").take(500);
    const byName = new Map(rows.map((row) => [row.name, row]));
    const byKey = new Map(rows.flatMap((row) => (row.catalogKey ? [[row.catalogKey, row] as const] : [])));
    const keys = new Set(byKey.keys());
    const nextOrder = new Map<MuscleId, number>();
    for (const row of rows) {
      nextOrder.set(row.muscle, Math.max(nextOrder.get(row.muscle) ?? 0, row.sortOrder + 1));
    }
    let inserted = 0;
    let stamped = 0;
    for (const example of starterExamples) {
      const skills = orderedSkills(example.skills);
      const existing = byName.get(example.name) ?? byKey.get(example.catalogKey);
      if (existing) {
        const equipment = existing.equipment ?? "cialo";
        if (existing.catalogKey !== example.catalogKey || equipment !== example.equipment || !sameSkills(existing.skills, skills)) {
          await ctx.db.patch("exampleExercises", existing._id, {
            catalogKey: example.catalogKey,
            equipment: example.equipment,
            skills,
          });
          stamped += 1;
        }
        keys.add(example.catalogKey);
        continue;
      }
      if (keys.has(example.catalogKey)) continue;
      const sortOrder = nextOrder.get(example.muscle) ?? 0;
      nextOrder.set(example.muscle, sortOrder + 1);
      await ctx.db.insert("exampleExercises", {
        name: example.name,
        muscle: example.muscle,
        description: example.description,
        sortOrder,
        equipment: example.equipment,
        catalogKey: example.catalogKey,
        skills,
      });
      keys.add(example.catalogKey);
      inserted += 1;
    }
    return { inserted, stamped };
  },
});
