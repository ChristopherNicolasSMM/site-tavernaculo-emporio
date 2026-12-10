CREATE TABLE account_restrictions (
  account_id TEXT PRIMARY KEY REFERENCES accounts(id),
  kind TEXT NOT NULL CHECK(kind IN ('blocked','banned')),
  expires_at INTEGER,
  reason TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL,
  updated_by TEXT NOT NULL REFERENCES accounts(id)
);
