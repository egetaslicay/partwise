-- Rejects a BOM line that would make an assembly contain itself, directly or
-- through any depth of sub-assemblies.
CREATE OR REPLACE FUNCTION bom_lines_prevent_cycle() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  parent_pn text;
  child_pn  text;
BEGIN
  IF EXISTS (
    WITH RECURSIVE down AS (
      SELECT NEW.child_id AS id
      UNION
      SELECT b.child_id FROM bom_lines b JOIN down d ON b.parent_id = d.id
    )
    SELECT 1 FROM down WHERE id = NEW.parent_id
  ) THEN
    SELECT part_number INTO parent_pn FROM parts WHERE id = NEW.parent_id;
    SELECT part_number INTO child_pn FROM parts WHERE id = NEW.child_id;
    RAISE EXCEPTION 'BOM cycle: % already contains %', child_pn, parent_pn
      USING ERRCODE = 'check_violation', HINT = 'An assembly cannot be used inside itself.';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER bom_lines_cycle_guard
BEFORE INSERT OR UPDATE OF parent_id, child_id ON bom_lines
FOR EACH ROW EXECUTE FUNCTION bom_lines_prevent_cycle();
