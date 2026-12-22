-- Up Migration

-- The master CV lists every skill: only a version puts skills forward, so the key mark goes.
ALTER TABLE cv_skill DROP COLUMN is_key;

-- Stored versions lose the mark too; to their users they do not change, so updated_at is kept.
ALTER TABLE cv_version DISABLE TRIGGER cv_version_set_updated_at;

UPDATE cv_version v SET
  content = jsonb_set(v.content, '{skills}', (
    SELECT jsonb_agg(t.skill - 'key' ORDER BY t.i)
    FROM jsonb_array_elements(v.content -> 'skills') WITH ORDINALITY AS t (skill, i)
  ))
WHERE v.content -> 'skills' @> '[{"key": true}]';

ALTER TABLE cv_version ENABLE TRIGGER cv_version_set_updated_at;

-- Down Migration

-- The marks themselves are gone: every skill comes back unmarked.
ALTER TABLE cv_skill ADD COLUMN is_key boolean NOT NULL DEFAULT false;
