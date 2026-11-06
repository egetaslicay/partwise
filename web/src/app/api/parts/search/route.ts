import type { NextRequest } from "next/server";
import { z } from "zod";
import { uuid } from "@/lib/validation";
import { searchParts } from "@/server/bom";
import { handle } from "@/server/route";

const params = z.object({ programId: uuid, q: z.string().max(64).default("") });

export const GET = handle(async (req: NextRequest) => {
  const { programId, q } = params.parse(Object.fromEntries(req.nextUrl.searchParams));
  return Response.json(await searchParts(programId, q));
});
