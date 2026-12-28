-- Up Migration

-- La catégorie d'une compétence vient d'une liste, et non plus d'un texte libre.
CREATE TABLE skill_category (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (btrim(name) <> ''),
  name_en text,
  position integer NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX skill_category_name_key ON skill_category (lower(name));

-- Une catégorie par texte saisi, sans distinguer majuscules et espaces, sous son orthographe la plus
-- fréquente ; les RH fusionnent ensuite les doublons qui restent.
INSERT INTO skill_category (name, position)
SELECT name, row_number() OVER (ORDER BY lower(name))
FROM (
  SELECT mode() WITHIN GROUP (ORDER BY cleaned) AS name
  FROM (SELECT btrim(regexp_replace(category, '\s+', ' ', 'g')) AS cleaned FROM skill) AS typed
  WHERE cleaned <> ''
  GROUP BY lower(cleaned)
) AS chosen;

ALTER TABLE skill ADD COLUMN category_id uuid REFERENCES skill_category (id);
UPDATE skill SET category_id = c.id
FROM skill_category c
WHERE lower(c.name) = lower(btrim(regexp_replace(skill.category, '\s+', ' ', 'g')));
ALTER TABLE skill DROP COLUMN category;
CREATE INDEX skill_category_id_idx ON skill (category_id);

-- Down Migration

ALTER TABLE skill ADD COLUMN category text;
UPDATE skill SET category = c.name FROM skill_category c WHERE c.id = skill.category_id;
ALTER TABLE skill DROP COLUMN category_id;
DROP TABLE skill_category;
