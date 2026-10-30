// Row shapes shared by server code, API responses and client components.
// Numerics come back from pg as strings; the query layer converts them.

export type Program = { id: string; code: string; name: string; description: string | null };

export type AssemblyRollup = {
  id: string;
  programId: string;
  partNumber: string;
  name: string;
  revision: string;
  isTopLevel: boolean;
  totalMassKg: number;
  totalCost: number;
  partCount: number;
  uniqueParts: number;
  maxDepth: number;
  missingMass: number;
};

export type ProgramSummary = Program & { topLevel: AssemblyRollup[]; openChanges: number };

export type BomRow = {
  depth: number;
  path: string[];
  lineId: string | null;
  parentId: string | null;
  partId: string;
  partNumber: string;
  name: string;
  kind: "assembly" | "part";
  material: string | null;
  revision: string;
  qtyPer: number;
  extQty: number;
  unitMass: number | null;
  unitCost: number | null;
};

export type Part = {
  id: string;
  programId: string;
  partNumber: string;
  name: string;
  kind: "assembly" | "part";
  material: string | null;
  massKg: number | null;
  unitCost: number | null;
  revision: string;
  cadSource: string | null;
  updatedAt: string;
};

export type WhereUsed = { ancestorId: string; partNumber: string; name: string; levels: number; extQty: number; isTopLevel: boolean };

export type AuditEntry = {
  id: number;
  tableName: string;
  action: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  changedBy: string | null;
  at: string;
};

export type ChangeStatus = "draft" | "submitted" | "approved" | "rejected" | "applied";
export type ChangeField = "mass_kg" | "unit_cost" | "quantity";

export type ChangeItem = {
  id: string;
  field: ChangeField;
  partId: string | null;
  bomLineId: string | null;
  target: string;
  oldValue: number;
  newValue: number;
};

export type ChangeRequest = {
  id: string;
  number: string;
  programId: string;
  programCode: string;
  title: string;
  reason: string | null;
  status: ChangeStatus;
  requestedBy: string;
  createdAt: string;
  decidedAt: string | null;
  itemCount: number;
};

export type ImpactRow = {
  assemblyId: string;
  partNumber: string;
  name: string;
  massBefore: number;
  massDelta: number;
  massAfter: number;
  costBefore: number;
  costDelta: number;
  costAfter: number;
};
