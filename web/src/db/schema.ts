import { sql } from "drizzle-orm";
import { bigserial, check, index, integer, jsonb, numeric, pgEnum, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";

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
