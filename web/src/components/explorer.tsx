"use client";

import Link from "next/link";
import { useEffect, useMemo } from "react";
import { kg, qty, usd } from "@/lib/format";
import type { BomRow } from "@/lib/types";
import { useAppDispatch, useAppSelector } from "@/store";
import { collapseAll, expandToDepth, rowKey, select, setFilter, setOnlyMissingMass, subtreeTotals, toggle, visibleRows } from "@/store/explorer";
import { PartPanel } from "./part-panel";

export function Explorer({ rows, programId }: { rows: BomRow[]; programId: string }) {
  const dispatch = useAppDispatch();
  const s = useAppSelector((st) => st.explorer);
  const totals = useMemo(() => subtreeTotals(rows), [rows]);
  const visible = useMemo(() => visibleRows(rows, s), [rows, s]);
  const rootMass = totals.get(rows[0] ? rowKey(rows[0]) : "")?.mass ?? 0;

  // open the first two levels the first time a tree is shown
  useEffect(() => {
    dispatch(expandToDepth({ rows, depth: 1 }));
  }, [rows, dispatch]);

  return (
    <div className="split">
      <div>
        <div className="toolbar">
          <input placeholder="Filter by part number or name" value={s.filter} onChange={(e) => dispatch(setFilter(e.target.value))} style={{ width: 280 }} />
          <label style={{ margin: 0, display: "flex", gap: 6, alignItems: "center" }}>
            <input type="checkbox" checked={s.onlyMissingMass} onChange={(e) => dispatch(setOnlyMissingMass(e.target.checked))} /> missing mass
          </label>
          <span style={{ flex: 1 }} />
          <button className="btn small" onClick={() => dispatch(expandToDepth({ rows, depth: 99 }))}>
            Expand all
          </button>
          <button className="btn small" onClick={() => dispatch(collapseAll())}>
            Collapse
          </button>
        </div>
        <div className="card tree-wrap">
          <table>
            <thead>
              <tr>
                <th>Part</th>
                <th>Name</th>
                <th className="num">Qty</th>
                <th className="num">Ext qty</th>
                <th className="num">Mass</th>
                <th className="num">Cost</th>
                <th style={{ width: 120 }}>Share of mass</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => {
                const key = rowKey(r);
                const t = totals.get(key);
                const open = !!s.expanded[key];
                const share = rootMass > 0 && t ? (t.mass * (r.extQty / r.qtyPer)) / rootMass : 0;
                return (
                  <tr key={key} className={s.selectedPartId === r.partId ? "sel" : undefined} onClick={() => dispatch(select(r.partId))} style={{ cursor: "pointer" }}>
                    <td className="mono" style={{ paddingLeft: 10 + r.depth * 18, whiteSpace: "nowrap" }}>
                      <span
                        className="twisty"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (r.kind === "assembly") dispatch(toggle(key));
                        }}
                      >
                        {r.kind === "assembly" ? (open || s.filter ? "▾" : "▸") : ""}
                      </span>
                      {r.kind === "assembly" && r.depth > 0 ? <Link href={`/assemblies/${r.partId}`}>{r.partNumber}</Link> : r.partNumber}{" "}
                      <span className="muted">{r.revision}</span>
                    </td>
                    <td>
                      {r.name} {r.kind === "part" && r.unitMass == null && <span className="warn">· no mass</span>}
                    </td>
                    <td className="num">{qty(r.qtyPer)}</td>
                    <td className="num muted">{qty(r.extQty)}</td>
                    <td className="num">{kg(t?.mass)}</td>
                    <td className="num">{usd(t?.cost)}</td>
                    <td>
                      <div className="bar">
                        <span style={{ width: `${Math.min(100, share * 100)}%` }} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <PartPanel rows={rows} programId={programId} />
    </div>
  );
}
