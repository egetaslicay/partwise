import { z } from "zod";

export const uuid = z.uuid();

const author = z.string().trim().min(2, "who is asking?").max(64);

export const changeItemInput = z.discriminatedUnion("field", [
  z.object({ field: z.literal("mass_kg"), partId: uuid, newValue: z.number().min(0) }),
  z.object({ field: z.literal("unit_cost"), partId: uuid, newValue: z.number().min(0) }),
  z.object({ field: z.literal("quantity"), bomLineId: uuid, newValue: z.number().positive("quantity must be above zero") }),
]);
export type ChangeItemInput = z.infer<typeof changeItemInput>;

export const createChangeRequest = z.object({
  programId: uuid,
  title: z.string().trim().min(4).max(120),
  reason: z.string().trim().max(2000).optional(),
  requestedBy: author,
  items: z.array(changeItemInput).max(200).default([]),
});
export type CreateChangeRequest = z.infer<typeof createChangeRequest>;

export const decision = z.object({ by: author, note: z.string().max(500).optional() });

export const impactPreview = z.object({ items: z.array(changeItemInput).min(1).max(200) });

// Tree returned by cad-ingest. Recursive, so declared with z.lazy.
export type CadNode = { part_number: string; name: string; description?: string; quantity: number; children?: CadNode[] };
export const cadNode: z.ZodType<CadNode> = z.lazy(() =>
  z.object({
    part_number: z.string().min(1).max(64),
    name: z.string().max(200),
    description: z.string().optional(),
    quantity: z.number().positive(),
    children: z.array(cadNode).optional(),
  }),
);

export const cadImport = z.object({
  programId: uuid,
  fileName: z.string().max(255),
  importedBy: author,
  roots: z.array(cadNode).min(1),
});
