import type { NextRequest } from "next/server";
import { decision, uuid } from "@/lib/validation";
import { apply } from "@/server/changes";
import { handle, json } from "@/server/route";

export const POST = handle(async (req: NextRequest, ctx: RouteContext<"/api/change-requests/[id]/apply">) => {
  const id = uuid.parse((await ctx.params).id);
  const { by } = decision.parse(await json(req));
  const result = await apply(id, by);
  return Response.json({ ok: true, updated: result });
});
