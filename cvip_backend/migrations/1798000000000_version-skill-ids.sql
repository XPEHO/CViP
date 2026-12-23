-- Up Migration

-- Skills of the stored versions keep their identifier in the referential, which outlives a new name; one unknown
-- there still goes by its name. To their users the versions do not change: updated_at is kept.
ALTER TABLE cv_version DISABLE TRIGGER cv_version_set_updated_at;

UPDATE cv_version v SET
  content = jsonb_set(v.content, '{skills}', COALESCE((
    SELECT jsonb_agg(
      CASE WHEN s.id IS NULL THEN t.skill
        ELSE t.skill || jsonb_build_object('referentialIds', jsonb_build_array(s.id)) END
      ORDER BY t.i)
    FROM jsonb_array_elements(v.content -> 'skills') WITH ORDINALITY AS t (skill, i)
    LEFT JOIN skill s ON lower(s.name) = lower(t.skill ->> 'name')
  ), '[]'::jsonb)),
  source_content = jsonb_set(v.source_content, '{skills}', COALESCE((
    SELECT jsonb_agg(
      CASE WHEN s.id IS NULL THEN t.skill
        ELSE t.skill || jsonb_build_object('referentialIds', jsonb_build_array(s.id)) END
      ORDER BY t.i)
    FROM jsonb_array_elements(v.source_content -> 'skills') WITH ORDINALITY AS t (skill, i)
    LEFT JOIN skill s ON lower(s.name) = lower(t.skill ->> 'name')
  ), '[]'::jsonb))
WHERE v.content -> 'skills' <> '[]'::jsonb OR v.source_content -> 'skills' <> '[]'::jsonb;

ALTER TABLE cv_version ENABLE TRIGGER cv_version_set_updated_at;

-- Down Migration

ALTER TABLE cv_version DISABLE TRIGGER cv_version_set_updated_at;

UPDATE cv_version v SET
  content = jsonb_set(v.content, '{skills}', COALESCE((
    SELECT jsonb_agg(t.skill - 'referentialIds' ORDER BY t.i)
    FROM jsonb_array_elements(v.content -> 'skills') WITH ORDINALITY AS t (skill, i)
  ), '[]'::jsonb)),
  source_content = jsonb_set(v.source_content, '{skills}', COALESCE((
    SELECT jsonb_agg(t.skill - 'referentialIds' ORDER BY t.i)
    FROM jsonb_array_elements(v.source_content -> 'skills') WITH ORDINALITY AS t (skill, i)
  ), '[]'::jsonb))
WHERE v.content -> 'skills' <> '[]'::jsonb OR v.source_content -> 'skills' <> '[]'::jsonb;

ALTER TABLE cv_version ENABLE TRIGGER cv_version_set_updated_at;
