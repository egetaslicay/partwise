import type { NextRequest } from "next/server";
import { uuid } from "@/lib/validation";
import { getPart, partHistory, whereUsed } from "@/server/bom";
import { notFound } from "@/server/errors";
import { handle } from "@/server/route";

export const GET = handle(async (_req: NextRequest, ctx: RouteContext<"/api/parts/[id]">) => {
  const id = uuid.parse((await ctx.params).id);
  const part = await getPart(id);
  if (!part) throw notFound("part");
  const [used, history] = await Promise.all([whereUsed(id), partHistory(id)]);
  return Response.json({ part, whereUsed: used, history });
});
