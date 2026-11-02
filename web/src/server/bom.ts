import "server-only";
import type { AssemblyRollup, AuditEntry, BomRow, Part, Program, ProgramSummary, WhereUsed } from "@/lib/types";
import { num, query } from "./sql";

type RollupRow = {
  id: string;
  program_id: string;
  part_number: string;
  name: string;
  revision: string;
  is_top_level: boolean;
  total_mass_kg: string;
  total_cost: string;
  part_count: string;
  unique_parts: number;
  max_depth: number;
  missing_mass: number;
};

const toRollup = (r: RollupRow): AssemblyRollup => ({
  id: r.id,
  programId: r.program_id,
  partNumber: r.part_number,
  name: r.name,
  revision: r.revision,
  isTopLevel: r.is_top_level,
  totalMassKg: Number(r.total_mass_kg),
  totalCost: Number(r.total_cost),
  partCount: Number(r.part_count),
  uniqueParts: r.unique_parts,
  maxDepth: r.max_depth,
  missingMass: r.missing_mass,
});

export async function listPrograms(): Promise<ProgramSummary[]> {
  const programs = await query<Program>("SELECT id, code, name, description FROM programs ORDER BY code");
  const tops = await query<RollupRow>("SELECT * FROM v_assembly_rollups WHERE is_top_level ORDER BY part_number");
  const open = await query<{ program_id: string; n: string }>(
    "SELECT program_id, count(*) AS n FROM change_requests WHERE status IN ('draft', 'submitted') GROUP BY program_id",
  );
  const openBy = new Map(open.map((o) => [o.program_id, Number(o.n)]));
  return programs.map((p) => ({
    ...p,
    topLevel: tops.filter((t) => t.program_id === p.id).map(toRollup),
    openChanges: openBy.get(p.id) ?? 0,
  }));
}

export async function getProgram(id: string): Promise<Program | null> {
  const [p] = await query<Program>("SELECT id, code, name, description FROM programs WHERE id = $1", [id]);
  return p ?? null;
}

export async function getRollup(assemblyId: string): Promise<AssemblyRollup | null> {
  const [r] = await query<RollupRow>("SELECT * FROM v_assembly_rollups WHERE id = $1", [assemblyId]);
  return r ? toRollup(r) : null;
}

export async function explode(rootId: string): Promise<BomRow[]> {
  const rows = await query<{
    depth: number;
    path: string[];
    line_id: string | null;
    parent_id: string | null;
    part_id: string;
    part_number: string;
    name: string;
    kind: "assembly" | "part";
    material: string | null;
    revision: string;
    qty_per: string;
    ext_qty: string;
    unit_mass: string | null;
    unit_cost: string | null;
  }>("SELECT * FROM bom_explode($1)", [rootId]);
  return rows.map((r) => ({
    depth: r.depth,
    path: r.path,
    lineId: r.line_id,
    parentId: r.parent_id,
    partId: r.part_id,
    partNumber: r.part_number,
    name: r.name,
    kind: r.kind,
    material: r.material,
    revision: r.revision,
    qtyPer: Number(r.qty_per),
    extQty: Number(r.ext_qty),
    unitMass: num(r.unit_mass),
    unitCost: num(r.unit_cost),
  }));
}

export async function getPart(id: string): Promise<Part | null> {
  const [r] = await query<{
    id: string;
    program_id: string;
    part_number: string;
    name: string;
    kind: "assembly" | "part";
    material: string | null;
    mass_kg: string | null;
    unit_cost: string | null;
    revision: string;
    cad_source: string | null;
    updated_at: Date;
  }>("SELECT * FROM parts WHERE id = $1", [id]);
  if (!r) return null;
  return {
    id: r.id,
    programId: r.program_id,
    partNumber: r.part_number,
    name: r.name,
    kind: r.kind,
    material: r.material,
    massKg: num(r.mass_kg),
    unitCost: num(r.unit_cost),
    revision: r.revision,
    cadSource: r.cad_source,
    updatedAt: r.updated_at.toISOString(),
  };
}

// Paths through different parents are summed, so a hinge used in four doors
// that are each used once reads as 4 per vehicle.
export async function whereUsed(partId: string): Promise<WhereUsed[]> {
  const rows = await query<{
    ancestor_id: string;
    part_number: string;
    name: string;
    levels: number;
    ext_qty: string;
    is_top_level: boolean;
  }>(
    `SELECT w.ancestor_id, p.part_number, p.name, min(w.levels) AS levels, sum(w.ext_qty) AS ext_qty, bool_or(w.is_top_level) AS is_top_level
       FROM v_where_used w
       JOIN parts p ON p.id = w.ancestor_id
      WHERE w.part_id = $1
      GROUP BY w.ancestor_id, p.part_number, p.name
      ORDER BY min(w.levels), p.part_number`,
    [partId],
  );
  return rows.map((r) => ({
    ancestorId: r.ancestor_id,
    partNumber: r.part_number,
    name: r.name,
    levels: r.levels,
    extQty: Number(r.ext_qty),
    isTopLevel: r.is_top_level,
  }));
}

// History of the part row plus the BOM lines underneath it.
export async function partHistory(partId: string, limit = 50): Promise<AuditEntry[]> {
  const rows = await query<{
    id: string;
    table_name: string;
    action: string;
    before: Record<string, unknown> | null;
    after: Record<string, unknown> | null;
    changed_by: string | null;
    at: Date;
  }>(
    `SELECT a.* FROM audit_log a
      WHERE a.row_id = $1
         OR (a.table_name = 'bom_lines' AND (a.after->>'parent_id' = $1::text OR a.before->>'parent_id' = $1::text))
      ORDER BY a.at DESC, a.id DESC
      LIMIT $2`,
    [partId, limit],
  );
  return rows.map((r) => ({
    id: Number(r.id),
    tableName: r.table_name,
    action: r.action,
    before: r.before,
    after: r.after,
    changedBy: r.changed_by,
    at: r.at.toISOString(),
  }));
}

export async function searchParts(programId: string, q: string, limit = 20) {
  return query<{ id: string; part_number: string; name: string; kind: string }>(
    `SELECT id, part_number, name, kind FROM parts
      WHERE program_id = $1 AND (part_number ILIKE $2 OR name ILIKE $2)
      ORDER BY part_number LIMIT $3`,
    [programId, `%${q.replace(/[%_\\]/g, "\\$&")}%`, limit],
  );
}
