PRAGMA foreign_keys = ON;

CREATE TABLE staff_users (
  id TEXT PRIMARY KEY NOT NULL,
  email_normalized TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'administrator', 'editor')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  totp_secret_ciphertext TEXT,
  totp_key_version INTEGER,
  totp_enabled_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  last_login_at INTEGER,
  CHECK (
    (totp_secret_ciphertext IS NULL AND totp_key_version IS NULL AND totp_enabled_at IS NULL)
    OR
    (totp_secret_ciphertext IS NOT NULL AND totp_key_version IS NOT NULL)
  )
);

CREATE TABLE staff_invitations (
  id TEXT PRIMARY KEY NOT NULL,
  email_normalized TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('administrator', 'editor')),
  token_hash TEXT NOT NULL UNIQUE,
  created_by TEXT NOT NULL REFERENCES staff_users(id),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  accepted_at INTEGER,
  revoked_at INTEGER,
  CHECK (expires_at > created_at)
);

CREATE INDEX idx_staff_invitations_email ON staff_invitations(email_normalized);
CREATE INDEX idx_staff_invitations_expiry ON staff_invitations(expires_at);

CREATE TABLE staff_sessions (
  id_hash TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES staff_users(id),
  csrf_token_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  revoked_at INTEGER,
  CHECK (expires_at > created_at)
);

CREATE INDEX idx_staff_sessions_user ON staff_sessions(user_id);
CREATE INDEX idx_staff_sessions_expiry ON staff_sessions(expires_at);

CREATE TABLE staff_recovery_codes (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES staff_users(id),
  code_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  used_at INTEGER,
  UNIQUE(user_id, code_hash)
);

CREATE INDEX idx_staff_recovery_codes_user ON staff_recovery_codes(user_id);

CREATE TABLE staff_audit_events (
  id TEXT PRIMARY KEY NOT NULL,
  actor_user_id TEXT REFERENCES staff_users(id),
  event_type TEXT NOT NULL,
  target_type TEXT,
  target_id TEXT,
  request_id TEXT,
  ip_hash TEXT,
  details_json TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL
);

CREATE INDEX idx_staff_audit_created ON staff_audit_events(created_at);
CREATE INDEX idx_staff_audit_actor ON staff_audit_events(actor_user_id, created_at);

CREATE TRIGGER staff_audit_no_update
BEFORE UPDATE ON staff_audit_events
BEGIN
  SELECT RAISE(ABORT, 'audit_events_are_append_only');
END;

CREATE TRIGGER staff_audit_no_delete
BEFORE DELETE ON staff_audit_events
BEGIN
  SELECT RAISE(ABORT, 'audit_events_are_append_only');
END;
