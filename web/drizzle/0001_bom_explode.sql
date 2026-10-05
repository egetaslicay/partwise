-- Explodes an assembly into every line beneath it (depth-first), with the
-- extended quantity: how many of that part one root assembly needs.
-- Cycles are blocked at write time, but the path check keeps this safe anyway.
CREATE OR REPLACE FUNCTION bom_explode(root uuid)
RETURNS TABLE (
  depth      int,
  path       uuid[],
  sort_key   text[],
  line_id    uuid,
  parent_id  uuid,
  part_id    uuid,
  part_number text,
  name       text,
  kind       part_kind,
  material   text,
  revision   text,
  qty_per    numeric,
  ext_qty    numeric,
  unit_mass  numeric,
  unit_cost  numeric
)
LANGUAGE sql STABLE AS $$
  WITH RECURSIVE tree AS (
    SELECT 0 AS depth,
           ARRAY[p.id] AS path,
           ARRAY[p.part_number] AS sort_key,
           NULL::uuid AS line_id,
           NULL::uuid AS parent_id,
           p.id AS part_id,
           1::numeric AS qty_per,
           1::numeric AS ext_qty
    FROM parts p
    WHERE p.id = root
    UNION ALL
    SELECT t.depth + 1,
           t.path || b.child_id,
           t.sort_key || (lpad(coalesce(b.find_number, 9999)::text, 4, '0') || ':' || c.part_number),
           b.id,
           b.parent_id,
           b.child_id,
           b.quantity,
           t.ext_qty * b.quantity
    FROM tree t
    JOIN bom_lines b ON b.parent_id = t.part_id
    JOIN parts c ON c.id = b.child_id
    WHERE NOT b.child_id = ANY (t.path)
  )
  SELECT t.depth, t.path, t.sort_key, t.line_id, t.parent_id, t.part_id,
         p.part_number, p.name, p.kind, p.material, p.revision,
         t.qty_per, t.ext_qty, p.mass_kg, p.unit_cost
  FROM tree t
  JOIN parts p ON p.id = t.part_id
  ORDER BY t.sort_key;
$$;
