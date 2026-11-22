import { connection, type NextRequest } from "next/server";
import { z } from "zod";
import { createChangeRequest as schema, uuid } from "@/lib/validation";
import { createChangeRequest, listChangeRequests } from "@/server/changes";
import { handle, json } from "@/server/route";

const filter = z.object({
  programId: uuid.optional(),
  status: z.enum(["draft", "submitted", "approved", "rejected", "applied"]).optional(),
});

export const GET = handle(async (req: NextRequest) => {
  await connection();
  return Response.json(await listChangeRequests(filter.parse(Object.fromEntries(req.nextUrl.searchParams))));
});

export const POST = handle(async (req: NextRequest) => {
  const id = await createChangeRequest(schema.parse(await json(req)));
  return Response.json({ id }, { status: 201, headers: { location: `/api/change-requests/${id}` } });
});
