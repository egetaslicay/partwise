import type { NextRequest } from "next/server";
import { z } from "zod";
import { changeItemInput, uuid } from "@/lib/validation";
import { addItems } from "@/server/changes";
import { handle, json } from "@/server/route";

export const POST = handle(async (req: NextRequest, ctx: RouteContext<"/api/change-requests/[id]/items">) => {
  const id = uuid.parse((await ctx.params).id);
  const { items } = z.object({ items: z.array(changeItemInput).min(1).max(200) }).parse(await json(req));
  await addItems(id, items);
  return new Response(null, { status: 204 });
});
