-- Up Migration

-- Key skill of the master CV: listed first, after those a version puts forward.
ALTER TABLE cv_skill ADD COLUMN is_key boolean NOT NULL DEFAULT false;

-- Down Migration

ALTER TABLE cv_skill DROP COLUMN is_key;
