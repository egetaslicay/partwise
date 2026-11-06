import { listPrograms } from "@/server/bom";
import { handle } from "@/server/route";

export const GET = handle(async () => Response.json(await listPrograms()));
