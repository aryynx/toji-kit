// #file email-password|magic-link
export const EMAIL_TOKENS_TABLE = `
  CREATE TABLE IF NOT EXISTS email_tokens (
    token_hash text PRIMARY KEY,
    subject text NOT NULL,
    purpose text NOT NULL,
    expires_at timestamptz NOT NULL
  );
`;
