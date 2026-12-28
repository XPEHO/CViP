-- Up Migration

-- Une mission saisie par le commercial est lue directement sur le CV maître dès son premier jour : rien n'en est
-- recopié dans cv_experience, qui ne garde que les expériences saisies par le consultant.
ALTER TABLE cv_experience DROP COLUMN mission_ref, DROP COLUMN source;
DROP TYPE experience_source;

-- Place de la mission dans le parcours, choisie par le consultant ; sans elle, la mission se range par date.
ALTER TABLE mission ADD COLUMN cv_position smallint;

-- Mission ajoutée par le consultant : un client du référentiel, ou un nom écrit librement (company).
ALTER TABLE cv_experience
  ALTER COLUMN company DROP NOT NULL,
  ADD COLUMN client_id uuid REFERENCES client (id),
  ADD COLUMN project_name text
    CONSTRAINT cv_experience_project_name_length CHECK (char_length(project_name) <= 200),
  ADD COLUMN team_context text
    CONSTRAINT cv_experience_team_context_length CHECK (char_length(team_context) <= 500),
  -- Missions du commercial que le consultant a dites différentes de celle-ci.
  ADD COLUMN kept_apart_from uuid[] NOT NULL DEFAULT '{}',
  -- Date à laquelle un commercial a choisi de ne pas en créer la mission.
  ADD COLUMN dismissed_at timestamptz,
  ADD CONSTRAINT cv_experience_one_client CHECK (num_nonnulls(company, client_id) = 1),
  ADD CONSTRAINT cv_experience_client_of_mission CHECK (client_id IS NULL OR kind = 'mission');
CREATE INDEX cv_experience_client_id_idx ON cv_experience (client_id);
CREATE INDEX cv_experience_cv_id_idx ON cv_experience (cv_id);

-- La décision du commercial ne change pas le CV : elle n'en déplace pas la date.
DROP TRIGGER cv_experience_touch_master_cv ON cv_experience;
CREATE TRIGGER cv_experience_touch_master_cv AFTER INSERT OR DELETE ON cv_experience
  FOR EACH ROW EXECUTE FUNCTION touch_master_cv();
CREATE TRIGGER cv_experience_update_touch_master_cv AFTER UPDATE ON cv_experience
  FOR EACH ROW WHEN (OLD.dismissed_at IS NOT DISTINCT FROM NEW.dismissed_at)
  EXECUTE FUNCTION touch_master_cv();

-- Ce que le commercial change d'une mission commencée change le CV du consultant.
CREATE FUNCTION touch_master_cv_of_mission() RETURNS trigger AS $$
BEGIN
  UPDATE master_cv SET updated_at = now()
  WHERE consultant_id = (CASE WHEN TG_OP = 'DELETE' THEN OLD.consultant_id ELSE NEW.consultant_id END);
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER mission_insert_touch_master_cv AFTER INSERT ON mission
  FOR EACH ROW WHEN (NEW.start_on <= current_date) EXECUTE FUNCTION touch_master_cv_of_mission();
CREATE TRIGGER mission_delete_touch_master_cv AFTER DELETE ON mission
  FOR EACH ROW WHEN (OLD.start_on <= current_date) EXECUTE FUNCTION touch_master_cv_of_mission();
CREATE TRIGGER mission_update_touch_master_cv AFTER UPDATE ON mission
  FOR EACH ROW WHEN (
    least(OLD.start_on, NEW.start_on) <= current_date
    AND (OLD.role, OLD.start_on, OLD.actual_end_on) IS DISTINCT FROM (NEW.role, NEW.start_on, NEW.actual_end_on)
  )
  EXECUTE FUNCTION touch_master_cv_of_mission();

-- Down Migration

DROP TRIGGER mission_update_touch_master_cv ON mission;
DROP TRIGGER mission_delete_touch_master_cv ON mission;
DROP TRIGGER mission_insert_touch_master_cv ON mission;
DROP FUNCTION touch_master_cv_of_mission();

DROP TRIGGER cv_experience_update_touch_master_cv ON cv_experience;
DROP TRIGGER cv_experience_touch_master_cv ON cv_experience;
CREATE TRIGGER cv_experience_touch_master_cv AFTER INSERT OR UPDATE OR DELETE ON cv_experience
  FOR EACH ROW EXECUTE FUNCTION touch_master_cv();

ALTER TABLE cv_experience
  DROP CONSTRAINT cv_experience_client_of_mission,
  DROP CONSTRAINT cv_experience_one_client;
-- Le client n'est écrit que comme les CV peuvent le citer.
UPDATE cv_experience e SET company = CASE c.citation_rule
    WHEN 'citable' THEN c.name
    WHEN 'anonymized' THEN c.anonymized_label
    ELSE 'Client confidentiel'
  END
FROM client c WHERE c.id = e.client_id;
DROP INDEX cv_experience_cv_id_idx;
DROP INDEX cv_experience_client_id_idx;
ALTER TABLE cv_experience
  DROP COLUMN dismissed_at,
  DROP COLUMN kept_apart_from,
  DROP COLUMN team_context,
  DROP COLUMN project_name,
  DROP COLUMN client_id,
  ALTER COLUMN company SET NOT NULL;

ALTER TABLE mission DROP COLUMN cv_position;

CREATE TYPE experience_source AS ENUM ('manual', 'missions');
ALTER TABLE cv_experience
  ADD COLUMN source experience_source NOT NULL DEFAULT 'manual',
  ADD COLUMN mission_ref text,
  ADD CHECK ((source = 'missions') = (mission_ref IS NOT NULL));
CREATE UNIQUE INDEX cv_experience_mission_ref_key ON cv_experience (mission_ref) WHERE mission_ref IS NOT NULL;
