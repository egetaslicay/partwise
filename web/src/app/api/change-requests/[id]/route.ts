import type { NextRequest } from "next/server";
import { uuid } from "@/lib/validation";
import { getChangeRequest, impact } from "@/server/changes";
import { notFound } from "@/server/errors";
import { handle } from "@/server/route";

export const GET = handle(async (_req: NextRequest, ctx: RouteContext<"/api/change-requests/[id]">) => {
  const id = uuid.parse((await ctx.params).id);
  const cr = await getChangeRequest(id);
  if (!cr) throw notFound("change request");
  return Response.json({ ...cr, impact: await impact(id) });
});
