import { ConvexError, v } from "convex/values";
import type { MutationCtx } from "./_generated/server";
import { mutation, query } from "./_generated/server";
import { knownGroupNames } from "./groups";
import { requireAdmin } from "./lib/guard";
import { requiredText } from "./lib/text";
import { athleteView } from "./validators";

function present(athlete: {
  _id: import("./_generated/dataModel").Id<"athletes">;
  name: string;
  group: string;
  active: boolean;
  sample: boolean;
}) {
  return {
    id: athlete._id,
    name: athlete.name,
    group: athlete.group,
    active: athlete.active,
    sample: athlete.sample,
  };
}

export const listManage = query({
  args: {},
  returns: v.array(athleteView),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const active = await ctx.db
      .query("athletes")
      .withIndex("by_active", (q) => q.eq("active", true))
      .take(100);
    const hidden = await ctx.db
      .query("athletes")
      .withIndex("by_active", (q) => q.eq("active", false))
      .take(100);
    return [...active, ...hidden]
      .map(present)
      .sort((a, b) => a.name.localeCompare(b.name, "pl"));
  },
});

async function existingGroup(ctx: MutationCtx, group: string) {
  const name = requiredText(group, 1, 40, "Grupa");
  const known = await knownGroupNames(ctx);
  if (!known.includes(name)) {
    throw new ConvexError("Wybierz grupę z listy. Nowe grupy dodaje się w zakładce Grupy.");
  }
  return name;
}

export const create = mutation({
  args: { name: v.string(), group: v.string() },
  returns: v.id("athletes"),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    return await ctx.db.insert("athletes", {
      name: requiredText(args.name, 2, 80, "Imię i nazwisko"),
      group: await existingGroup(ctx, args.group),
      active: true,
      sample: false,
    });
  },
});

export const update = mutation({
  args: {
    athleteId: v.id("athletes"),
    name: v.string(),
    group: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const athlete = await ctx.db.get("athletes", args.athleteId);
    if (athlete === null) {
      throw new ConvexError("Nie znaleziono podopiecznego.");
    }
    await ctx.db.patch("athletes", athlete._id, {
      name: requiredText(args.name, 2, 80, "Imię i nazwisko"),
      group: await existingGroup(ctx, args.group),
    });
    return null;
  },
});

export const setActive = mutation({
  args: { athleteId: v.id("athletes"), active: v.boolean() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const athlete = await ctx.db.get("athletes", args.athleteId);
    if (athlete === null) {
      throw new ConvexError("Nie znaleziono podopiecznego.");
    }
    await ctx.db.patch("athletes", athlete._id, { active: args.active });
    return null;
  },
});
