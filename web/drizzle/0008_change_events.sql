-- Broadcasts change request lifecycle events so open browsers can refresh.
-- The web app LISTENs on partwise_events and forwards them over SSE.
CREATE OR REPLACE FUNCTION notify_change_request() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_notify('partwise_events', json_build_object(
    'type', 'change_request',
    'id', NEW.id,
    'number', NEW.number,
    'status', NEW.status,
    'program_id', NEW.program_id,
    'title', NEW.title
  )::text);
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER change_requests_notify
AFTER INSERT OR UPDATE OF status ON change_requests
FOR EACH ROW EXECUTE FUNCTION notify_change_request();
