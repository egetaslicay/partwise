import type { NextRequest } from "next/server";
import { impactPreview, uuid } from "@/lib/validation";
import { previewImpact } from "@/server/changes";
import { handle, json } from "@/server/route";

export const POST = handle(async (req: NextRequest) => {
  const body = (await json(req)) as { programId?: unknown };
  const { items } = impactPreview.parse(body);
  return Response.json(await previewImpact(uuid.parse(body.programId), items));
});
