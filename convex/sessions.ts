import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { mutation } from "./_generated/server";
import { requireAdmin } from "./lib/guard";
import { optionalText } from "./lib/text";

function calendar(testedAt: number) {
  const date = new Date(testedAt);
  const year = date.getUTCFullYear();
  const quarter = (Math.floor(date.getUTCMonth() / 3) + 1) as 1 | 2 | 3 | 4;
  return { year, quarter };
}

async function sessionsOnDay(ctx: MutationCtx, testedAt: number) {
  return await ctx.db
    .query("sessions")
    .withIndex("by_testedAt", (q) => q.eq("testedAt", testedAt))
    .take(200);
}

function dayTaken(existing: Array<{ _id: Id<"sessions"> }>, exceptId?: Id<"sessions">) {
  return existing.some((session) => session._id !== exceptId);
}

export const create = mutation({
  args: {
    testedAt: v.number(),
    note: v.string(),
  },
  returns: v.id("sessions"),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    if (!Number.isFinite(args.testedAt)) {
      throw new ConvexError("Podaj datę testu.");
    }
    const { year, quarter } = calendar(args.testedAt);
    if (year < 2000 || year > 2100) {
      throw new ConvexError("Podaj datę między 2000 a 2100.");
    }
    const existing = await sessionsOnDay(ctx, args.testedAt);
    if (dayTaken(existing)) {
      throw new ConvexError("Na ten dzień jest już test.");
    }
    return await ctx.db.insert("sessions", {
      year,
      quarter,
      testedAt: args.testedAt,
      note: optionalText(args.note, 280, "Notatka"),
      sample: false,
    });
  },
});

export const update = mutation({
  args: {
    sessionId: v.id("sessions"),
    testedAt: v.number(),
    note: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const session = await ctx.db.get("sessions", args.sessionId);
    if (session === null) {
      throw new ConvexError("Nie znaleziono testu.");
    }
    if (!Number.isFinite(args.testedAt)) {
      throw new ConvexError("Podaj datę testu.");
    }
    const { year, quarter } = calendar(args.testedAt);
    if (year < 2000 || year > 2100) {
      throw new ConvexError("Podaj datę między 2000 a 2100.");
    }
    const existing = await sessionsOnDay(ctx, args.testedAt);
    if (dayTaken(existing, session._id)) {
      throw new ConvexError("Na ten dzień jest już test.");
    }
    await ctx.db.patch("sessions", session._id, {
      year,
      quarter,
      testedAt: args.testedAt,
      note: optionalText(args.note, 280, "Notatka"),
    });
    return null;
  },
});

export const remove = mutation({
  args: { sessionId: v.id("sessions") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const session = await ctx.db.get("sessions", args.sessionId);
    if (session === null) {
      throw new ConvexError("Nie znaleziono testu.");
    }
    const results = await ctx.db
      .query("results")
      .withIndex("by_session", (q) => q.eq("sessionId", session._id))
      .take(500);
    for (const result of results) {
      await ctx.db.delete("results", result._id);
    }
    await ctx.db.delete("sessions", session._id);
    return null;
  },
});

export const recordForAthlete = mutation({
  args: {
    athleteId: v.id("athletes"),
    testedAt: v.number(),
    note: v.string(),
    entries: v.array(
      v.object({
        exerciseId: v.id("exercises"),
        value: v.union(v.number(), v.null()),
      }),
    ),
  },
  returns: v.id("sessions"),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    if (!Number.isFinite(args.testedAt)) {
      throw new ConvexError("Podaj datę pomiaru.");
    }
    const { year, quarter } = calendar(args.testedAt);
    if (year < 2000 || year > 2100) {
      throw new ConvexError("Podaj datę między 2000 a 2100.");
    }
    if (args.entries.length === 0 || args.entries.length > 50) {
      throw new ConvexError("Podaj wyniki ćwiczeń.");
    }
    const athlete = await ctx.db.get("athletes", args.athleteId);
    if (athlete === null) {
      throw new ConvexError("Nie znaleziono osoby.");
    }

    const seen = new Set<string>();
    let filled = 0;
    for (const entry of args.entries) {
      if (seen.has(entry.exerciseId)) {
        throw new ConvexError("Powtórzony wynik w zapisie.");
      }
      seen.add(entry.exerciseId);
      if (entry.value !== null) {
        if (!Number.isFinite(entry.value) || entry.value <= 0 || entry.value > 100000) {
          throw new ConvexError("Każdy wynik musi być liczbą większą od zera.");
        }
        filled += 1;
      }
      const exercise = await ctx.db.get("exercises", entry.exerciseId);
      if (exercise === null) {
        throw new ConvexError("Wynik wskazuje na nieistniejące ćwiczenie.");
      }
    }
    if (filled === 0) {
      throw new ConvexError("Wpisz przynajmniej jeden wynik.");
    }

    const sameDay = await sessionsOnDay(ctx, args.testedAt);
    if (sameDay.some((session) => session.athleteId === undefined)) {
      throw new ConvexError("Na ten dzień jest już test.");
    }
    const note = optionalText(args.note, 280, "Notatka");
    const personal = sameDay.find((session) => session.athleteId === args.athleteId) ?? null;
    const sessionId = personal
      ? personal._id
      : await ctx.db.insert("sessions", {
          year,
          quarter,
          testedAt: args.testedAt,
          note,
          sample: false,
          athleteId: args.athleteId,
        });
    if (personal) {
      await ctx.db.patch("sessions", personal._id, { year, quarter, note });
    }

    const existing = await ctx.db
      .query("results")
      .withIndex("by_session", (q) => q.eq("sessionId", sessionId))
      .take(100);
    const byExercise = new Map(existing.map((result) => [result.exerciseId, result]));
    for (const entry of args.entries) {
      const current = byExercise.get(entry.exerciseId);
      if (entry.value === null) {
        if (current) await ctx.db.delete("results", current._id);
        continue;
      }
      if (current) {
        if (current.value !== entry.value) {
          await ctx.db.patch("results", current._id, { value: entry.value });
        }
        continue;
      }
      await ctx.db.insert("results", {
        athleteId: args.athleteId,
        exerciseId: entry.exerciseId,
        sessionId,
        value: entry.value,
      });
    }
    return sessionId;
  },
});
