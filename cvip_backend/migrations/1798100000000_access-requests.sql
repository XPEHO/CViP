-- Up Migration

-- Access asked by a colleague of a recipient, from a personal link. Once decided, only the decision is kept:
-- an accepted person is a recipient of a share, a refused one leaves nothing of themselves.
CREATE TABLE access_request (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id uuid NOT NULL REFERENCES share_recipient (id) ON DELETE CASCADE,
  name text,
  email text,
  company text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'refused')),
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  decided_by uuid REFERENCES app_user (id),
  CONSTRAINT access_request_person_only_while_pending CHECK (
    CASE WHEN status = 'pending'
      THEN btrim(name) <> '' AND email IS NOT NULL AND btrim(company) <> '' AND decided_at IS NULL
        AND name IS NOT NULL AND company IS NOT NULL
      ELSE name IS NULL AND email IS NULL AND company IS NULL AND decided_at IS NOT NULL
    END
  )
);
CREATE INDEX access_request_recipient_id_idx ON access_request (recipient_id);
CREATE INDEX access_request_pending_idx ON access_request (created_at) WHERE status = 'pending';

-- Down Migration

DROP TABLE access_request;
