import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ImpactTable } from "@/components/impact-table";
import { qty } from "@/lib/format";
import { uuid } from "@/lib/validation";
import { getChangeRequest, impact } from "@/server/changes";
import { Actions } from "./actions";

const FIELD = { mass_kg: "unit mass (kg)", unit_cost: "unit cost ($)", quantity: "quantity" } as const;

export default async function ChangePage(props: PageProps<"/changes/[id]">) {
  await connection();
  const parsed = uuid.safeParse((await props.params).id);
  if (!parsed.success) notFound();
  const cr = await getChangeRequest(parsed.data);
  if (!cr) notFound();
  const rows = await impact(cr.id);

  return (
    <>
      <div className="header">
        <div>
          <div className="crumbs">
            <Link href="/changes">Change requests</Link> / {cr.programCode}
          </div>
          <h1>
            <span className="mono">{cr.number}</span> {cr.title} <span className={`badge ${cr.status}`}>{cr.status}</span>
          </h1>
          <div className="muted">
            Requested by {cr.requestedBy} on {new Date(cr.createdAt).toLocaleString()}
            {cr.decidedAt && ` · decided ${new Date(cr.decidedAt).toLocaleString()}`}
          </div>
        </div>
        <Actions id={cr.id} status={cr.status} />
      </div>

      {cr.reason && <div className="card" style={{ marginBottom: 16 }}>{cr.reason}</div>}

      <h2>Edits</h2>
      <div className="card" style={{ padding: 0 }}>
        <table>
          <thead>
            <tr>
              <th>Target</th>
              <th>Field</th>
              <th className="num">Was</th>
              <th className="num">Becomes</th>
            </tr>
          </thead>
          <tbody>
            {cr.items.map((i) => (
              <tr key={i.id}>
                <td className="mono">{i.target}</td>
                <td>{FIELD[i.field]}</td>
                <td className="num muted">{qty(i.oldValue)}</td>
                <td className="num">{qty(i.newValue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>Impact {cr.status === "applied" ? "(at the time it was applied, recomputed against today's BOM)" : ""}</h2>
      <div className="card" style={{ padding: 0 }}>
        <ImpactTable rows={rows} />
      </div>
    </>
  );
}
