import type { PoolClient } from "pg";
import type { ProgramDef } from "./seed-data";

// Inserts programs, their parts and BOM lines. Parts may be shared across
// programs (a module reused in a storage product); the first program to
// define a part number owns it. Returns part number -> id, plus "program:CODE" -> id.
export async function loadPrograms(client: PoolClient, programs: ProgramDef[]): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  for (const prog of programs) {
    const { rows } = await client.query(
      "INSERT INTO programs (code, name, description) VALUES ($1, $2, $3) RETURNING id",
      [prog.code, prog.name, prog.description],
    );
    ids.set(`program:${prog.code}`, rows[0].id);
    for (const p of prog.parts) {
      if (ids.has(p.pn)) continue;
      const kind = p.children?.length ? "assembly" : "part";
      const res = await client.query(
        `INSERT INTO parts (program_id, part_number, name, kind, material, mass_kg, unit_cost)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [rows[0].id, p.pn, p.name, kind, p.material ?? null, p.massKg ?? null, p.cost ?? null],
      );
      ids.set(p.pn, res.rows[0].id);
    }
  }
  for (const prog of programs) {
    for (const p of prog.parts) {
      for (const [i, [childPn, qty]] of (p.children ?? []).entries()) {
        const child = ids.get(childPn);
        if (!child) throw new Error(`${p.pn} references unknown part ${childPn}`);
        await client.query(
          "INSERT INTO bom_lines (parent_id, child_id, quantity, find_number) VALUES ($1, $2, $3, $4)",
          [ids.get(p.pn), child, qty, (i + 1) * 10],
        );
      }
    }
  }
  return ids;
}
