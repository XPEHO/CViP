-- Up Migration

-- City where the consultant lives: for the sales team to find them, never written on a CV.
ALTER TABLE consultant
    ADD COLUMN city text,
    ADD CONSTRAINT consultant_city_check CHECK (city <> '' AND length(city) <= 100);

-- Down Migration

ALTER TABLE consultant
    DROP COLUMN city;
