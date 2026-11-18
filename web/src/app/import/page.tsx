import { connection } from "next/server";
import { CadImport } from "@/components/cad-import";
import { listPrograms } from "@/server/bom";

export default async function ImportPage() {
  await connection();
  const programs = await listPrograms();
  return (
    <>
      <div className="header">
        <div>
          <h1>CAD import</h1>
          <div className="muted">
            Drop a STEP (AP203/AP214/AP242) assembly. The Go service reads its product structure; you check the tree, then it is merged into the program&apos;s BOM.
          </div>
        </div>
      </div>
      <CadImport programs={programs.map((p) => ({ id: p.id, code: p.code, name: p.name }))} />
    </>
  );
}
