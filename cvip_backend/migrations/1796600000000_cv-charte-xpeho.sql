-- Up Migration

-- Type d'une expérience : mission réalisée pour XPEHO, ou expérience antérieure. Le CV les présente
-- dans deux rubriques distinctes ; les expériences existantes sont des missions.
CREATE TYPE experience_kind AS ENUM ('mission', 'previous');
ALTER TABLE cv_experience ADD COLUMN kind experience_kind NOT NULL DEFAULT 'mission';

-- Expertise IA : usage professionnel de l'IA par le consultant, rubrique propre du CV.
ALTER TABLE master_cv
  ADD COLUMN ai_expertise_fr markdown_text,
  ADD COLUMN ai_expertise_en markdown_text;

-- Nom et téléphone d'un compte : l'encart « Ingénieur d'affaires » des CV envoyés par un commercial.
ALTER TABLE app_user
  ADD COLUMN name text CONSTRAINT app_user_name_not_blank CHECK (btrim(name) <> ''),
  ADD COLUMN phone text CONSTRAINT app_user_phone_not_blank CHECK (btrim(phone) <> '');

-- Versions stockées : format 1 → 2 (CV_DOCUMENT_FORMAT de cvip_cv_render).
--   content : aiExpertise vide, catégorie de chaque compétence lue dans le référentiel,
--             expériences de type mission ;
--   layout  : aucune catégorie mise en avant, rubrique aiExpertise placée après les compétences.
-- La conversion ne modifie pas la version aux yeux de l'utilisateur : updated_at est conservé.
ALTER TABLE cv_version DISABLE TRIGGER cv_version_set_updated_at;

UPDATE cv_version v SET
  content = v.content || jsonb_build_object(
    'aiExpertise', '',
    'skills', COALESCE((
      SELECT jsonb_agg(
        skill || jsonb_build_object('category', (
          SELECT s.category FROM skill s
          WHERE lower(s.name) = lower(skill ->> 'name')
          ORDER BY s.active DESC
          LIMIT 1
        ))
        ORDER BY i)
      FROM jsonb_array_elements(v.content -> 'skills') WITH ORDINALITY AS t (skill, i)
    ), '[]'::jsonb),
    'experiences', COALESCE((
      SELECT jsonb_agg(experience || '{"kind": "mission"}'::jsonb ORDER BY i)
      FROM jsonb_array_elements(v.content -> 'experiences') WITH ORDINALITY AS t (experience, i)
    ), '[]'::jsonb)
  ),
  layout = v.layout || jsonb_build_object(
    'featuredCategories', '[]'::jsonb,
    'order', COALESCE((
      SELECT jsonb_agg(section ORDER BY i, after)
      FROM (
        SELECT section, i, 0 AS after
        FROM jsonb_array_elements(v.layout -> 'order') WITH ORDINALITY AS t (section, i)
        UNION ALL
        SELECT '"aiExpertise"'::jsonb, i, 1
        FROM jsonb_array_elements(v.layout -> 'order') WITH ORDINALITY AS t (section, i)
        WHERE section = '"skills"'
      ) sections
    ), '[]'::jsonb)
  ),
  document_format = 2
WHERE v.document_format = 1;

ALTER TABLE cv_version ENABLE TRIGGER cv_version_set_updated_at;

-- Down Migration

ALTER TABLE cv_version DISABLE TRIGGER cv_version_set_updated_at;

UPDATE cv_version v SET
  content = (v.content - 'aiExpertise') || jsonb_build_object(
    'skills', COALESCE((
      SELECT jsonb_agg(skill - 'category' ORDER BY i)
      FROM jsonb_array_elements(v.content -> 'skills') WITH ORDINALITY AS t (skill, i)
    ), '[]'::jsonb),
    'experiences', COALESCE((
      SELECT jsonb_agg(experience - 'kind' ORDER BY i)
      FROM jsonb_array_elements(v.content -> 'experiences') WITH ORDINALITY AS t (experience, i)
    ), '[]'::jsonb)
  ),
  layout = (v.layout - 'featuredCategories') || jsonb_build_object(
    'order', COALESCE((
      SELECT jsonb_agg(section ORDER BY i)
      FROM jsonb_array_elements(v.layout -> 'order') WITH ORDINALITY AS t (section, i)
      WHERE section <> '"aiExpertise"'
    ), '[]'::jsonb),
    'hidden', COALESCE((
      SELECT jsonb_agg(section ORDER BY i)
      FROM jsonb_array_elements(v.layout -> 'hidden') WITH ORDINALITY AS t (section, i)
      WHERE section <> '"aiExpertise"'
    ), '[]'::jsonb)
  ),
  document_format = 1
WHERE v.document_format = 2;

ALTER TABLE cv_version ENABLE TRIGGER cv_version_set_updated_at;

ALTER TABLE app_user DROP COLUMN phone, DROP COLUMN name;
ALTER TABLE master_cv DROP COLUMN ai_expertise_en, DROP COLUMN ai_expertise_fr;
ALTER TABLE cv_experience DROP COLUMN kind;
DROP TYPE experience_kind;
