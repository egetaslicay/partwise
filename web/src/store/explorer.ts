import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { BomRow } from "@/lib/types";

// Tree rows are keyed by their path (part ids from the root), because the
// same part can show up under several parents.
export const rowKey = (r: Pick<BomRow, "path">) => r.path.join("/");

export type ExplorerState = {
  expanded: Record<string, true>;
  selectedPartId: string | null;
  filter: string;
  onlyMissingMass: boolean;
};

const initialState: ExplorerState = { expanded: {}, selectedPartId: null, filter: "", onlyMissingMass: false };

export const explorer = createSlice({
  name: "explorer",
  initialState,
  reducers: {
    toggle(s, a: PayloadAction<string>) {
      if (s.expanded[a.payload]) delete s.expanded[a.payload];
      else s.expanded[a.payload] = true;
    },
    expandToDepth(s, a: PayloadAction<{ rows: BomRow[]; depth: number }>) {
      s.expanded = {};
      for (const r of a.payload.rows) if (r.kind === "assembly" && r.depth < a.payload.depth) s.expanded[rowKey(r)] = true;
    },
    collapseAll(s) {
      s.expanded = {};
    },
    select(s, a: PayloadAction<string | null>) {
      s.selectedPartId = a.payload;
    },
    setFilter(s, a: PayloadAction<string>) {
      s.filter = a.payload;
    },
    setOnlyMissingMass(s, a: PayloadAction<boolean>) {
      s.onlyMissingMass = a.payload;
    },
  },
});

export const { toggle, expandToDepth, collapseAll, select, setFilter, setOnlyMissingMass } = explorer.actions;

// Which rows to draw. With no filter: a row is shown when every ancestor on
// its path is expanded. With a filter: matching rows plus their ancestors,
// so you can see where a hit sits in the tree.
export function visibleRows(rows: BomRow[], s: Pick<ExplorerState, "expanded" | "filter" | "onlyMissingMass">): BomRow[] {
  const q = s.filter.trim().toLowerCase();
  const filtering = q !== "" || s.onlyMissingMass;
  if (!filtering) {
    return rows.filter((r) => {
      for (let i = 1; i < r.path.length; i++) if (!s.expanded[r.path.slice(0, i).join("/")]) return false;
      return true;
    });
  }
  const keep = new Set<string>();
  for (const r of rows) {
    const textHit = q === "" || r.partNumber.toLowerCase().includes(q) || r.name.toLowerCase().includes(q);
    const massHit = !s.onlyMissingMass || (r.kind === "part" && r.unitMass == null);
    if (textHit && massHit) for (let i = 1; i <= r.path.length; i++) keep.add(r.path.slice(0, i).join("/"));
  }
  return rows.filter((r) => keep.has(rowKey(r)));
}

// Mass and cost of each row's subtree (per one of its parent), computed from
// the exploded rows so the tree can show per-node totals without another
// round trip. Rows come depth-first, so walking backwards sees children
// before their parent.
export function subtreeTotals(rows: BomRow[]): Map<string, { mass: number; cost: number }> {
  const out = new Map<string, { mass: number; cost: number }>();
  const childSums = new Map<string, { mass: number; cost: number }>();
  for (let i = rows.length - 1; i >= 0; i--) {
    const r = rows[i];
    const key = rowKey(r);
    const own = r.kind === "part" ? { mass: r.unitMass ?? 0, cost: r.unitCost ?? 0 } : (childSums.get(key) ?? { mass: 0, cost: 0 });
    const total = { mass: own.mass * r.qtyPer, cost: own.cost * r.qtyPer };
    out.set(key, total);
    if (r.path.length > 1) {
      const parent = r.path.slice(0, -1).join("/");
      const acc = childSums.get(parent) ?? { mass: 0, cost: 0 };
      childSums.set(parent, { mass: acc.mass + total.mass, cost: acc.cost + total.cost });
    }
  }
  return out;
}
