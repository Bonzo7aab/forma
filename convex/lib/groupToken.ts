import type { MutationCtx, QueryCtx } from "../_generated/server";
import { sha256 } from "./secret";

type ReadCtx = QueryCtx | MutationCtx;

export async function groupFromToken(ctx: ReadCtx, token: string) {
  if (!/^[0-9a-f]{64}$/.test(token)) return null;
  const tokenHash = await sha256(token);
  const session = await ctx.db
    .query("groupSessions")
    .withIndex("by_tokenHash", (q) => q.eq("tokenHash", tokenHash))
    .unique();
  if (session === null || session.expiresAt <= Date.now()) return null;
  return await ctx.db.get("groups", session.groupId);
}
