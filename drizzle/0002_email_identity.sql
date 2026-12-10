CREATE TABLE email_identities (
  provider_id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL UNIQUE REFERENCES accounts(id)
);
