import Link from "next/link";
import { connection } from "next/server";
import type { ChangeStatus } from "@/lib/types";
import { listChangeRequests } from "@/server/changes";

const STATUSES: ChangeStatus[] = ["draft", "submitted", "applied", "rejected"];

export default async function ChangesPage(props: PageProps<"/changes">) {
  await connection();
  const sp = await props.searchParams;
  const status = STATUSES.find((s) => s === sp.status);
  const list = await listChangeRequests({ status });
  return (
    <>
      <div className="header">
        <div>
          <h1>Change requests</h1>
          <div className="muted">Every proposed edit to mass, cost or BOM quantity goes through here.</div>
        </div>
      </div>
      <div className="toolbar">
        <Link className={!status ? "btn small primary" : "btn small"} href="/changes">
          all
        </Link>
        {STATUSES.map((s) => (
          <Link key={s} className={status === s ? "btn small primary" : "btn small"} href={`/changes?status=${s}`}>
            {s}
          </Link>
        ))}
      </div>
      <div className="card" style={{ padding: 0 }}>
        <table>
          <thead>
            <tr>
              <th>Number</th>
              <th>Title</th>
              <th>Program</th>
              <th className="num">Items</th>
              <th>Status</th>
              <th>Requested by</th>
              <th>Created</th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 && (
              <tr>
                <td colSpan={7} className="muted">
                  Nothing here.
                </td>
              </tr>
            )}
            {list.map((c) => (
              <tr key={c.id}>
                <td className="mono">
                  <Link href={`/changes/${c.id}`}>{c.number}</Link>
                </td>
                <td>{c.title}</td>
                <td className="mono muted">{c.programCode}</td>
                <td className="num">{c.itemCount}</td>
                <td>
                  <span className={`badge ${c.status}`}>{c.status}</span>
                </td>
                <td>{c.requestedBy}</td>
                <td className="muted">{new Date(c.createdAt).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
