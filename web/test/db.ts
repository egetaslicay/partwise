import { Pool, type PoolClient } from "pg";
import { loadPrograms } from "@/db/load";
import type { ProgramDef } from "@/db/seed-data";

export const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 4 });

// Small BOM that is easy to check by hand:
//   T-0 (top)  = 2 x A + 3 x P1
//   A          = 4 x P1 + 1 x P2
// so one T-0 uses 11 x P1 and 2 x P2.
export const fixture: ProgramDef = {
  code: "TST",
  name: "Test program",
  description: "fixture",
  parts: [
    { pn: "T-0", name: "Top", children: [["A", 2], ["P1", 3]] },
    { pn: "A", name: "Sub-assembly", children: [["P1", 4], ["P2", 1]] },
    { pn: "P1", name: "Bracket", material: "Steel", massKg: 1.5, cost: 2 },
    { pn: "P2", name: "Housing", material: "Al", massKg: 10, cost: 5 },
  ],
};

export async function resetWithFixture(): Promise<Map<string, string>> {
  const client = await pool.connect();
  try {
    await client.query("TRUNCATE programs, parts, bom_lines, change_requests, change_items, audit_log RESTART IDENTITY CASCADE");
    return await loadPrograms(client, [fixture]);
  } finally {
    client.release();
  }
}

export async function withClient<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    return await fn(c);
  } finally {
    c.release();
  }
}
