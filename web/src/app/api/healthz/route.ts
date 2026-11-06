import { query } from "@/server/sql";
import { handle } from "@/server/route";

export const GET = handle(async () => {
  await query("SELECT 1");
  return Response.json({ status: "ok" });
});
