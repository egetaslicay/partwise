import { kg, signed, usd } from "@/lib/format";
import type { ImpactRow } from "@/lib/types";

const tone = (n: number) => (n < 0 ? "good" : n > 0 ? "bad" : "muted");

export function ImpactTable({ rows }: { rows: ImpactRow[] }) {
  if (rows.length === 0) return <div className="muted">No top-level assembly changes.</div>;
  return (
    <table>
      <thead>
        <tr>
          <th>Top-level assembly</th>
          <th className="num">Mass before</th>
          <th className="num">Δ mass</th>
          <th className="num">Mass after</th>
          <th className="num">Cost before</th>
          <th className="num">Δ cost</th>
          <th className="num">Cost after</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.assemblyId}>
            <td>
              <span className="mono">{r.partNumber}</span> <span className="muted">{r.name}</span>
            </td>
            <td className="num muted">{kg(r.massBefore)}</td>
            <td className={`num ${tone(r.massDelta)}`}>{signed(r.massDelta, kg)}</td>
            <td className="num">{kg(r.massAfter)}</td>
            <td className="num muted">{usd(r.costBefore)}</td>
            <td className={`num ${tone(r.costDelta)}`}>{signed(r.costDelta, usd)}</td>
            <td className="num">{usd(r.costAfter)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
