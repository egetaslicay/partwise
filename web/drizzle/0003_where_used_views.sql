-- Every (part, ancestor) pair with how many of the part one ancestor uses.
-- A part reached through two different paths gets two rows; sum them.
CREATE OR REPLACE VIEW v_where_used AS
WITH RECURSIVE up AS (
  SELECT b.child_id  AS part_id,
         b.parent_id AS ancestor_id,
         1           AS levels,
         b.quantity::numeric AS ext_qty,
         ARRAY[b.child_id, b.parent_id] AS path
  FROM bom_lines b
  UNION ALL
  SELECT up.part_id,
         b.parent_id,
         up.levels + 1,
         up.ext_qty * b.quantity,
         up.path || b.parent_id
  FROM up
  JOIN bom_lines b ON b.child_id = up.ancestor_id
  WHERE NOT b.parent_id = ANY (up.path)
)
SELECT up.part_id,
       up.ancestor_id,
       up.levels,
       up.ext_qty,
       NOT EXISTS (SELECT 1 FROM bom_lines x WHERE x.child_id = up.ancestor_id) AS is_top_level
FROM up;
--> statement-breakpoint
-- Rollups for every assembly, flagged when it is a top-level product.
CREATE OR REPLACE VIEW v_assembly_rollups AS
SELECT p.id,
       p.program_id,
       p.part_number,
       p.name,
       p.revision,
       NOT EXISTS (SELECT 1 FROM bom_lines x WHERE x.child_id = p.id) AS is_top_level,
       r.total_mass_kg,
       r.total_cost,
       r.part_count,
       r.unique_parts,
       r.max_depth,
       r.missing_mass
FROM parts p
CROSS JOIN LATERAL assembly_rollup(p.id) r
WHERE p.kind = 'assembly';
