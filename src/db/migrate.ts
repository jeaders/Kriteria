import "dotenv/config";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db, pool } from "./index";

/**
 * Applica le migrazioni versionate presenti in ./drizzle.
 * Uso: npm run db:migrate
 */
async function main() {
  console.log("[Kriteria] Applico le migrazioni...");
  await migrate(db, { migrationsFolder: "./drizzle" });
  console.log("[Kriteria] Migrazioni applicate.");
}

main()
  .catch((err) => {
    console.error("[Kriteria] Errore durante le migrazioni:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
