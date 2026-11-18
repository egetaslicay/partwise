"use client";

import Link from "next/link";
import { useState } from "react";
import { qty } from "@/lib/format";
import type { CadNode } from "@/lib/validation";
import { useAppSelector } from "@/store";

type Parsed = { file_name: string; originating_system: string; schema: string; roots: CadNode[]; warnings: string[]; stats: { entities: number; products: number; usages: number }; parse_ms: number };
type Summary = { partsCreated: number; partsUpdated: number; linesCreated: number; linesUpdated: number; linesRemoved: number; rootIds: string[] };

function Tree({ node, depth = 0 }: { node: CadNode; depth?: number }) {
  return (
    <>
      <tr>
        <td className="mono" style={{ paddingLeft: 10 + depth * 18 }}>
          {node.children?.length ? "▾ " : "  "}
          {node.part_number}
        </td>
        <td>{node.name}</td>
        <td className="num">{qty(node.quantity)}</td>
      </tr>
      {node.children?.map((c) => <Tree key={c.part_number} node={c} depth={depth + 1} />)}
    </>
  );
}

export function CadImport({ programs }: { programs: { id: string; code: string; name: string }[] }) {
  const author = useAppSelector((s) => s.changeDraft.requestedBy);
  const [programId, setProgramId] = useState(programs[0]?.id ?? "");
  const [by, setBy] = useState(author);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);

  const upload = async (file: File) => {
    setBusy(true);
    setError(null);
    setParsed(null);
    setSummary(null);
    const form = new FormData();
    form.append("file", file);
    const res = await fetch("/api/cad/parse", { method: "POST", body: form });
    const body = await res.json();
    setBusy(false);
    if (!res.ok) return setError(body.error);
    setParsed(body);
  };

  const commit = async () => {
    if (!parsed) return;
    setBusy(true);
    setError(null);
    const res = await fetch("/api/cad/import", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ programId, fileName: parsed.file_name, importedBy: by, roots: parsed.roots }),
    });
    const body = await res.json();
    setBusy(false);
    if (!res.ok) return setError(body.issues?.[0]?.message ?? body.error);
    setSummary(body);
  };

  return (
    <div className="split">
      <div>
        <label
          className={over ? "drop over" : "drop"}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            const f = e.dataTransfer.files[0];
            if (f) void upload(f);
          }}
        >
          <input type="file" accept=".step,.stp" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          {busy ? "Working…" : "Drop a .step file here, or click to choose one"}
        </label>
        {error && <div className="error">{error}</div>}
        {parsed && (
          <>
            <h2>Product structure</h2>
            <div className="card" style={{ padding: 0 }}>
              <table>
                <thead>
                  <tr>
                    <th>Part number</th>
                    <th>Name</th>
                    <th className="num">Qty</th>
                  </tr>
                </thead>
                <tbody>
                  {parsed.roots.map((r) => (
                    <Tree key={r.part_number} node={r} />
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
      <div className="card side">
        {!parsed && <div className="muted">Nothing parsed yet.</div>}
        {parsed && (
          <>
            <dl className="kv">
              <dt>File</dt>
              <dd className="mono">{parsed.file_name}</dd>
              <dt>From</dt>
              <dd>{parsed.originating_system || "unknown"}</dd>
              <dt>Schema</dt>
              <dd className="mono">{parsed.schema}</dd>
              <dt>Entities</dt>
              <dd className="mono">{parsed.stats.entities.toLocaleString()}</dd>
              <dt>Products</dt>
              <dd className="mono">{parsed.stats.products}</dd>
              <dt>Usages</dt>
              <dd className="mono">{parsed.stats.usages}</dd>
              <dt>Parse time</dt>
              <dd className="mono">{parsed.parse_ms} ms</dd>
            </dl>
            {parsed.warnings.map((w) => (
              <div key={w} className="warn" style={{ fontSize: 12, marginTop: 6 }}>
                {w}
              </div>
            ))}
            <label>Merge into program</label>
            <select value={programId} onChange={(e) => setProgramId(e.target.value)}>
              {programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.name}
                </option>
              ))}
            </select>
            <label>Imported by</label>
            <input value={by} onChange={(e) => setBy(e.target.value)} placeholder="your name" />
            <div style={{ marginTop: 14 }}>
              <button className="btn primary" disabled={busy || !!summary} onClick={commit}>
                Import into BOM
              </button>
            </div>
          </>
        )}
        {summary && (
          <div style={{ marginTop: 14 }}>
            <div className="good">Imported.</div>
            <div className="muted" style={{ fontSize: 13 }}>
              {summary.partsCreated} parts created, {summary.partsUpdated} updated · {summary.linesCreated} BOM lines added, {summary.linesUpdated} changed,{" "}
              {summary.linesRemoved} removed
            </div>
            {summary.rootIds.map((id) => (
              <Link key={id} className="btn small" href={`/assemblies/${id}`} style={{ marginTop: 8, display: "inline-block" }}>
                Open in explorer →
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
