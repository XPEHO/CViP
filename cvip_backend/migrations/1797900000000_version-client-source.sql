-- Up Migration

-- Client a version is prepared for; none when it is not meant for a known client.
ALTER TABLE cv_version ADD COLUMN client_id uuid REFERENCES client (id);
CREATE INDEX cv_version_client_id_idx ON cv_version (client_id);

-- Content of the master CV the version was last compared to: what changed in the master CV since then is
-- a difference the commercial has yet to take or refuse.
ALTER TABLE cv_version ADD COLUMN source_content jsonb;

-- Stored versions: format 2 → 3 (CV_DOCUMENT_FORMAT of cvip_cv_render). Skills are no longer put forward by a
-- mark but by their order, so the marked ones move to the front. To their users the versions do not change:
-- updated_at is kept.
ALTER TABLE cv_version DISABLE TRIGGER cv_version_set_updated_at;

UPDATE cv_version v SET
  content = jsonb_set(v.content, '{skills}', COALESCE((
    SELECT jsonb_agg(t.skill - 'featured' ORDER BY COALESCE((t.skill ->> 'featured')::boolean, false) DESC, t.i)
    FROM jsonb_array_elements(v.content -> 'skills') WITH ORDINALITY AS t (skill, i)
  ), '[]'::jsonb)),
  document_format = 3
WHERE v.document_format = 2;

-- The master content of an existing version was not kept: its own content, without what it hides, stands for it.
UPDATE cv_version v SET source_content = v.content || jsonb_build_object(
  'skills', COALESCE((
    SELECT jsonb_agg(t.skill - 'hidden' ORDER BY t.i)
    FROM jsonb_array_elements(v.content -> 'skills') WITH ORDINALITY AS t (skill, i)
  ), '[]'::jsonb),
  'experiences', COALESCE((
    SELECT jsonb_agg(t.experience - 'hidden' ORDER BY t.i)
    FROM jsonb_array_elements(v.content -> 'experiences') WITH ORDINALITY AS t (experience, i)
  ), '[]'::jsonb)
)
WHERE v.source_content IS NULL;

ALTER TABLE cv_version ENABLE TRIGGER cv_version_set_updated_at;
ALTER TABLE cv_version ALTER COLUMN source_content SET NOT NULL;

-- Down Migration

-- The marks are gone: the skills keep the order that put them forward.
ALTER TABLE cv_version DISABLE TRIGGER cv_version_set_updated_at;
UPDATE cv_version SET document_format = 2 WHERE document_format = 3;
ALTER TABLE cv_version ENABLE TRIGGER cv_version_set_updated_at;

ALTER TABLE cv_version DROP COLUMN source_content;
DROP INDEX cv_version_client_id_idx;
ALTER TABLE cv_version DROP COLUMN client_id;
