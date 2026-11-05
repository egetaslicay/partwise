import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { pool as appPool } from "@/db/client";
import * as changes from "@/server/changes";
import { pool, resetWithFixture } from "./db";

let ids: Map<string, string>;
const id = (k: string) => ids.get(k)!;
beforeEach(async () => {
  ids = await resetWithFixture();
});
afterAll(async () => {
  await pool.end();
  await appPool.end();
});

async function line(parent: string, child: string) {
  const { rows } = await pool.query("SELECT id FROM bom_lines WHERE parent_id = $1 AND child_id = $2", [id(parent), id(child)]);
  return rows[0].id as string;
}

describe("change request service", () => {
  it("records old values from the database, not the client", async () => {
    const cr = await changes.createChangeRequest({
      programId: id("program:TST"),
      title: "Lighter bracket",
      requestedBy: "tester",
      items: [{ field: "mass_kg", partId: id("P1"), newValue: 1.2 }],
    });
    const got = await changes.getChangeRequest(cr);
    expect(got?.number).toMatch(/^ECR-/);
    expect(got?.items).toMatchObject([{ field: "mass_kg", target: "P1", oldValue: 1.5, newValue: 1.2 }]);
    expect(got?.status).toBe("draft");
  });

  it("labels quantity items with parent → child", async () => {
    const cr = await changes.createChangeRequest({
      programId: id("program:TST"),
      title: "More housings",
      requestedBy: "tester",
      items: [{ field: "quantity", bomLineId: await line("A", "P2"), newValue: 2 }],
    });
    expect((await changes.getChangeRequest(cr))?.items[0].target).toBe("A → P2");
  });

  it("refuses direct edits to an assembly's mass", async () => {
    await expect(
      changes.createChangeRequest({
        programId: id("program:TST"),
        title: "Nope",
        requestedBy: "tester",
        items: [{ field: "mass_kg", partId: id("A"), newValue: 1 }],
      }),
    ).rejects.toMatchObject({ status: 422 });
    const { rows } = await pool.query("SELECT count(*)::int AS n FROM change_requests");
    expect(rows[0].n).toBe(0);
  });

  it("previews the same impact the saved request reports, and leaves nothing behind", async () => {
    const items = [
      { field: "unit_cost" as const, partId: id("P1"), newValue: 3 },
      { field: "quantity" as const, bomLineId: await line("T-0", "P1"), newValue: 1 },
    ];
    const preview = await changes.previewImpact(id("program:TST"), items);
    const cr = await changes.createChangeRequest({ programId: id("program:TST"), title: "Both", requestedBy: "tester", items });
    expect(preview).toEqual(await changes.impact(cr));
    expect(preview[0]).toMatchObject({ partNumber: "T-0", massDelta: -3, costDelta: 7 });
    const { rows } = await pool.query("SELECT count(*)::int AS n FROM change_requests");
    expect(rows[0].n).toBe(1);
  });

  it("walks draft → submitted → applied", async () => {
    const cr = await changes.createChangeRequest({ programId: id("program:TST"), title: "Empty first", requestedBy: "tester", items: [] });
    await expect(changes.submit(cr, "tester")).rejects.toMatchObject({ status: 409 });
    await changes.addItems(cr, [{ field: "mass_kg", partId: id("P2"), newValue: 9 }]);
    await changes.submit(cr, "tester");
    await expect(changes.addItems(cr, [{ field: "mass_kg", partId: id("P1"), newValue: 1 }])).rejects.toMatchObject({ status: 409 });
    expect(await changes.apply(cr, "reviewer")).toBe(1);
    expect((await changes.getChangeRequest(cr))?.status).toBe("applied");
    await expect(changes.reject(cr, "reviewer")).rejects.toMatchObject({ status: 409 });
  });

  it("lists by program and status", async () => {
    const a = await changes.createChangeRequest({ programId: id("program:TST"), title: "One", requestedBy: "tester", items: [] });
    await changes.createChangeRequest({ programId: id("program:TST"), title: "Two", requestedBy: "tester", items: [] });
    await changes.reject(a, "reviewer");
    expect(await changes.listChangeRequests({ status: "rejected" })).toHaveLength(1);
    expect(await changes.listChangeRequests({ programId: id("program:TST") })).toHaveLength(2);
  });
});
