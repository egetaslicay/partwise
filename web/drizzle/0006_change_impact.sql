-- What a change request does to every affected top-level assembly, before
-- anyone applies it. Mass/cost edits act on a part; quantity edits act on the
-- parent of a BOM line, scaled by the rolled-up mass/cost of the child.
-- Each effect is then pushed up through every path to every top assembly.
CREATE OR REPLACE FUNCTION change_request_impact(cr uuid)
RETURNS TABLE (
  assembly_id  uuid,
  part_number  text,
  name         text,
  mass_before  numeric,
  mass_delta   numeric,
  mass_after   numeric,
  cost_before  numeric,
  cost_delta   numeric,
  cost_after   numeric
)
LANGUAGE sql STABLE AS $$
  WITH item_effects AS (
    SELECT ci.part_id AS at_part,
           CASE WHEN ci.field = 'mass_kg'   THEN ci.new_value - ci.old_value ELSE 0 END AS dmass,
           CASE WHEN ci.field = 'unit_cost' THEN ci.new_value - ci.old_value ELSE 0 END AS dcost
    FROM change_items ci
    WHERE ci.change_request_id = cr AND ci.field <> 'quantity'
    UNION ALL
    SELECT b.parent_id,
           (ci.new_value - ci.old_value) * coalesce(child.mass, 0),
           (ci.new_value - ci.old_value) * coalesce(child.cost, 0)
    FROM change_items ci
    JOIN bom_lines b ON b.id = ci.bom_line_id
    JOIN parts c ON c.id = b.child_id
    CROSS JOIN LATERAL (
      SELECT CASE WHEN c.kind = 'part' THEN c.mass_kg   ELSE r.total_mass_kg END AS mass,
             CASE WHEN c.kind = 'part' THEN c.unit_cost ELSE r.total_cost    END AS cost
      FROM assembly_rollup(c.id) r
    ) child
    WHERE ci.change_request_id = cr AND ci.field = 'quantity'
  ),
  propagated AS (
    SELECT w.ancestor_id AS top_id, e.dmass * w.ext_qty AS dmass, e.dcost * w.ext_qty AS dcost
    FROM item_effects e
    JOIN v_where_used w ON w.part_id = e.at_part AND w.is_top_level
    UNION ALL
    -- the edited part may itself be a top-level assembly
    SELECT e.at_part, e.dmass, e.dcost
    FROM item_effects e
    WHERE NOT EXISTS (SELECT 1 FROM bom_lines x WHERE x.child_id = e.at_part)
  ),
  totals AS (
    SELECT top_id, sum(dmass) AS dmass, sum(dcost) AS dcost
    FROM propagated
    GROUP BY top_id
  )
  SELECT p.id, p.part_number, p.name,
         r.total_mass_kg, t.dmass, r.total_mass_kg + t.dmass,
         r.total_cost,    t.dcost, r.total_cost + t.dcost
  FROM totals t
  JOIN parts p ON p.id = t.top_id AND p.kind = 'assembly'
  CROSS JOIN LATERAL assembly_rollup(p.id) r
  ORDER BY abs(t.dmass) DESC, abs(t.dcost) DESC;
$$;
