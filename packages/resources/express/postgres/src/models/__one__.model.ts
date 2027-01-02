@target import { __TARGET___TABLE } from "./__targetOne__.model.ts";
// The tables this one links to come first.
export const __MANY___TABLE = `
  @target ${__TARGET___TABLE}
  CREATE TABLE IF NOT EXISTS __many__ (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    @each "__field__" __sql__,
    @ref FOREIGN KEY ("__field__", user_id) REFERENCES __target__ (id, user_id) ON DELETE SET NULL ("__field__"),
    created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS __many___newest ON __many__ (user_id, created_at DESC, id DESC);
  CREATE UNIQUE INDEX IF NOT EXISTS __many___owner ON __many__ (id, user_id);
  @filter CREATE INDEX IF NOT EXISTS __many___by___field__ ON __many__ (user_id, "__field__", created_at DESC, id DESC);
`;
