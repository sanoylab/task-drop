-- Maintains task_drop.work_item_search from work_items, comments, and
-- attachment transcripts. See db/schema/workItemSearch.ts and
-- docs/decisions.md for why this is a maintained table + triggers rather
-- than a single generated column.

CREATE OR REPLACE FUNCTION task_drop.refresh_work_item_search(p_work_item_id uuid)
RETURNS void AS $$
DECLARE
  v_vector tsvector;
BEGIN
  SELECT
    setweight(to_tsvector('english', coalesce(wi.title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(wi.description, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(string_agg(DISTINCT c.body, ' '), '')), 'C') ||
    setweight(to_tsvector('english', coalesce(string_agg(DISTINCT a.transcript_text, ' '), '')), 'C')
  INTO v_vector
  FROM task_drop.work_items wi
  LEFT JOIN task_drop.comments c
    ON c.work_item_id = wi.id AND c.deleted_at IS NULL
  LEFT JOIN task_drop.attachments a
    ON a.work_item_id = wi.id AND a.deleted_at IS NULL AND a.transcript_status = 'done'
  WHERE wi.id = p_work_item_id
  GROUP BY wi.id;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  INSERT INTO task_drop.work_item_search (work_item_id, search_vector, updated_at)
  VALUES (p_work_item_id, v_vector, now())
  ON CONFLICT (work_item_id) DO UPDATE
    SET search_vector = EXCLUDED.search_vector, updated_at = EXCLUDED.updated_at;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION task_drop.trg_work_items_search()
RETURNS trigger AS $$
BEGIN
  PERFORM task_drop.refresh_work_item_search(NEW.id);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint

CREATE TRIGGER work_items_search_sync
AFTER INSERT OR UPDATE OF title, description, deleted_at ON task_drop.work_items
FOR EACH ROW EXECUTE FUNCTION task_drop.trg_work_items_search();
--> statement-breakpoint

CREATE OR REPLACE FUNCTION task_drop.trg_comments_search()
RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM task_drop.refresh_work_item_search(OLD.work_item_id);
    RETURN OLD;
  END IF;
  PERFORM task_drop.refresh_work_item_search(NEW.work_item_id);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint

CREATE TRIGGER comments_search_sync
AFTER INSERT OR UPDATE OF body, deleted_at OR DELETE ON task_drop.comments
FOR EACH ROW EXECUTE FUNCTION task_drop.trg_comments_search();
--> statement-breakpoint

CREATE OR REPLACE FUNCTION task_drop.trg_attachments_search()
RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM task_drop.refresh_work_item_search(OLD.work_item_id);
    RETURN OLD;
  END IF;
  PERFORM task_drop.refresh_work_item_search(NEW.work_item_id);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint

CREATE TRIGGER attachments_search_sync
AFTER INSERT OR UPDATE OF transcript_text, transcript_status, deleted_at OR DELETE ON task_drop.attachments
FOR EACH ROW EXECUTE FUNCTION task_drop.trg_attachments_search();
--> statement-breakpoint

CREATE INDEX work_item_search_vector_idx ON task_drop.work_item_search USING gin (search_vector);
