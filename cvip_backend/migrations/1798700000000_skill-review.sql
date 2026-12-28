-- Up Migration

-- Une compétence créée par quelqu'un qui ne gère pas les référentiels attend la vérification des RH ;
-- celles qui existent déjà sont tenues pour vérifiées.
ALTER TABLE skill
  ADD COLUMN needs_review boolean NOT NULL DEFAULT false,
  ADD COLUMN created_by uuid REFERENCES app_user (id) ON DELETE SET NULL;

-- Down Migration

ALTER TABLE skill DROP COLUMN needs_review, DROP COLUMN created_by;
