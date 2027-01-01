// #file email-password
export const PASSWORDS_TABLE = `
  CREATE TABLE IF NOT EXISTS password_credentials (
    user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    password_hash text NOT NULL
  );
`;
