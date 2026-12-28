-- Up Migration

-- Réglages de l'application : une seule ligne, une colonne par réglage.
CREATE TABLE app_setting (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  -- Jours après lesquels un CV ni modifié ni confirmé est à mettre à jour.
  stale_after_days integer NOT NULL DEFAULT 180 CHECK (stale_after_days > 0),
  -- Jours de conservation prévus des données d'un consultant désactivé.
  retention_days integer NOT NULL DEFAULT 30 CHECK (retention_days > 0)
);
INSERT INTO app_setting DEFAULT VALUES;

-- Down Migration

DROP TABLE app_setting;
