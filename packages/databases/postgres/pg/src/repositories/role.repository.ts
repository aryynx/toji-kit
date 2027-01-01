import type { Query } from "./query.ts";
import type { RoleRepository } from "./repository.types.ts";

export function roleRepository(db: Query): RoleRepository {
  return {
    isAdmin: async (userId) => Boolean(await db.first("SELECT 1 FROM admins WHERE user_id = $1", [userId])),
    grantAdmin: (userId) => db.run("INSERT INTO admins (user_id) VALUES ($1) ON CONFLICT DO NOTHING", [userId]),
    revokeAdmin: (userId) => db.run("DELETE FROM admins WHERE user_id = $1", [userId]),
  };
}
