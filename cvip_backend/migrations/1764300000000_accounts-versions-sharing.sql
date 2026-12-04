-- Up Migration

-- Comptes internes : authentification propre à l'application (e-mail + mot de passe).
-- Le compte est créé par un RH ou un administrateur avec un mot de passe provisoire
-- à durée limitée, à changer à la première connexion. Aucun e-mail n'est envoyé.
CREATE TYPE user_role AS ENUM ('consultant', 'commercial', 'manager', 'hr', 'admin');

CREATE TABLE app_user (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  password_hash text NOT NULL,
  -- Un compte peut cumuler plusieurs rôles (ex. commercial et RH).
  roles user_role[] NOT NULL CONSTRAINT app_user_roles_not_empty CHECK (cardinality(roles) > 0),
  -- Le compte d'un consultant est lié à sa fiche (et donc à son CV maître).
  consultant_id uuid UNIQUE REFERENCES consultant (id),
  must_change_password boolean NOT NULL DEFAULT true,
  -- Échéance du mot de passe provisoire ; null une fois le mot de passe choisi par l'utilisateur.
  temporary_password_expires_at timestamptz,
  -- Incrémenté à chaque désactivation ou réinitialisation : invalide les sessions en cours.
  session_version integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT app_user_consultant_link CHECK (('consultant' = ANY (roles)) = (consultant_id IS NOT NULL))
);
CREATE UNIQUE INDEX app_user_email_key ON app_user (lower(email));

CREATE TRIGGER app_user_set_updated_at BEFORE UPDATE ON app_user
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Versions commerciales : instantané du CV maître (contenu et mise en page) figé à la création.
CREATE TYPE cv_version_status AS ENUM ('draft', 'ready', 'sent', 'archived');

CREATE TABLE cv_version (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  consultant_id uuid NOT NULL REFERENCES consultant (id) ON DELETE CASCADE,
  name text NOT NULL CHECK (btrim(name) <> ''),
  status cv_version_status NOT NULL DEFAULT 'draft',
  content jsonb NOT NULL,
  layout jsonb NOT NULL,
  -- Format du contenu et de la mise en page (CV_DOCUMENT_FORMAT de cvip_cv_render) : une migration qui
  -- change ce format convertit les lignes de l'ancien format, repérées par cette colonne.
  document_format smallint NOT NULL CHECK (document_format > 0),
  -- Date du CV maître au moment de l'instantané : un CV maître plus récent signale un écart.
  source_updated_at timestamptz NOT NULL,
  created_by uuid REFERENCES app_user (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX cv_version_consultant_id_idx ON cv_version (consultant_id);

CREATE TRIGGER cv_version_set_updated_at BEFORE UPDATE ON cv_version
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Partage d'une version : un lien personnel et un mot de passe par destinataire.
CREATE TABLE share_link (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id uuid NOT NULL REFERENCES cv_version (id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  allow_download boolean NOT NULL DEFAULT false,
  revoked_at timestamptz,
  created_by uuid REFERENCES app_user (id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX share_link_version_id_idx ON share_link (version_id);

CREATE TABLE share_recipient (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  link_id uuid NOT NULL REFERENCES share_link (id) ON DELETE CASCADE,
  name text NOT NULL CHECK (btrim(name) <> ''),
  email text NOT NULL,
  -- Empreinte SHA-256 du jeton de l'URL (256 bits aléatoires) : le jeton lui-même n'est jamais stocké.
  token_hash text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX share_recipient_link_id_idx ON share_recipient (link_id);

-- Consultations, rattachées au destinataire du lien personnel utilisé.
CREATE TABLE share_view (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id uuid NOT NULL REFERENCES share_recipient (id) ON DELETE CASCADE,
  viewed_at timestamptz NOT NULL DEFAULT now(),
  downloaded boolean NOT NULL DEFAULT false,
  user_agent text
);
CREATE INDEX share_view_recipient_id_idx ON share_view (recipient_id);

-- Essais de mot de passe comptés par adresse cliente : 5 échecs depuis une adresse ne bloquent que
-- cette adresse, et non le compte ou le lien pour tout le monde (sinon n'importe qui pourrait bloquer
-- un compte dont il connaît l'e-mail). L'adresse n'est pas stockée, seulement son empreinte SHA-256.
-- Les lignes sans essai depuis un jour sont effacées par l'application.
CREATE TABLE login_attempt (
  user_id uuid NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
  client_key text NOT NULL,
  failed_attempts smallint NOT NULL DEFAULT 0,
  locked_until timestamptz,
  last_attempt_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, client_key)
);
CREATE INDEX login_attempt_last_attempt_at_idx ON login_attempt (last_attempt_at);

CREATE TABLE share_attempt (
  recipient_id uuid NOT NULL REFERENCES share_recipient (id) ON DELETE CASCADE,
  client_key text NOT NULL,
  failed_attempts smallint NOT NULL DEFAULT 0,
  locked_until timestamptz,
  last_attempt_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (recipient_id, client_key)
);
CREATE INDEX share_attempt_last_attempt_at_idx ON share_attempt (last_attempt_at);

-- Down Migration

DROP TABLE share_attempt;
DROP TABLE login_attempt;
DROP TABLE share_view;
DROP TABLE share_recipient;
DROP TABLE share_link;
DROP TABLE cv_version;
DROP TYPE cv_version_status;
DROP TABLE app_user;
DROP TYPE user_role;
