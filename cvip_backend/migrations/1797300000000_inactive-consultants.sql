-- Up Migration

-- Un compte consultant désactivé désactive désormais aussi sa fiche et coupe ses liens de partage.
-- Cette migration applique la règle aux comptes désactivés avant elle.
UPDATE consultant SET active = false
WHERE active
  AND id IN (SELECT consultant_id FROM app_user WHERE NOT active AND consultant_id IS NOT NULL);

UPDATE share_link SET revoked_at = now()
WHERE revoked_at IS NULL
  AND version_id IN (
    SELECT v.id FROM cv_version v JOIN consultant c ON c.id = v.consultant_id WHERE NOT c.active
  );

UPDATE share_recipient SET revoked_at = now()
WHERE revoked_at IS NULL
  AND link_id IN (
    SELECT l.id FROM share_link l
      JOIN cv_version v ON v.id = l.version_id
      JOIN consultant c ON c.id = v.consultant_id
    WHERE NOT c.active
  );

-- Down Migration

-- Rien à défaire : on ne sait plus quelles fiches ni quels liens étaient actifs avant.
SELECT 1;
