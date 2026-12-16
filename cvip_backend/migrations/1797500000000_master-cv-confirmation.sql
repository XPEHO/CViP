-- Up Migration

-- Date at which the CV was declared still accurate, without being changed.
ALTER TABLE master_cv ADD COLUMN confirmed_at timestamptz;

-- now() is the start time of the transaction: one opened before a version is copied but writing after
-- would date its change before the copy, and the version would not be flagged as outdated.
CREATE FUNCTION set_master_cv_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = clock_timestamp();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER master_cv_set_updated_at ON master_cv;
-- A confirmation does not change the content: it leaves the date of last change alone.
CREATE TRIGGER master_cv_set_updated_at BEFORE UPDATE ON master_cv
  FOR EACH ROW WHEN (OLD.confirmed_at IS NOT DISTINCT FROM NEW.confirmed_at)
  EXECUTE FUNCTION set_master_cv_updated_at();

-- Down Migration

DROP TRIGGER master_cv_set_updated_at ON master_cv;
CREATE TRIGGER master_cv_set_updated_at BEFORE UPDATE ON master_cv
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP FUNCTION set_master_cv_updated_at();
ALTER TABLE master_cv DROP COLUMN confirmed_at;
