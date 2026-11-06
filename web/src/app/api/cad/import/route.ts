import type { NextRequest } from "next/server";
import { cadImport } from "@/lib/validation";
import { importTree } from "@/server/cad-import";
import { handle, json } from "@/server/route";

export const POST = handle(async (req: NextRequest) => {
  const body = cadImport.parse(await json(req));
  return Response.json(await importTree(body.programId, body.fileName, body.roots, body.importedBy));
});
