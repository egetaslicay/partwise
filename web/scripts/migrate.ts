// Applies drizzle/ migrations (generated schema + hand-written SQL functions).
// Usage: DATABASE_URL=... npm run db:migrate
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

async function main() {
  const url = process.env.DATABASE_URL ?? "postgres://partwise:partwise@localhost:5432/partwise";
  const pool = new Pool({ connectionString: url, max: 1 });
  const started = Date.now();
  await migrate(drizzle(pool), { migrationsFolder: new URL("../drizzle", import.meta.url).pathname });
  console.log(`migrations applied in ${Date.now() - started}ms`);
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
