-- Preserve the legacy identity mapping for a future SSO integration. New
-- accounts are identified by the existing application UUID and username.
ALTER TABLE garden.users ALTER COLUMN oidc_issuer DROP NOT NULL;
ALTER TABLE garden.users ALTER COLUMN oidc_subject DROP NOT NULL;
ALTER TABLE garden.users ADD CHECK ((oidc_issuer IS NULL) = (oidc_subject IS NULL));

CREATE TABLE garden.local_credentials (
  user_id uuid PRIMARY KEY REFERENCES garden.users ON DELETE CASCADE,
  verifier text NOT NULL,
  temporary boolean NOT NULL DEFAULT true,
  attempts integer NOT NULL DEFAULT 0,
  window_end timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE garden.password_changes (
  handle_digest garden.sha256 PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES garden.users ON DELETE CASCADE,
  auth_epoch bigint NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX password_changes_expiry ON garden.password_changes(expires_at);
