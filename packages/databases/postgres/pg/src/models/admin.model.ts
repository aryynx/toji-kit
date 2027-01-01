export const ADMINS_TABLE = `
  CREATE TABLE IF NOT EXISTS admins (
    user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    granted_at timestamptz NOT NULL DEFAULT now()
  );
`;
