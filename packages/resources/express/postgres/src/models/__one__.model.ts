export const __MANY___TABLE = `
  CREATE TABLE IF NOT EXISTS __many__ (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    @each "__field__" __sql__ NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS __many___user_id ON __many__ (user_id);
  CREATE UNIQUE INDEX IF NOT EXISTS __many___owner ON __many__ (id, user_id);
`;
