import { sql } from "drizzle-orm";
import { bigserial, check, index, integer, jsonb, numeric, pgEnum, pgSequence, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";

export const partKind = pgEnum("part_kind", ["assembly", "part"]);

// A vehicle program (e.g. a new crossover, a battery pack platform).
export const programs = pgTable("programs", {
  id: uuid("id").primaryKey().defaultRandom(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  description: text("description"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Parts and assemblies share one table; an assembly is a part with children.
// Leaf parts carry their own mass/cost; assembly values are rolled up in SQL.
export const parts = pgTable(
  "parts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    programId: uuid("program_id").notNull().references(() => programs.id, { onDelete: "cascade" }),
    partNumber: text("part_number").notNull().unique(),
    name: text("name").notNull(),
    kind: partKind("kind").notNull().default("part"),
    material: text("material"),
    massKg: numeric("mass_kg", { precision: 12, scale: 4 }),
    unitCost: numeric("unit_cost", { precision: 12, scale: 2 }),
    revision: text("revision").notNull().default("A"),
    cadSource: text("cad_source"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("parts_program_idx").on(t.programId),
    check("parts_mass_nonneg", sql`${t.massKg} IS NULL OR ${t.massKg} >= 0`),
    check("parts_cost_nonneg", sql`${t.unitCost} IS NULL OR ${t.unitCost} >= 0`),
  ],
);

// One row per parent -> child usage. Quantity is per one parent.
// Cycles (A contains B contains A) are blocked by a trigger, see drizzle/0002.
export const bomLines = pgTable(
  "bom_lines",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    parentId: uuid("parent_id").notNull().references(() => parts.id, { onDelete: "cascade" }),
    childId: uuid("child_id").notNull().references(() => parts.id, { onDelete: "restrict" }),
    quantity: numeric("quantity", { precision: 10, scale: 3 }).notNull(),
    findNumber: integer("find_number"),
  },
  (t) => [
    unique("bom_lines_parent_child_uq").on(t.parentId, t.childId),
    index("bom_lines_child_idx").on(t.childId),
    check("bom_lines_qty_positive", sql`${t.quantity} > 0`),
    check("bom_lines_no_self", sql`${t.parentId} <> ${t.childId}`),
  ],
);

export const changeStatus = pgEnum("change_status", ["draft", "submitted", "approved", "rejected", "applied"]);
export const changeField = pgEnum("change_field", ["mass_kg", "unit_cost", "quantity"]);

export const changeRequestSeq = pgSequence("change_request_seq", { startWith: 1 });

// Engineering change request: a proposed set of edits that gets reviewed,
// impact-checked against every affected top-level assembly, then applied.
export const changeRequests = pgTable("change_requests", {
  id: uuid("id").primaryKey().defaultRandom(),
  number: text("number")
    .notNull()
    .unique()
    .default(sql`'ECR-' || lpad(nextval('change_request_seq')::text, 4, '0')`),
  programId: uuid("program_id").notNull().references(() => programs.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  reason: text("reason"),
  status: changeStatus("status").notNull().default("draft"),
  requestedBy: text("requested_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
});

// A single edit inside a change request. Mass/cost edits target a part,
// quantity edits target a BOM line.
export const changeItems = pgTable(
  "change_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    changeRequestId: uuid("change_request_id").notNull().references(() => changeRequests.id, { onDelete: "cascade" }),
    field: changeField("field").notNull(),
    partId: uuid("part_id").references(() => parts.id, { onDelete: "cascade" }),
    bomLineId: uuid("bom_line_id").references(() => bomLines.id, { onDelete: "cascade" }),
    oldValue: numeric("old_value", { precision: 12, scale: 4 }).notNull(),
    newValue: numeric("new_value", { precision: 12, scale: 4 }).notNull(),
  },
  (t) => [
    index("change_items_cr_idx").on(t.changeRequestId),
    check(
      "change_items_target",
      sql`(${t.field} = 'quantity' AND ${t.bomLineId} IS NOT NULL) OR (${t.field} <> 'quantity' AND ${t.partId} IS NOT NULL)`,
    ),
    check("change_items_new_nonneg", sql`${t.newValue} >= 0`),
  ],
);

// Row-level history for parts and BOM lines, written by triggers.
export const auditLog = pgTable(
  "audit_log",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    tableName: text("table_name").notNull(),
    rowId: uuid("row_id").notNull(),
    action: text("action").notNull(),
    before: jsonb("before"),
    after: jsonb("after"),
    changedBy: text("changed_by"),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_log_row_idx").on(t.rowId, t.at)],
);
