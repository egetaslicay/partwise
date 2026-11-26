"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { kg, signed, usd } from "@/lib/format";
import { useAppDispatch, useAppSelector } from "@/store";
import { addItem, fetchPreview, readyItems, removeItem, reset, saveFailed, saving, setMeta, setValue, start, totals } from "@/store/change-draft";
import { ImpactTable } from "./impact-table";

type Hit = { id: string; part_number: string; name: string; kind: string };

export function ChangeForm({ programId, topLevelId }: { programId: string; topLevelId?: string }) {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const d = useAppSelector((s) => s.changeDraft);
  const ready = readyItems(d);
  const readyKey = JSON.stringify(ready);

  useEffect(() => {
    dispatch(start({ programId }));
  }, [programId, dispatch]);

  // re-run the impact preview 300 ms after the last edit
  const pending = useRef<{ abort: () => void } | null>(null);
  useEffect(() => {
    if (ready.length === 0) return;
    const t = setTimeout(() => {
      pending.current?.abort();
      pending.current = dispatch(fetchPreview());
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readyKey, dispatch]);

  const save = async (andSubmit: boolean) => {
    dispatch(saving());
    const res = await fetch("/api/change-requests", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ programId, title: d.title, reason: d.reason || undefined, requestedBy: d.requestedBy, items: ready }),
    });
    const body = await res.json();
    if (!res.ok) return dispatch(saveFailed(body.issues?.map((i: { path: string; message: string }) => `${i.path}: ${i.message}`).join("; ") ?? body.error));
    if (andSubmit) {
      const sub = await fetch(`/api/change-requests/${body.id}/submit`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ by: d.requestedBy }),
      });
      if (!sub.ok) return dispatch(saveFailed((await sub.json()).error));
    }
    dispatch(reset());
    router.push(`/changes/${body.id}`);
  };

  const t = totals(d.preview.rows);

  return (
    <div className="split">
      <div>
        <div className="card">
          <label>Title</label>
          <input style={{ width: "100%" }} value={d.title} onChange={(e) => dispatch(setMeta({ title: e.target.value }))} placeholder="e.g. B-pillar gauge reduction" />
          <label>Reason</label>
          <textarea style={{ width: "100%" }} rows={3} value={d.reason} onChange={(e) => dispatch(setMeta({ reason: e.target.value }))} placeholder="Why, and what testing backs it up" />
          <label>Requested by</label>
          <input value={d.requestedBy} onChange={(e) => dispatch(setMeta({ requestedBy: e.target.value }))} placeholder="j.ramirez" />
        </div>

        <h2>Edits</h2>
        <div className="card" style={{ padding: 0 }}>
          <table>
            <thead>
              <tr>
                <th>Target</th>
                <th className="num">Current</th>
                <th className="num">New</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {d.items.length === 0 && (
                <tr>
                  <td colSpan={4} className="muted">
                    No edits yet. Search for a part below{topLevelId ? " or pick one in the " : ""}
                    {topLevelId && <Link href={`/assemblies/${topLevelId}`}>explorer</Link>}.
                  </td>
                </tr>
              )}
              {d.items.map((i) => (
                <tr key={i.key}>
                  <td className="mono">{i.label}</td>
                  <td className="num muted">{i.current ?? "—"}</td>
                  <td className="num">
                    <input
                      type="number"
                      step="any"
                      min={0}
                      style={{ width: 110, textAlign: "right" }}
                      value={i.newValue ?? ""}
                      onChange={(e) => dispatch(setValue({ key: i.key, value: e.target.value === "" ? null : Number(e.target.value) }))}
                    />
                  </td>
                  <td style={{ width: 40 }}>
                    <button className="btn small" onClick={() => dispatch(removeItem(i.key))} aria-label="remove">
                      ×
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <PartSearch programId={programId} />
        {ready.length > 0 && d.preview.rows.length > 0 && (
          <>
            <h2>Impact on top-level assemblies</h2>
            <div className="card" style={{ padding: 0, opacity: d.preview.status === "loading" ? 0.6 : 1 }}>
              <ImpactTable rows={d.preview.rows} />
            </div>
          </>
        )}
      </div>

      <div className="card side">
        <h2 style={{ marginTop: 0 }}>Impact</h2>
        {ready.length === 0 && <div className="muted">Change a value to see what it does to every top-level assembly.</div>}
        {ready.length > 0 && d.preview.status === "error" && <div className="error">{d.preview.error}</div>}
        {ready.length > 0 && d.preview.rows.length > 0 && (
          <>
            <div className="stats" style={{ gridTemplateColumns: "1fr 1fr", opacity: d.preview.status === "loading" ? 0.6 : 1 }}>
              <div className="stat">
                <div className={`v ${t.mass < 0 ? "good" : t.mass > 0 ? "bad" : ""}`}>{signed(t.mass, kg)}</div>
                <div className="k">total mass</div>
              </div>
              <div className="stat">
                <div className={`v ${t.cost < 0 ? "good" : t.cost > 0 ? "bad" : ""}`}>{signed(t.cost, usd)}</div>
                <div className="k">total cost</div>
              </div>
            </div>
            <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>
              across {d.preview.rows.length} top-level assembl{d.preview.rows.length === 1 ? "y" : "ies"}
            </div>
          </>
        )}
        {d.submit.error && <div className="error">{d.submit.error}</div>}
        <div className="toolbar" style={{ marginTop: 16 }}>
          <button className="btn" disabled={d.submit.status === "saving"} onClick={() => save(false)}>
            Save draft
          </button>
          <button className="btn primary" disabled={d.submit.status === "saving" || ready.length === 0} onClick={() => save(true)}>
            Save and submit
          </button>
        </div>
      </div>
    </div>
  );
}

function PartSearch({ programId }: { programId: string }) {
  const dispatch = useAppDispatch();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);

  useEffect(() => {
    if (q.trim().length < 2) return;
    const ctl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/parts/search?programId=${programId}&q=${encodeURIComponent(q)}`, { signal: ctl.signal })
        .then((r) => r.json())
        .then(setHits)
        .catch(() => {});
    }, 200);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [q, programId]);

  const pick = async (h: Hit, field: "mass_kg" | "unit_cost") => {
    const { part } = await fetch(`/api/parts/${h.id}`).then((r) => r.json());
    dispatch(addItem({ field, targetId: h.id, label: `${h.part_number} ${field === "mass_kg" ? "mass" : "cost"}`, current: field === "mass_kg" ? part.massKg : part.unitCost }));
  };

  return (
    <div className="card" style={{ marginTop: 14 }}>
      <input placeholder="Search parts to add…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: "100%" }} />
      {q.trim().length >= 2 && (
        <table style={{ marginTop: 8 }}>
          <tbody>
            {hits.map((h) => (
              <tr key={h.id}>
                <td className="mono">{h.part_number}</td>
                <td>{h.name}</td>
                <td style={{ textAlign: "right" }}>
                  {h.kind === "part" ? (
                    <>
                      <button className="btn small" onClick={() => pick(h, "mass_kg")}>
                        + mass
                      </button>{" "}
                      <button className="btn small" onClick={() => pick(h, "unit_cost")}>
                        + cost
                      </button>
                    </>
                  ) : (
                    <span className="muted">assembly: edit quantities from the explorer</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
