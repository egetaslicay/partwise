-- A -> B -> ... -> Z -> AA. Anything unusual just gets a .1 suffix.
CREATE OR REPLACE FUNCTION next_revision(rev text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
           WHEN rev ~ '^[A-Y]$' THEN chr(ascii(rev) + 1)
           WHEN rev = 'Z' THEN 'AA'
           ELSE rev || '.1'
         END;
$$;
--> statement-breakpoint
-- Applies a submitted change request in one transaction. Every item carries
-- the value it expected to replace; if someone changed that value in the
-- meantime, the whole request is rejected instead of silently overwriting.
-- Touched parts (and parents of edited BOM lines) move to the next revision once.
CREATE OR REPLACE FUNCTION apply_change_request(cr uuid, approver text) RETURNS int
LANGUAGE plpgsql AS $$
DECLARE
  req   change_requests;
  it    change_items;
  n     int := 0;
  touched uuid[] := '{}';
  parent uuid;
BEGIN
  SELECT * INTO req FROM change_requests WHERE id = cr FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'change request % not found', cr USING ERRCODE = 'no_data_found';
  END IF;
  IF req.status <> 'submitted' THEN
    RAISE EXCEPTION '% is %; only submitted requests can be applied', req.number, req.status
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  PERFORM set_config('partwise.user', approver, true);

  FOR it IN SELECT * FROM change_items WHERE change_request_id = cr ORDER BY id LOOP
    IF it.field = 'quantity' THEN
      UPDATE bom_lines SET quantity = it.new_value
      WHERE id = it.bom_line_id AND quantity = it.old_value
      RETURNING parent_id INTO parent;
      IF FOUND THEN touched := touched || parent; END IF;
    ELSIF it.field = 'mass_kg' THEN
      UPDATE parts SET mass_kg = it.new_value
      WHERE id = it.part_id AND kind = 'part' AND mass_kg IS NOT DISTINCT FROM it.old_value;
      IF FOUND THEN touched := touched || it.part_id; END IF;
    ELSE
      UPDATE parts SET unit_cost = it.new_value
      WHERE id = it.part_id AND kind = 'part' AND unit_cost IS NOT DISTINCT FROM it.old_value;
      IF FOUND THEN touched := touched || it.part_id; END IF;
    END IF;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'stale change: % was edited after this request was written', req.number
        USING ERRCODE = 'serialization_failure', HINT = 'Refresh the request and re-check the impact.';
    END IF;
    n := n + 1;
  END LOOP;

  UPDATE parts SET revision = next_revision(revision)
  WHERE id IN (SELECT DISTINCT unnest(touched));

  UPDATE change_requests SET status = 'applied', decided_at = now() WHERE id = cr;
  RETURN n;
END;
$$;
