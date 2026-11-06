import type { NextRequest } from "next/server";
import { HttpError } from "@/server/errors";
import { parseStep } from "@/server/cad-import";
import { handle } from "@/server/route";

// Accepts multipart form data with a "file" field and forwards the bytes to
// the Go service. Nothing is written yet; the client shows a preview first.
export const POST = handle(async (req: NextRequest) => {
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "attach a STEP file in the 'file' field");
  if (!/\.(step|stp)$/i.test(file.name)) throw new HttpError(400, "expected a .step or .stp file");
  const parsed = await parseStep(await file.arrayBuffer());
  return Response.json({ ...parsed, file_name: file.name });
});
