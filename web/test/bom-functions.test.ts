import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { pool, resetWithFixture } from "./db";

let ids: Map<string, string>;
beforeEach(async () => {
  ids = await resetWithFixture();
});
afterAll(() => pool.end());

describe("bom_explode", () => {
  it("returns every line with extended quantities, depth-first by find number", async () => {
    const { rows } = await pool.query(
      "SELECT depth, part_number, qty_per::float, ext_qty::float FROM bom_explode($1)",
      [ids.get("T-0")],
    );
    expect(rows).toEqual([
      { depth: 0, part_number: "T-0", qty_per: 1, ext_qty: 1 },
      { depth: 1, part_number: "A", qty_per: 2, ext_qty: 2 },
      { depth: 2, part_number: "P1", qty_per: 4, ext_qty: 8 },
      { depth: 2, part_number: "P2", qty_per: 1, ext_qty: 2 },
      { depth: 1, part_number: "P1", qty_per: 3, ext_qty: 3 },
    ]);
  });
});

describe("assembly_rollup", () => {
  it("sums leaf mass and cost through every level", async () => {
    const { rows } = await pool.query(
      "SELECT total_mass_kg::float AS mass, total_cost::float AS cost, part_count::float AS count, unique_parts, max_depth FROM assembly_rollup($1)",
      [ids.get("T-0")],
    );
    // 11 x 1.5 + 2 x 10 = 36.5 kg ; 11 x 2 + 2 x 5 = 32
    expect(rows[0]).toEqual({ mass: 36.5, cost: 32, count: 13, unique_parts: 2, max_depth: 2 });
  });

  it("counts leaf parts that have no mass yet", async () => {
    await pool.query("UPDATE parts SET mass_kg = NULL WHERE part_number = 'P2'");
    const { rows } = await pool.query("SELECT missing_mass FROM assembly_rollup($1)", [ids.get("T-0")]);
    expect(rows[0].missing_mass).toBe(1);
  });
});

describe("v_where_used", () => {
  it("finds every ancestor and how many of the part each one uses", async () => {
    const { rows } = await pool.query(
      `SELECT p.part_number AS ancestor, sum(w.ext_qty)::float AS qty, bool_or(w.is_top_level) AS top
       FROM v_where_used w JOIN parts p ON p.id = w.ancestor_id
       WHERE w.part_id = $1 GROUP BY p.part_number ORDER BY p.part_number`,
      [ids.get("P1")],
    );
    expect(rows).toEqual([
      { ancestor: "A", qty: 4, top: false },
      { ancestor: "T-0", qty: 11, top: true },
    ]);
  });
});

describe("v_assembly_rollups", () => {
  it("flags only the top-level product", async () => {
    const { rows } = await pool.query("SELECT part_number, is_top_level FROM v_assembly_rollups ORDER BY part_number");
    expect(rows).toEqual([
      { part_number: "A", is_top_level: false },
      { part_number: "T-0", is_top_level: true },
    ]);
  });
});
