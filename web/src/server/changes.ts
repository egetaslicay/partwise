import "server-only";
import type { PoolClient } from "pg";
import type { ChangeItem, ChangeRequest, ChangeStatus, ImpactRow } from "@/lib/types";
import type { ChangeItemInput, CreateChangeRequest } from "@/lib/validation";
import { HttpError, notFound } from "./errors";
import { query, tx } from "./sql";

type CrRow = {
  id: string;
  number: string;
  program_id: string;
  program_code: string;
  title: string;
  reason: string | null;
  status: ChangeStatus;
  requested_by: string;
  created_at: Date;
  decided_at: Date | null;
  item_count: string;
};

const CR_SELECT = `
  SELECT cr.*, p.code AS program_code,
         (SELECT count(*) FROM change_items ci WHERE ci.change_request_id = cr.id) AS item_count
    FROM change_requests cr
    JOIN programs p ON p.id = cr.program_id`;

const toCr = (r: CrRow): ChangeRequest => ({
  id: r.id,
  number: r.number,
  programId: r.program_id,
  programCode: r.program_code,
  title: r.title,
  reason: r.reason,
  status: r.status,
  requestedBy: r.requested_by,
  createdAt: r.created_at.toISOString(),
  decidedAt: r.decided_at?.toISOString() ?? null,
  itemCount: Number(r.item_count),
});

export async function listChangeRequests(filter: { programId?: string; status?: ChangeStatus } = {}): Promise<ChangeRequest[]> {
  const rows = await query<CrRow>(
    `${CR_SELECT}
      WHERE ($1::uuid IS NULL OR cr.program_id = $1)
        AND ($2::change_status IS NULL OR cr.status = $2)
      ORDER BY cr.created_at DESC, cr.number DESC`,
    [filter.programId ?? null, filter.status ?? null],
  );
  return rows.map(toCr);
}

export async function getChangeRequest(id: string): Promise<(ChangeRequest & { items: ChangeItem[] }) | null> {
  const [r] = await query<CrRow>(`${CR_SELECT} WHERE cr.id = $1`, [id]);
  if (!r) return null;
  const items = await query<{
    id: string;
    field: ChangeItem["field"];
    part_id: string | null;
    bom_line_id: string | null;
    target: string;
    old_value: string;
    new_value: string;
  }>(
    `SELECT ci.id, ci.field, ci.part_id, ci.bom_line_id, ci.old_value, ci.new_value,
            coalesce(p.part_number, pp.part_number || ' → ' || cp.part_number) AS target
       FROM change_items ci
       LEFT JOIN parts p ON p.id = ci.part_id
       LEFT JOIN bom_lines b ON b.id = ci.bom_line_id
       LEFT JOIN parts pp ON pp.id = b.parent_id
       LEFT JOIN parts cp ON cp.id = b.child_id
      WHERE ci.change_request_id = $1
      ORDER BY target, ci.field`,
    [id],
  );
  return {
    ...toCr(r),
    items: items.map((i) => ({
      id: i.id,
      field: i.field,
      partId: i.part_id,
      bomLineId: i.bom_line_id,
      target: i.target,
      oldValue: Number(i.old_value),
      newValue: Number(i.new_value),
    })),
  };
}

// old_value is read from the live row, never trusted from the client. That
// is what lets apply_change_request() spot edits made in the meantime.
async function insertItems(c: PoolClient, crId: string, programId: string, items: ChangeItemInput[]) {
  for (const it of items) {
    if (it.field === "quantity") {
      const { rows } = await c.query(
        `SELECT b.quantity FROM bom_lines b JOIN parts p ON p.id = b.parent_id WHERE b.id = $1 AND p.program_id = $2`,
        [it.bomLineId, programId],
      );
      if (!rows[0]) throw new HttpError(422, `BOM line ${it.bomLineId} is not in this program`);
      await c.query(
        "INSERT INTO change_items (change_request_id, field, bom_line_id, old_value, new_value) VALUES ($1, 'quantity', $2, $3, $4)",
        [crId, it.bomLineId, rows[0].quantity, it.newValue],
      );
    } else {
      const { rows } = await c.query(`SELECT ${it.field} AS v, kind FROM parts WHERE id = $1`, [it.partId]);
      if (!rows[0]) throw new HttpError(422, `part ${it.partId} not found`);
      if (rows[0].kind === "assembly") throw new HttpError(422, "assembly mass and cost are rolled up from their children; edit a part instead");
      await c.query(
        "INSERT INTO change_items (change_request_id, field, part_id, old_value, new_value) VALUES ($1, $2, $3, $4, $5)",
        [crId, it.field, it.partId, rows[0].v ?? 0, it.newValue],
      );
    }
  }
}

