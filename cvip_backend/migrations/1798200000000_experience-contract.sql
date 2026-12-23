-- Up Migration

-- Mention « Alternance » ou « Stage » d'une expérience antérieure.
CREATE TYPE experience_contract AS ENUM ('apprenticeship', 'internship');
ALTER TABLE cv_experience
  ADD COLUMN contract experience_contract,
  ADD CONSTRAINT cv_experience_contract_previous CHECK (contract IS NULL OR kind = 'previous');

-- Down Migration

ALTER TABLE cv_experience DROP CONSTRAINT cv_experience_contract_previous;
ALTER TABLE cv_experience DROP COLUMN contract;
DROP TYPE experience_contract;
