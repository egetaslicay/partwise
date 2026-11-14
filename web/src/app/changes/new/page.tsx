import Link from "next/link";
import { connection } from "next/server";
import { ChangeForm } from "@/components/change-form";
import { listPrograms } from "@/server/bom";

export default async function NewChangePage(props: PageProps<"/changes/new">) {
  await connection();
  const sp = await props.searchParams;
  const programs = await listPrograms();
  const program = programs.find((p) => p.id === sp.program) ?? programs[0];
  if (!program) return <div className="muted">No programs yet. Import a CAD assembly first.</div>;
  return (
    <>
      <div className="header">
        <div>
          <div className="crumbs">
            <Link href="/changes">Change requests</Link> / new
          </div>
          <h1>New change request · {program.code}</h1>
          <div className="muted">Pick parts in the assembly explorer or search below. The impact updates as you type.</div>
        </div>
      </div>
      <ChangeForm programId={program.id} topLevelId={program.topLevel[0]?.id} />
    </>
  );
}
