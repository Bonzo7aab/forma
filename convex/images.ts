import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { mutation, query } from "./_generated/server";
import { requireAdmin } from "./lib/guard";
import { groupFromToken } from "./lib/groupToken";
import { requiredText } from "./lib/text";

const MAX_BYTES = 3 * 1024 * 1024;
const STORAGE_LIMIT_BYTES = 1024 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);

function storedTakenAt(value: number) {
  const day = 24 * 60 * 60 * 1000;
  if (!Number.isFinite(value) || value < 0 || value > Date.now() + day) return Date.now();
  return Math.round(value);
}

const photo = v.object({
  id: v.id("groupImages"),
  url: v.string(),
  takenAt: v.number(),
});

const denied = v.object({ ok: v.literal(false) });

type ImageRow = {
  _id: Id<"groupImages">;
  _creationTime: number;
  imageId: Id<"_storage">;
  takenAt?: number;
  sortOrder?: number;
};

function orderedRows(rows: ImageRow[]) {
  const byDate = [...rows].sort(
    (left, right) => (right.takenAt ?? right._creationTime) - (left.takenAt ?? left._creationTime),
  );
  const fallback = new Map(byDate.map((row, index) => [row._id, index]));
  return [...rows].sort(
    (left, right) => (left.sortOrder ?? fallback.get(left._id)!) - (right.sortOrder ?? fallback.get(right._id)!),
  );
}

async function rowsFor(ctx: QueryCtx | MutationCtx, groupId: Id<"groups">) {
  return await ctx.db
    .query("groupImages")
    .withIndex("by_group", (q) => q.eq("groupId", groupId))
    .take(100);
}

async function photosFor(ctx: QueryCtx, groupId: Id<"groups">) {
  const photos = [];
  for (const row of orderedRows(await rowsFor(ctx, groupId))) {
    const url = await ctx.storage.getUrl(row.imageId);
    if (url !== null) photos.push({ id: row._id, url, takenAt: row.takenAt ?? row._creationTime });
  }
  return photos;
}

function byNewest(rows: ImageRow[]) {
  return [...rows].sort(
    (left, right) => (right.takenAt ?? right._creationTime) - (left.takenAt ?? left._creationTime),
  );
}

export const latest = query({
  args: { token: v.string() },
  returns: v.union(
    denied,
    v.object({
      ok: v.literal(true),
      photos: v.array(photo),
      hasMore: v.boolean(),
    }),
  ),
  handler: async (ctx, args) => {
    const group = await groupFromToken(ctx, args.token);
    if (group === null) return { ok: false as const };
    const ranked = byNewest(await rowsFor(ctx, group._id));
    const photos = [];
    for (const row of ranked.slice(0, 3)) {
      const url = await ctx.storage.getUrl(row.imageId);
      if (url !== null) photos.push({ id: row._id, url, takenAt: row.takenAt ?? row._creationTime });
    }
    return {
      ok: true as const,
      photos,
      hasMore: ranked.length > 3,
    };
  },
});

export const list = query({
  args: { token: v.string() },
  returns: v.union(denied, v.object({ ok: v.literal(true), photos: v.array(photo) })),
  handler: async (ctx, args) => {
    const group = await groupFromToken(ctx, args.token);
    if (group === null) return { ok: false as const };
    return { ok: true as const, photos: await photosFor(ctx, group._id) };
  },
});

export const usage = query({
  args: {},
  returns: v.object({
    usedBytes: v.number(),
    limitBytes: v.number(),
  }),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const files = await ctx.db.system.query("_storage").take(2000);
    let usedBytes = 0;
    for (const file of files) usedBytes += file.size;
    return { usedBytes, limitBytes: STORAGE_LIMIT_BYTES };
  },
});

export const generateUploadUrl = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

export const add = mutation({
  args: { name: v.string(), imageId: v.id("_storage"), takenAt: v.number() },
  returns: v.id("groupImages"),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const name = requiredText(args.name, 1, 40, "Grupa");
    const group = await ctx.db
      .query("groups")
      .withIndex("by_name", (q) => q.eq("name", name))
      .unique();
    if (group === null) {
      throw new ConvexError("Najpierw dodaj tę grupę.");
    }
    const meta = await ctx.db.system.get("_storage", args.imageId);
    const contentType = meta?.contentType ?? "";
    if (meta === null || !ALLOWED.has(contentType) || meta.size > MAX_BYTES) {
      if (meta !== null) await ctx.storage.delete(args.imageId);
      throw new ConvexError("Zdjęcie musi być plikiem JPEG, PNG albo WebP i mieć najwyżej 3 MB.");
    }
    const ranked = orderedRows(await rowsFor(ctx, group._id));
    const sortOrder = ranked.length === 0 ? 0 : (ranked[0].sortOrder ?? 0) - 1;
    return await ctx.db.insert("groupImages", {
      groupId: group._id,
      imageId: args.imageId,
      takenAt: storedTakenAt(args.takenAt),
      sortOrder,
    });
  },
});

export const reorder = mutation({
  args: { name: v.string(), photoIds: v.array(v.id("groupImages")) },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    if (args.photoIds.length > 100) {
      throw new ConvexError("Za dużo zdjęć do ułożenia.");
    }
    const name = requiredText(args.name, 1, 40, "Grupa");
    const group = await ctx.db
      .query("groups")
      .withIndex("by_name", (q) => q.eq("name", name))
      .unique();
    if (group === null) throw new ConvexError("Najpierw dodaj tę grupę.");
    const rows = orderedRows(await rowsFor(ctx, group._id));
    const known = new Set(rows.map((row) => row._id));
    const seen = new Set<Id<"groupImages">>();
    const next: Id<"groupImages">[] = [];
    for (const photoId of args.photoIds) {
      if (!known.has(photoId) || seen.has(photoId)) continue;
      seen.add(photoId);
      next.push(photoId);
    }
    for (const row of rows) {
      if (!seen.has(row._id)) next.push(row._id);
    }
    for (let index = 0; index < next.length; index += 1) {
      await ctx.db.patch("groupImages", next[index], { sortOrder: index });
    }
    return null;
  },
});

export const remove = mutation({
  args: { photoId: v.id("groupImages") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const row = await ctx.db.get("groupImages", args.photoId);
    if (row === null) return null;
    await ctx.storage.delete(row.imageId);
    await ctx.db.delete("groupImages", row._id);
    return null;
  },
});
