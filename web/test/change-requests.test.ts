import { Client } from "pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { pool, resetWithFixture } from "./db";

let ids: Map<string, string>;
beforeEach(async () => {
  ids = await resetWithFixture();
});
afterAll(() => pool.end());

async function newRequest(status = "submitted"): Promise<string> {
  const { rows } = await pool.query(
    "INSERT INTO change_requests (program_id, title, status, requested_by) VALUES ($1, 'test', $2, 'tester') RETURNING id",
    [ids.get("program:TST"), status],
  );
  return rows[0].id;
}

async function lineId(parent: string, child: string): Promise<string> {
  const { rows } = await pool.query("SELECT id FROM bom_lines WHERE parent_id = $1 AND child_id = $2", [ids.get(parent), ids.get(child)]);
  return rows[0].id;
}

async function impact(cr: string) {
  const { rows } = await pool.query(
    "SELECT part_number, mass_before::float, mass_delta::float, mass_after::float, cost_delta::float FROM change_request_impact($1)",
    [cr],
  );
  return rows;
}

describe("change request numbering", () => {
  it("hands out sequential ECR numbers", async () => {
    const a = await newRequest();
    const b = await newRequest();
    const { rows } = await pool.query("SELECT number FROM change_requests WHERE id IN ($1, $2) ORDER BY number", [a, b]);
    expect(rows[0].number).toMatch(/^ECR-\d{4}$/);
    expect(rows[0].number < rows[1].number).toBe(true);
  });
});

describe("change_request_impact", () => {
  it("scales a part mass change by how many the top assembly uses", async () => {
    const cr = await newRequest();
    await pool.query("INSERT INTO change_items (change_request_id, field, part_id, old_value, new_value) VALUES ($1, 'mass_kg', $2, 1.5, 1.0)", [cr, ids.get("P1")]);
    // 11 x P1 per T-0 -> -5.5 kg
    expect(await impact(cr)).toEqual([{ part_number: "T-0", mass_before: 36.5, mass_delta: -5.5, mass_after: 31, cost_delta: 0 }]);
  });

  it("turns a quantity change into the child's rolled-up mass times the parent's usage", async () => {
    const cr = await newRequest();
    await pool.query("INSERT INTO change_items (change_request_id, field, bom_line_id, old_value, new_value) VALUES ($1, 'quantity', $2, 1, 2)", [cr, await lineId("A", "P2")]);
    // one more P2 (10 kg, $5) per A, and T-0 uses 2 x A
    expect(await impact(cr)).toEqual([{ part_number: "T-0", mass_before: 36.5, mass_delta: 20, mass_after: 56.5, cost_delta: 10 }]);
  });

  it("combines several items in one request", async () => {
    const cr = await newRequest();
    await pool.query("INSERT INTO change_items (change_request_id, field, part_id, old_value, new_value) VALUES ($1, 'unit_cost', $2, 2, 3)", [cr, ids.get("P1")]);
    await pool.query("INSERT INTO change_items (change_request_id, field, bom_line_id, old_value, new_value) VALUES ($1, 'quantity', $2, 3, 1)", [cr, await lineId("T-0", "P1")]);
    const [row] = await impact(cr);
    // cost: +1 x 11 = +11, quantity: -2 x P1 (1.5 kg, $2) = -3 kg, -$4
    expect(row).toMatchObject({ part_number: "T-0", mass_delta: -3, cost_delta: 7 });
  });
});

describe("apply_change_request", () => {
  it("applies every item, bumps revisions once and closes the request", async () => {
    const cr = await newRequest();
    await pool.query("INSERT INTO change_items (change_request_id, field, part_id, old_value, new_value) VALUES ($1, 'mass_kg', $2, 1.5, 1.0)", [cr, ids.get("P1")]);
    await pool.query("INSERT INTO change_items (change_request_id, field, part_id, old_value, new_value) VALUES ($1, 'unit_cost', $2, 2, 2.5)", [cr, ids.get("P1")]);
    const { rows } = await pool.query("SELECT apply_change_request($1, 'reviewer') AS n", [cr]);
    expect(rows[0].n).toBe(2);

    const part = await pool.query("SELECT mass_kg::float, unit_cost::float, revision FROM parts WHERE part_number = 'P1'");
    expect(part.rows[0]).toEqual({ mass_kg: 1, unit_cost: 2.5, revision: "B" });
    const req = await pool.query("SELECT status, decided_at IS NOT NULL AS decided FROM change_requests WHERE id = $1", [cr]);
    expect(req.rows[0]).toEqual({ status: "applied", decided: true });
    const audit = await pool.query("SELECT DISTINCT changed_by FROM audit_log WHERE row_id = $1 AND action = 'UPDATE'", [ids.get("P1")]);
    expect(audit.rows).toEqual([{ changed_by: "reviewer" }]);
  });

  it("refuses requests that are not submitted", async () => {
    const cr = await newRequest("draft");
    await expect(pool.query("SELECT apply_change_request($1, 'x')", [cr])).rejects.toThrow(/only submitted requests can be applied/);
  });

  it("rolls everything back when a value changed since the request was written", async () => {
    const cr = await newRequest();
    await pool.query("INSERT INTO change_items (change_request_id, field, part_id, old_value, new_value) VALUES ($1, 'unit_cost', $2, 5, 6)", [cr, ids.get("P2")]);
    await pool.query("INSERT INTO change_items (change_request_id, field, part_id, old_value, new_value) VALUES ($1, 'mass_kg', $2, 1.5, 1.0)", [cr, ids.get("P1")]);
    await pool.query("UPDATE parts SET mass_kg = 1.6 WHERE part_number = 'P1'"); // someone else edits P1

    await expect(pool.query("SELECT apply_change_request($1, 'x')", [cr])).rejects.toThrow(/stale change/);
    const p2 = await pool.query("SELECT unit_cost::float AS cost, revision FROM parts WHERE part_number = 'P2'");
    expect(p2.rows[0]).toEqual({ cost: 5, revision: "A" }); // first item was rolled back too
  });

  it("walks revisions A -> B -> ... -> Z -> AA", async () => {
    const { rows } = await pool.query("SELECT next_revision('A') a, next_revision('Y') y, next_revision('Z') z, next_revision('B.1') odd");
    expect(rows[0]).toEqual({ a: "B", y: "Z", z: "AA", odd: "B.1.1" });
  });
});

describe("change events", () => {
  it("notifies listeners when a request changes status", async () => {
    const listener = new Client({ connectionString: process.env.DATABASE_URL });
    await listener.connect();
    await listener.query("LISTEN partwise_events");
    const got = new Promise<Record<string, unknown>>((resolve) => listener.on("notification", (m) => resolve(JSON.parse(m.payload!))));
    const cr = await newRequest("draft");
    const event = await got;
    expect(event).toMatchObject({ type: "change_request", id: cr, status: "draft" });
    await listener.end();
  });
});
