// #file email-password
export const RESET_TOKENS_TABLE = `
  CREATE TABLE IF NOT EXISTS reset_tokens (
    token_hash text PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
  );
`;
