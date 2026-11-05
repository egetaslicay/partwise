import "server-only";
import type { PoolClient } from "pg";
import type { CadNode } from "@/lib/validation";
import { HttpError } from "./errors";
import { tx } from "./sql";

export type ImportSummary = {
  partsCreated: number;
  partsUpdated: number;
  linesCreated: number;
  linesUpdated: number;
  linesRemoved: number;
  rootIds: string[];
};

const CAD_URL = process.env.CAD_INGEST_URL ?? "http://localhost:8090";

export async function parseStep(body: ArrayBuffer | string) {
  let res: Response;
  try {
    res = await fetch(`${CAD_URL}/v1/parse`, { method: "POST", body, headers: { "content-type": "application/step" } });
  } catch {
    throw new HttpError(503, "cad-ingest is not reachable");
  }
  const data = await res.json();
  if (!res.ok) throw new HttpError(res.status === 413 ? 413 : 422, data.error ?? "parse failed");
  return data as { roots: CadNode[]; warnings: string[]; stats: unknown; originating_system: string; file_name: string };
}

// Upserts the tree into one program. Parts are matched by part number; an
// assembly's BOM lines are replaced by what the CAD says. Mass and cost are
// left alone because CAD product structure doesn't carry them. If the new
// structure would create a cycle, the DB trigger aborts the whole import.
export async function importTree(programId: string, fileName: string, roots: CadNode[], actor: string): Promise<ImportSummary> {
  const s: ImportSummary = { partsCreated: 0, partsUpdated: 0, linesCreated: 0, linesUpdated: 0, linesRemoved: 0, rootIds: [] };
  return tx(async (c) => {
    const seen = new Map<string, string>();
    for (const root of roots) s.rootIds.push(await upsertNode(c, programId, fileName, root, seen, s));
    return s;
  }, actor);
}

async function upsertNode(c: PoolClient, programId: string, file: string, n: CadNode, seen: Map<string, string>, s: ImportSummary): Promise<string> {
  const done = seen.get(n.part_number);
  if (done) return done;

  const kind = n.children?.length ? "assembly" : "part";
  const existing = await c.query("SELECT id, program_id FROM parts WHERE part_number = $1", [n.part_number]);
  let id: string;
  if (existing.rows[0]) {
    id = existing.rows[0].id;
    if (existing.rows[0].program_id !== programId && kind === "assembly") {
      throw new HttpError(409, `${n.part_number} belongs to another program; its structure can't be changed from here`);
    }
    const u = await c.query(
      `UPDATE parts SET name = $2, cad_source = $3, kind = CASE WHEN $4::part_kind = 'assembly' THEN 'assembly'::part_kind ELSE kind END
        WHERE id = $1 AND (name, cad_source, kind) IS DISTINCT FROM ($2, $3, CASE WHEN $4::part_kind = 'assembly' THEN 'assembly'::part_kind ELSE kind END)`,
      [id, n.name || n.part_number, file, kind],
    );
    s.partsUpdated += u.rowCount ?? 0;
  } else {
    const ins = await c.query(
      "INSERT INTO parts (program_id, part_number, name, kind, material, cad_source) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
      [programId, n.part_number, n.name || n.part_number, kind, n.description || null, file],
    );
    id = ins.rows[0].id;
    s.partsCreated++;
  }
  seen.set(n.part_number, id);

  if (kind === "assembly") {
    const keep: string[] = [];
    for (const [i, ch] of (n.children ?? []).entries()) {
      const childId = await upsertNode(c, programId, file, ch, seen, s);
      keep.push(childId);
      const r = await c.query(
        `INSERT INTO bom_lines (parent_id, child_id, quantity, find_number) VALUES ($1, $2, $3, $4)
         ON CONFLICT (parent_id, child_id) DO UPDATE SET quantity = EXCLUDED.quantity
           WHERE bom_lines.quantity IS DISTINCT FROM EXCLUDED.quantity
         RETURNING (xmax = 0) AS inserted`,
        [id, childId, ch.quantity, (i + 1) * 10],
      );
      if (r.rows[0]?.inserted) s.linesCreated++;
      else if (r.rows[0]) s.linesUpdated++;
    }
    const del = await c.query("DELETE FROM bom_lines WHERE parent_id = $1 AND NOT (child_id = ANY ($2::uuid[]))", [id, keep]);
    s.linesRemoved += del.rowCount ?? 0;
  }
  return id;
}
