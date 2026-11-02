import "server-only";
import type { PoolClient, QueryResultRow } from "pg";
import { pool } from "@/db/client";

export async function query<T extends QueryResultRow>(text: string, params: unknown[] = []): Promise<T[]> {
  const { rows } = await pool.query<T>(text, params);
  return rows;
}

// Runs fn in a transaction. `actor` is written to partwise.user so the audit
// triggers know who made the change.
export async function tx<T>(fn: (c: PoolClient) => Promise<T>, actor?: string): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    if (actor) await c.query("SELECT set_config('partwise.user', $1, true)", [actor]);
    const out = await fn(c);
    await c.query("COMMIT");
    return out;
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

export const num = (v: string | number | null): number | null => (v == null ? null : Number(v));
