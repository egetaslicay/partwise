import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { pool, resetWithFixture } from "./db";

let ids: Map<string, string>;
beforeEach(async () => {
  ids = await resetWithFixture();
});
afterAll(() => pool.end());

describe("BOM cycle guard", () => {
  it("rejects an assembly that would contain its own parent", async () => {
    await expect(
      pool.query("INSERT INTO bom_lines (parent_id, child_id, quantity) VALUES ($1, $2, 1)", [ids.get("A"), ids.get("T-0")]),
    ).rejects.toThrow(/BOM cycle: T-0 already contains A/);
  });

  it("rejects a part used inside itself", async () => {
    await expect(
      pool.query("INSERT INTO bom_lines (parent_id, child_id, quantity) VALUES ($1, $1, 1)", [ids.get("A")]),
    ).rejects.toThrow(/BOM cycle: A already contains A|bom_lines_no_self/);
  });

  it("still allows reusing a part in several places", async () => {
    await pool.query("INSERT INTO bom_lines (parent_id, child_id, quantity) VALUES ($1, $2, 2)", [ids.get("T-0"), ids.get("P2")]);
    const { rows } = await pool.query("SELECT total_mass_kg::float AS m FROM assembly_rollup($1)", [ids.get("T-0")]);
    expect(rows[0].m).toBe(56.5);
  });
});

describe("constraints", () => {
  it("rejects zero and negative quantities", async () => {
    await expect(
      pool.query("UPDATE bom_lines SET quantity = 0 WHERE parent_id = $1", [ids.get("A")]),
    ).rejects.toThrow(/bom_lines_qty_positive/);
  });

  it("rejects negative mass", async () => {
    await expect(pool.query("UPDATE parts SET mass_kg = -1 WHERE part_number = 'P1'")).rejects.toThrow(/parts_mass_nonneg/);
  });
});

describe("audit log", () => {
  it("records who changed a part and what it was before", async () => {
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      await c.query("SELECT set_config('partwise.user', 'e.taslicay', true)");
      await c.query("UPDATE parts SET mass_kg = 1.2 WHERE part_number = 'P1'");
      await c.query("COMMIT");
    } finally {
      c.release();
    }
    const { rows } = await pool.query(
      "SELECT action, before->>'mass_kg' AS before, after->>'mass_kg' AS after, changed_by FROM audit_log WHERE row_id = $1 AND action = 'UPDATE'",
      [ids.get("P1")],
    );
    expect(rows).toEqual([{ action: "UPDATE", before: "1.5000", after: "1.2000", changed_by: "e.taslicay" }]);
  });

  it("bumps updated_at only when something changed", async () => {
    const before = await pool.query("SELECT updated_at FROM parts WHERE part_number = 'P1'");
    await pool.query("UPDATE parts SET name = name WHERE part_number = 'P1'");
    const same = await pool.query("SELECT updated_at FROM parts WHERE part_number = 'P1'");
    expect(same.rows[0].updated_at).toEqual(before.rows[0].updated_at);
  });
});
