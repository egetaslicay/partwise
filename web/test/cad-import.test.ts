import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { pool as appPool } from "@/db/client";
import { importTree } from "@/server/cad-import";
import { pool, resetWithFixture } from "./db";

let ids: Map<string, string>;
beforeEach(async () => {
  ids = await resetWithFixture();
});
afterAll(async () => {
  await pool.end();
  await appPool.end();
});

const tree = (qty = 2) => [
  {
    part_number: "S-100",
    name: "Suspension",
    quantity: 1,
    children: [
      { part_number: "S-110", name: "Arm", quantity: 1, children: [{ part_number: "S-190", name: "Bolt", quantity: 1 }] },
      { part_number: "S-190", name: "Bolt", quantity: qty },
    ],
  },
];

async function lines(pn: string) {
  const { rows } = await pool.query(
    `SELECT c.part_number, b.quantity::float AS qty FROM bom_lines b JOIN parts p ON p.id = b.parent_id JOIN parts c ON c.id = b.child_id
      WHERE p.part_number = $1 ORDER BY c.part_number`,
    [pn],
  );
  return rows;
}

describe("CAD import", () => {
  it("creates parts once even when a part appears in several places", async () => {
    const s = await importTree(ids.get("program:TST")!, "susp.step", tree(), "importer");
    expect(s).toMatchObject({ partsCreated: 3, linesCreated: 3, linesRemoved: 0 });
    expect(await lines("S-100")).toEqual([
      { part_number: "S-110", qty: 1 },
      { part_number: "S-190", qty: 2 },
    ]);
    const { rows } = await pool.query("SELECT DISTINCT changed_by FROM audit_log WHERE table_name = 'parts' AND after->>'part_number' LIKE 'S-%'");
    expect(rows).toEqual([{ changed_by: "importer" }]);
  });

  it("is idempotent and picks up quantity and structure changes", async () => {
    const pid = ids.get("program:TST")!;
    await importTree(pid, "susp.step", tree(), "importer");
    expect(await importTree(pid, "susp.step", tree(), "importer")).toMatchObject({ partsCreated: 0, partsUpdated: 0, linesCreated: 0, linesUpdated: 0 });

    expect(await importTree(pid, "susp.step", tree(4), "importer")).toMatchObject({ linesUpdated: 1 });
    const trimmed = [{ ...tree()[0], children: [tree()[0].children[0]] }];
    expect(await importTree(pid, "susp.step", trimmed, "importer")).toMatchObject({ linesRemoved: 1 });
    expect(await lines("S-100")).toEqual([{ part_number: "S-110", qty: 1 }]);
  });

  it("rolls back the whole import when it would create a cycle", async () => {
    // existing: A contains P1. CAD claims P1 contains A.
    const bad = [{ part_number: "P1", name: "Bracket", quantity: 1, children: [{ part_number: "A", name: "Sub-assembly", quantity: 1 }] }];
    await expect(importTree(ids.get("program:TST")!, "bad.step", [{ part_number: "NEW-1", name: "New", quantity: 1 }, ...bad], "importer")).rejects.toMatchObject({
      code: "23514",
    });
    const { rows } = await pool.query("SELECT count(*)::int AS n FROM parts WHERE part_number = 'NEW-1'");
    expect(rows[0].n).toBe(0);
  });
});
