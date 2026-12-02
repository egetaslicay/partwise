// Loads the demo programs. Wipes existing data first.
// Usage: DATABASE_URL=... npm run db:seed
import { Pool } from "pg";
import { programsSeed } from "../src/db/seed-data";
import { loadPrograms } from "../src/db/load";

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL ?? "postgres://partwise:partwise@localhost:5432/partwise" });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("TRUNCATE programs, parts, bom_lines, change_requests, change_items, audit_log RESTART IDENTITY CASCADE");
    await client.query("ALTER SEQUENCE change_request_seq RESTART");
    const ids = await loadPrograms(client, programsSeed);
    await seedChanges(client, ids);
    await client.query("COMMIT");
    const { rows } = await client.query("SELECT part_number, round(total_mass_kg, 1) AS kg, round(total_cost) AS usd FROM v_assembly_rollups WHERE is_top_level ORDER BY part_number");
    console.table(rows);
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
    await pool.end();
  }
}

// A couple of open change requests so the review screens have something in them.
async function seedChanges(client: import("pg").PoolClient, ids: Map<string, string>) {
  const program = ids.get("program:EVC1")!;
  const cr1 = await client.query(
    `INSERT INTO change_requests (program_id, title, reason, status, requested_by)
     VALUES ($1, 'B-pillar gauge reduction', 'CAE shows margin on side-pole; drop reinforcement gauge 1.8 -> 1.6 mm.', 'submitted', 'j.ramirez')
     RETURNING id`,
    [program],
  );
  await client.query(
    `INSERT INTO change_items (change_request_id, field, part_id, old_value, new_value) VALUES ($1, 'mass_kg', $2, 9.8, 8.9)`,
    [cr1.rows[0].id, ids.get("C1-1302")],
  );
  const cr2 = await client.query(
    `INSERT INTO change_requests (program_id, title, reason, status, requested_by)
     VALUES ($1, 'Remove one busbar per module', 'New cell tab layout needs 45 busbars instead of 46.', 'draft', 'a.chen')
     RETURNING id`,
    [program],
  );
  const line = await client.query(
    `SELECT b.id FROM bom_lines b JOIN parts p ON p.id = b.parent_id JOIN parts c ON c.id = b.child_id
     WHERE p.part_number = 'C1-2100' AND c.part_number = 'C1-2103'`,
  );
  await client.query(
    `INSERT INTO change_items (change_request_id, field, bom_line_id, old_value, new_value) VALUES ($1, 'quantity', $2, 46, 45)`,
    [cr2.rows[0].id, line.rows[0].id],
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
