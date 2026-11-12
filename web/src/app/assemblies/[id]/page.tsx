import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Explorer } from "@/components/explorer";
import { kg, usd } from "@/lib/format";
import { uuid } from "@/lib/validation";
import { explode, getProgram, getRollup } from "@/server/bom";

export default async function AssemblyPage(props: PageProps<"/assemblies/[id]">) {
  await connection();
  const parsed = uuid.safeParse((await props.params).id);
  if (!parsed.success) notFound();
  const rollup = await getRollup(parsed.data);
  if (!rollup) notFound();
  const [rows, program] = await Promise.all([explode(rollup.id), getProgram(rollup.programId)]);

  return (
    <>
      <div className="header">
        <div>
          <div className="crumbs">
            <Link href="/">Programs</Link> / {program?.code}
          </div>
          <h1>
            <span className="mono">{rollup.partNumber}</span> {rollup.name} <span className="muted">rev {rollup.revision}</span>
          </h1>
          <div className="muted">
            {kg(rollup.totalMassKg)} · {usd(rollup.totalCost)} · {rollup.partCount.toLocaleString()} parts ({rollup.uniqueParts} unique) · {rollup.maxDepth} levels
            {rollup.missingMass > 0 && <span className="warn"> · {rollup.missingMass} parts without mass</span>}
          </div>
        </div>
        <Link className="btn primary" href={`/changes/new?program=${rollup.programId}`}>
          Draft change
        </Link>
      </div>
      <Explorer rows={rows} programId={rollup.programId} />
    </>
  );
}
