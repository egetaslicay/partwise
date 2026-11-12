"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { kg, qty, usd } from "@/lib/format";
import type { AuditEntry, BomRow, Part, WhereUsed } from "@/lib/types";
import { useAppDispatch, useAppSelector } from "@/store";
import { addItem, start } from "@/store/change-draft";

type Detail = { part: Part; whereUsed: WhereUsed[]; history: AuditEntry[] };

const FIELDS = ["mass_kg", "unit_cost", "quantity", "revision", "name"];

function describe(h: AuditEntry): string {
  if (h.action === "INSERT") return h.tableName === "parts" ? "created" : "added to BOM";
  if (h.action === "DELETE") return h.tableName === "parts" ? "deleted" : "removed from BOM";
  const diffs = FIELDS.filter((f) => h.before?.[f] !== h.after?.[f]).map((f) => `${f} ${h.before?.[f] ?? "∅"} → ${h.after?.[f] ?? "∅"}`);
  return diffs.join(", ") || "updated";
}

export function PartPanel({ rows, programId }: { rows: BomRow[]; programId: string }) {
  const id = useAppSelector((s) => s.explorer.selectedPartId);
  const draftCount = useAppSelector((s) => (s.changeDraft.programId === programId ? s.changeDraft.items.length : 0));
  const dispatch = useAppDispatch();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    const ctl = new AbortController();
    fetch(`/api/parts/${id}`, { signal: ctl.signal })
      .then(async (r) => (r.ok ? r.json() : Promise.reject((await r.json()).error)))
      .then((d: Detail) => {
        setDetail(d);
        setError(null);
      })
      .catch((e) => {
        if (!ctl.signal.aborted) setError(String(e));
      });
    return () => ctl.abort();
  }, [id]);

  if (!id) return <div className="card side muted">Select a row to see where the part is used and its history.</div>;
  if (error) return <div className="card side error">{error}</div>;
  if (!detail || detail.part.id !== id) return <div className="card side muted">Loading…</div>;

  const { part, whereUsed, history } = detail;
  // BOM lines in this tree that place the selected part, for quantity edits
  const lines = rows.filter((r) => r.partId === id && r.lineId).filter((r, i, all) => all.findIndex((x) => x.lineId === r.lineId) === i);

  const draft = (field: "mass_kg" | "unit_cost") => {
    dispatch(start({ programId }));
    dispatch(addItem({ field, targetId: part.id, label: `${part.partNumber} ${field === "mass_kg" ? "mass" : "cost"}`, current: field === "mass_kg" ? part.massKg : part.unitCost }));
  };
  const draftQty = (r: BomRow) => {
    const parent = rows.find((p) => p.partId === r.parentId);
    dispatch(start({ programId }));
    dispatch(addItem({ field: "quantity", targetId: r.lineId!, label: `${parent?.partNumber ?? "?"} → ${part.partNumber} qty`, current: r.qtyPer }));
  };

  return (
    <div className="card side">
      <div className="mono muted">{part.kind}</div>
      <div style={{ fontWeight: 600, fontSize: 16 }}>
        <span className="mono">{part.partNumber}</span> {part.name}
      </div>
      <dl className="kv" style={{ marginTop: 12 }}>
        <dt>Revision</dt>
        <dd className="mono">{part.revision}</dd>
        <dt>Material</dt>
        <dd>{part.material ?? "—"}</dd>
        {part.kind === "part" && (
          <>
            <dt>Unit mass</dt>
            <dd className="mono">{kg(part.massKg)}</dd>
            <dt>Unit cost</dt>
            <dd className="mono">{usd(part.unitCost)}</dd>
          </>
        )}
        {part.cadSource && (
          <>
            <dt>CAD source</dt>
            <dd className="mono">{part.cadSource}</dd>
          </>
        )}
      </dl>

      <h2>Propose a change</h2>
      <div className="toolbar">
        {part.kind === "part" && (
          <>
            <button className="btn small" onClick={() => draft("mass_kg")}>
              Mass
            </button>
            <button className="btn small" onClick={() => draft("unit_cost")}>
              Cost
            </button>
          </>
        )}
        {lines.map((r) => (
          <button key={r.lineId} className="btn small" onClick={() => draftQty(r)}>
            Qty in {rows.find((p) => p.partId === r.parentId)?.partNumber}
          </button>
        ))}
      </div>
      {draftCount > 0 && (
        <Link className="btn primary small" href={`/changes/new?program=${programId}`}>
          Open draft ({draftCount} item{draftCount === 1 ? "" : "s"}) →
        </Link>
      )}

      <h2>Where used</h2>
      {whereUsed.length === 0 && <div className="muted">Top-level product.</div>}
      <table>
        <tbody>
          {whereUsed.map((w) => (
            <tr key={w.ancestorId}>
              <td className="mono">
                <Link href={`/assemblies/${w.ancestorId}`}>{w.partNumber}</Link>
              </td>
              <td className="muted">{w.isTopLevel ? "top level" : `${w.levels} up`}</td>
              <td className="num">× {qty(w.extQty)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>History</h2>
      {history.length === 0 && <div className="muted">No changes recorded.</div>}
      {history.slice(0, 12).map((h) => (
        <div className="hist" key={h.id}>
          <div>{describe(h)}</div>
          <div className="muted">
            {h.changedBy ?? "system"} · {new Date(h.at).toLocaleString()}
          </div>
        </div>
      ))}
    </div>
  );
}