export async function createChangeRequest(input: CreateChangeRequest): Promise<string> {
  return tx(async (c) => {
    const { rows } = await c.query(
      "INSERT INTO change_requests (program_id, title, reason, requested_by) VALUES ($1, $2, $3, $4) RETURNING id",
      [input.programId, input.title, input.reason ?? null, input.requestedBy],
    );
    await insertItems(c, rows[0].id, input.programId, input.items);
    return rows[0].id as string;
  }, input.requestedBy);
}

export async function addItems(crId: string, items: ChangeItemInput[]) {
  await tx(async (c) => {
    const { rows } = await c.query("SELECT program_id, status FROM change_requests WHERE id = $1 FOR UPDATE", [crId]);
    if (!rows[0]) throw notFound("change request");
    if (rows[0].status !== "draft") throw new HttpError(409, "only drafts can be edited");
    await insertItems(c, crId, rows[0].program_id, items);
  });
}

export async function removeItem(crId: string, itemId: string) {
  await tx(async (c) => {
    const { rows } = await c.query("SELECT status FROM change_requests WHERE id = $1 FOR UPDATE", [crId]);
    if (!rows[0]) throw notFound("change request");
    if (rows[0].status !== "draft") throw new HttpError(409, "only drafts can be edited");
    await c.query("DELETE FROM change_items WHERE id = $1 AND change_request_id = $2", [itemId, crId]);
  });
}

const mapImpact = (r: Record<string, string>): ImpactRow => ({
  assemblyId: r.assembly_id,
  partNumber: r.part_number,
  name: r.name,
  massBefore: Number(r.mass_before),
  massDelta: Number(r.mass_delta),
  massAfter: Number(r.mass_after),
  costBefore: Number(r.cost_before),
  costDelta: Number(r.cost_delta),
  costAfter: Number(r.cost_after),
});

export async function impact(crId: string): Promise<ImpactRow[]> {
  const rows = await query<Record<string, string>>("SELECT * FROM change_request_impact($1) ORDER BY part_number", [crId]);
  return rows.map(mapImpact);
}

class Rollback extends Error {
  constructor(public result: ImpactRow[]) {
    super("rollback");
  }
}

// Impact of items that are not saved yet: write a throwaway request inside a
// transaction, ask the same SQL function, then roll everything back. The
// preview and the real thing can never disagree because they share code.
export async function previewImpact(programId: string, items: ChangeItemInput[]): Promise<ImpactRow[]> {
  try {
    await tx(async (c) => {
      const { rows } = await c.query(
        "INSERT INTO change_requests (number, program_id, title, requested_by) VALUES ('PREVIEW-' || gen_random_uuid(), $1, 'preview', 'preview') RETURNING id",
        [programId],
      );
      await insertItems(c, rows[0].id, programId, items);
      const out = await c.query("SELECT * FROM change_request_impact($1) ORDER BY part_number", [rows[0].id]);
      throw new Rollback(out.rows.map(mapImpact));
    });
  } catch (e) {
    if (e instanceof Rollback) return e.result;
    throw e;
  }
  return [];
}

export async function submit(crId: string, by: string) {
  await tx(async (c) => {
    const { rows } = await c.query(
      `UPDATE change_requests cr SET status = 'submitted'
        WHERE id = $1 AND status = 'draft'
          AND EXISTS (SELECT 1 FROM change_items WHERE change_request_id = cr.id)
        RETURNING id`,
      [crId],
    );
    if (!rows[0]) {
      const cur = await c.query("SELECT status FROM change_requests WHERE id = $1", [crId]);
      if (!cur.rows[0]) throw notFound("change request");
      throw new HttpError(409, cur.rows[0].status === "draft" ? "add at least one change before submitting" : `already ${cur.rows[0].status}`);
    }
  }, by);
}

export async function apply(crId: string, approver: string): Promise<number> {
  const [r] = await query<{ n: number }>("SELECT apply_change_request($1, $2) AS n", [crId, approver]);
  return r.n;
}

export async function reject(crId: string, by: string) {
  await tx(async (c) => {
    const { rows } = await c.query(
      "UPDATE change_requests SET status = 'rejected', decided_at = now() WHERE id = $1 AND status IN ('draft', 'submitted') RETURNING id",
      [crId],
    );
    if (!rows[0]) throw new HttpError(409, "only open requests can be rejected");
  }, by);
}
