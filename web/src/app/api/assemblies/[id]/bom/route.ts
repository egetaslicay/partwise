import type { NextRequest } from "next/server";
import { uuid } from "@/lib/validation";
import { explode, getRollup } from "@/server/bom";
import { notFound } from "@/server/errors";
import { handle } from "@/server/route";

export const GET = handle(async (_req: NextRequest, ctx: RouteContext<"/api/assemblies/[id]/bom">) => {
  const id = uuid.parse((await ctx.params).id);
  const rollup = await getRollup(id);
  if (!rollup) throw notFound("assembly");
  return Response.json({ rollup, rows: await explode(id) });
});
