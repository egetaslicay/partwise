import type { NextRequest } from "next/server";
import { uuid } from "@/lib/validation";
import { removeItem } from "@/server/changes";
import { handle } from "@/server/route";

export const DELETE = handle(async (_req: NextRequest, ctx: RouteContext<"/api/change-requests/[id]/items/[itemId]">) => {
  const p = await ctx.params;
  await removeItem(uuid.parse(p.id), uuid.parse(p.itemId));
  return new Response(null, { status: 204 });
});
