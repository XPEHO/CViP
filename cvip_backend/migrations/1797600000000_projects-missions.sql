-- Up Migration

-- Règle de présentation d'un client sur les CV : son nom, un libellé anonymisé, ou rien.
ALTER TABLE client
  ADD COLUMN citation_rule text NOT NULL DEFAULT 'citable'
    CONSTRAINT client_citation_rule_valid CHECK (citation_rule IN ('citable', 'anonymized', 'not_citable')),
  ADD COLUMN anonymized_label text
    CONSTRAINT client_anonymized_label_length CHECK (char_length(anonymized_label) <= 200),
  ADD CONSTRAINT client_anonymized_label_required
    CHECK (citation_rule <> 'anonymized' OR anonymized_label IS NOT NULL);

-- Projet réalisé chez un client.
CREATE TABLE project (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES client (id),
  name text NOT NULL
    CONSTRAINT project_name_valid CHECK (name = btrim(name) AND char_length(name) BETWEEN 1 AND 200),
  description markdown_text NOT NULL DEFAULT '',
  start_on date NOT NULL,
  end_on date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT project_period_valid CHECK (end_on >= start_on)
);
CREATE UNIQUE INDEX project_client_name_key ON project (client_id, lower(name));

CREATE TRIGGER project_set_updated_at BEFORE UPDATE ON project
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Contexte technique du projet : compétences du référentiel, dans l'ordre de saisie.
CREATE TABLE project_skill (
  project_id uuid NOT NULL REFERENCES project (id) ON DELETE CASCADE,
  skill_id uuid NOT NULL REFERENCES skill (id),
  position smallint NOT NULL DEFAULT 0,
  PRIMARY KEY (project_id, skill_id)
);
CREATE INDEX project_skill_skill_id_idx ON project_skill (skill_id);

-- Mission : participation d'un consultant à un projet. Le commercial saisit le rôle, le taux et
-- les dates ; le consultant complète team_context, achievements et les compétences.
-- Pas de suppression en cascade : un projet qui a des missions ne se supprime pas.
CREATE TABLE mission (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES project (id),
  consultant_id uuid NOT NULL REFERENCES consultant (id) ON DELETE CASCADE,
  role text NOT NULL
    CONSTRAINT mission_role_valid CHECK (role = btrim(role) AND char_length(role) BETWEEN 1 AND 150),
  occupancy smallint NOT NULL DEFAULT 100
    CONSTRAINT mission_occupancy_valid CHECK (occupancy BETWEEN 1 AND 100),
  start_on date NOT NULL,
  planned_end_on date,
  actual_end_on date,
  team_context text CONSTRAINT mission_team_context_length CHECK (char_length(team_context) <= 500),
  achievements markdown_text NOT NULL DEFAULT '',
  -- Commercial qui a créé la mission.
  created_by uuid NOT NULL REFERENCES app_user (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT mission_planned_period_valid CHECK (planned_end_on >= start_on),
  CONSTRAINT mission_actual_period_valid CHECK (actual_end_on >= start_on),
  -- Un consultant peut revenir sur un projet, mais pas deux fois à la même date.
  CONSTRAINT mission_start_key UNIQUE (project_id, consultant_id, start_on)
);
CREATE INDEX mission_consultant_id_idx ON mission (consultant_id);

CREATE TRIGGER mission_set_updated_at BEFORE UPDATE ON mission
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Environnement technique de la mission, choisi par le consultant.
CREATE TABLE mission_skill (
  mission_id uuid NOT NULL REFERENCES mission (id) ON DELETE CASCADE,
  skill_id uuid NOT NULL REFERENCES skill (id),
  position smallint NOT NULL DEFAULT 0,
  PRIMARY KEY (mission_id, skill_id)
);
CREATE INDEX mission_skill_skill_id_idx ON mission_skill (skill_id);

-- Down Migration

DROP TABLE mission_skill;
DROP TRIGGER mission_set_updated_at ON mission;
DROP TABLE mission;
DROP TABLE project_skill;
DROP TRIGGER project_set_updated_at ON project;
DROP TABLE project;
ALTER TABLE client
  DROP CONSTRAINT client_anonymized_label_required,
  DROP COLUMN anonymized_label,
  DROP COLUMN citation_rule;
