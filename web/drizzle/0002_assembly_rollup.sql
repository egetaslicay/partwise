-- Rolls an assembly up to totals. Only leaf parts carry mass and cost; an
-- assembly's own numbers always come from what is inside it.
CREATE OR REPLACE FUNCTION assembly_rollup(root uuid)
RETURNS TABLE (
  total_mass_kg   numeric,
  total_cost      numeric,
  part_count      numeric,
  unique_parts    int,
  max_depth       int,
  missing_mass    int
)
LANGUAGE sql STABLE AS $$
  SELECT coalesce(sum(e.ext_qty * e.unit_mass) FILTER (WHERE e.kind = 'part'), 0),
         coalesce(sum(e.ext_qty * e.unit_cost) FILTER (WHERE e.kind = 'part'), 0),
         coalesce(sum(e.ext_qty) FILTER (WHERE e.kind = 'part'), 0),
         (count(DISTINCT e.part_id) FILTER (WHERE e.kind = 'part'))::int,
         coalesce(max(e.depth), 0)::int,
         (count(*) FILTER (WHERE e.kind = 'part' AND e.unit_mass IS NULL))::int
  FROM bom_explode(root) e;
$$;
