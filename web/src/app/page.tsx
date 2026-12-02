import Link from "next/link";
import { connection } from "next/server";
import { kg, usd } from "@/lib/format";
import { listPrograms } from "@/server/bom";
import { listChangeRequests } from "@/server/changes";

export default async function Home() {
  await connection();
  const [programs, recent] = await Promise.all([listPrograms(), listChangeRequests()]);
  return (
    <>
      <div className="header">
        <div>
          <h1>Programs</h1>
          <div className="muted">Rolled-up mass and cost per top-level assembly, computed in Postgres.</div>
        </div>
      </div>
      <div className="grid">
        {programs.map((p) => (
          <div className="card" key={p.id}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <span className="mono muted">{p.code}</span>
                <div style={{ fontWeight: 600, fontSize: 16 }}>{p.name}</div>
              </div>
              <Link className="btn small" href={`/changes/new?program=${p.id}`}>
                New ECR
              </Link>
            </div>
            {p.topLevel.map((t) => (
              <Link key={t.id} href={`/assemblies/${t.id}`} style={{ display: "block", marginTop: 12 }}>
                <div className="mono">
                  {t.partNumber} <span className="muted">rev {t.revision}</span>
                </div>
                <div className="stats">
                  <div className="stat">
                    <div className="v">{kg(t.totalMassKg)}</div>
                    <div className="k">mass</div>
                  </div>
                  <div className="stat">
                    <div className="v">{usd(t.totalCost)}</div>
                    <div className="k">cost</div>
                  </div>
                  <div className="stat">
                    <div className="v">{t.partCount.toLocaleString()}</div>
                    <div className="k">parts · {t.uniqueParts} unique</div>
                  </div>
                  <div className="stat">
                    <div className={t.missingMass ? "v warn" : "v"}>{t.missingMass}</div>
                    <div className="k">missing mass</div>
                  </div>
                </div>
              </Link>
            ))}
            <div className="muted" style={{ marginTop: 12, fontSize: 12 }}>
              {p.openChanges} open change request{p.openChanges === 1 ? "" : "s"}
            </div>
          </div>
        ))}
      </div>

      <h2>Recent change requests</h2>
      <div className="card" style={{ padding: 0 }}>
        <table>
          <tbody>
            {recent.slice(0, 8).map((c) => (
              <tr key={c.id}>
                <td className="mono">
                  <Link href={`/changes/${c.id}`}>{c.number}</Link>
                </td>
                <td>{c.title}</td>
                <td className="muted mono">{c.programCode}</td>
                <td>
                  <span className={`badge ${c.status}`}>{c.status}</span>
                </td>
                <td className="muted">{c.requestedBy}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
