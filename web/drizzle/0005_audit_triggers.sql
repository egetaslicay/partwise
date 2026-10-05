-- Who changed what. The app sets partwise.user per transaction with
-- set_config('partwise.user', ..., true) so triggers can record it.
CREATE OR REPLACE FUNCTION audit_row() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    INSERT INTO audit_log (table_name, row_id, action, before, after, changed_by)
    VALUES (TG_TABLE_NAME, OLD.id, TG_OP, to_jsonb(OLD), NULL, current_setting('partwise.user', true));
    RETURN OLD;
  END IF;
  INSERT INTO audit_log (table_name, row_id, action, before, after, changed_by)
  VALUES (TG_TABLE_NAME, NEW.id, TG_OP,
          CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) END,
          to_jsonb(NEW),
          current_setting('partwise.user', true));
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION touch_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER parts_touch BEFORE UPDATE ON parts
FOR EACH ROW WHEN (OLD.* IS DISTINCT FROM NEW.*) EXECUTE FUNCTION touch_updated_at();
--> statement-breakpoint
CREATE TRIGGER parts_audit AFTER INSERT OR UPDATE OR DELETE ON parts
FOR EACH ROW EXECUTE FUNCTION audit_row();
--> statement-breakpoint
CREATE TRIGGER bom_lines_audit AFTER INSERT OR UPDATE OR DELETE ON bom_lines
FOR EACH ROW EXECUTE FUNCTION audit_row();
