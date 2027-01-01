// #file google
export const OAUTH_ACCOUNTS_TABLE = `
  CREATE TABLE IF NOT EXISTS oauth_accounts (
    provider text NOT NULL,
    subject text NOT NULL,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (provider, subject)
  );
`;
