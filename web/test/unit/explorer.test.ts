import { describe, expect, it } from "vitest";
import type { BomRow } from "@/lib/types";
import { explorer, expandToDepth, rowKey, subtreeTotals, toggle, visibleRows } from "@/store/explorer";

// T-0 = 2 x A + 3 x P1 ; A = 4 x P1 + 1 x P2 (same as the DB fixture)
const row = (path: string[], kind: "assembly" | "part", qtyPer: number, unitMass: number | null = null, unitCost: number | null = null): BomRow => ({
  depth: path.length - 1,
  path,
  lineId: null,
  parentId: path.at(-2) ?? null,
  partId: path.at(-1)!,
  partNumber: path.at(-1)!,
  name: path.at(-1) === "P2" ? "Housing" : path.at(-1)!,
  kind,
  material: null,
  revision: "A",
  qtyPer,
  extQty: qtyPer,
  unitMass,
  unitCost,
});

const rows: BomRow[] = [
  row(["T-0"], "assembly", 1),
  row(["T-0", "A"], "assembly", 2),
  row(["T-0", "A", "P1"], "part", 4, 1.5, 2),
  row(["T-0", "A", "P2"], "part", 1, 10, 5),
  row(["T-0", "P1"], "part", 3, 1.5, 2),
];

const base = { expanded: {}, filter: "", onlyMissingMass: false };

describe("visibleRows", () => {
  it("shows only the root when nothing is expanded", () => {
    expect(visibleRows(rows, base).map(rowKey)).toEqual(["T-0"]);
  });

  it("shows children of expanded nodes only", () => {
    const vis = visibleRows(rows, { ...base, expanded: { "T-0": true } });
    expect(vis.map(rowKey)).toEqual(["T-0", "T-0/A", "T-0/P1"]);
  });

  it("keeps the ancestors of filter hits", () => {
    const vis = visibleRows(rows, { ...base, filter: "housing" });
    expect(vis.map(rowKey)).toEqual(["T-0", "T-0/A", "T-0/A/P2"]);
  });

  it("finds parts with no mass", () => {
    const withGap = [...rows, row(["T-0", "X"], "part", 1, null)];
    expect(visibleRows(withGap, { ...base, onlyMissingMass: true }).map(rowKey)).toEqual(["T-0", "T-0/X"]);
  });
});

describe("explorer reducer", () => {
  it("toggles and expands to a depth", () => {
    let s = explorer.reducer(undefined, toggle("T-0"));
    expect(s.expanded).toEqual({ "T-0": true });
    s = explorer.reducer(s, toggle("T-0"));
    expect(s.expanded).toEqual({});
    s = explorer.reducer(s, expandToDepth({ rows, depth: 2 }));
    expect(Object.keys(s.expanded).sort()).toEqual(["T-0", "T-0/A"]);
  });
});

describe("subtreeTotals", () => {
  it("matches the SQL rollup for the fixture (36.5 kg, $32)", () => {
    const t = subtreeTotals(rows);
    expect(t.get("T-0")).toEqual({ mass: 36.5, cost: 32 });
    expect(t.get("T-0/A")).toEqual({ mass: 32, cost: 26 }); // 2 x (6 + 10)
  });
});
