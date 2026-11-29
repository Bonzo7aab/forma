import { ConvexError, v } from "convex/values";
import { mutation } from "./_generated/server";
import { requireAdmin } from "./lib/guard";
import { optionalText } from "./lib/text";

function calendar(testedAt: number) {
  const date = new Date(testedAt);
  const year = date.getUTCFullYear();
  const quarter = (Math.floor(date.getUTCMonth() / 3) + 1) as 1 | 2 | 3 | 4;
  return { year, quarter };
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
    const existing = await ctx.db
      .query("sessions")
      .withIndex("by_testedAt", (q) => q.eq("testedAt", args.testedAt))
      .unique();
    if (existing !== null) {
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
    const existing = await ctx.db
      .query("sessions")
      .withIndex("by_testedAt", (q) => q.eq("testedAt", args.testedAt))
      .unique();
    if (existing !== null && existing._id !== session._id) {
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
