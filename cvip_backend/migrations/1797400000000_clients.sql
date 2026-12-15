-- Up Migration

-- Référentiel des clients de l'ESN, tenu par les commerciaux : un client, ses contacts,
-- son secteur (référentiel des secteurs des CV) et le commercial qui en est responsable.
-- Un client ne se supprime pas : il s'archive (archived_at) et se restaure.
CREATE TABLE client (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL
    CONSTRAINT client_name_valid CHECK (name = btrim(name) AND char_length(name) BETWEEN 1 AND 200),
  siret text CONSTRAINT client_siret_valid CHECK (siret ~ '^[0-9]{14}$'),
  sector_id uuid REFERENCES sector (id),
  address text CONSTRAINT client_address_length CHECK (char_length(address) <= 300),
  postal_code text CONSTRAINT client_postal_code_length CHECK (char_length(postal_code) <= 20),
  city text CONSTRAINT client_city_length CHECK (char_length(city) <= 100),
  country text CONSTRAINT client_country_length CHECK (char_length(country) <= 100),
  email_domain text
    CONSTRAINT client_email_domain_valid CHECK (email_domain = lower(email_domain) AND char_length(email_domain) <= 253),
  -- Responsable d'affaires : le commercial qui a créé le client, modifiable ensuite.
  owner_id uuid NOT NULL REFERENCES app_user (id),
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- Un nom et un SIRET ne désignent qu'un client, archivé ou non : on restaure plutôt que de recréer.
CREATE UNIQUE INDEX client_name_key ON client (lower(name));
CREATE UNIQUE INDEX client_siret_key ON client (siret) WHERE siret IS NOT NULL;
CREATE INDEX client_owner_id_idx ON client (owner_id);
CREATE INDEX client_sector_id_idx ON client (sector_id);

CREATE TRIGGER client_set_updated_at BEFORE UPDATE ON client
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Personnes à contacter chez un client : données personnelles (RGPD) supprimées avec leur fiche.
CREATE TABLE client_contact (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES client (id) ON DELETE CASCADE,
  name text NOT NULL
    CONSTRAINT client_contact_name_valid CHECK (name = btrim(name) AND char_length(name) BETWEEN 1 AND 150),
  job_title text CONSTRAINT client_contact_job_title_length CHECK (char_length(job_title) <= 150),
  email text CONSTRAINT client_contact_email_length CHECK (char_length(email) <= 254),
  phone text CONSTRAINT client_contact_phone_length CHECK (char_length(phone) <= 30),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX client_contact_client_id_idx ON client_contact (client_id);

CREATE TRIGGER client_contact_set_updated_at BEFORE UPDATE ON client_contact
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Down Migration

DROP TRIGGER client_contact_set_updated_at ON client_contact;
DROP TABLE client_contact;
DROP TRIGGER client_set_updated_at ON client;
DROP TABLE client;
