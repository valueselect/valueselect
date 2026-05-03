import { readdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { pool, withClient } from "./pool.js";
import { log } from "../log.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = join(__dirname, "migrations");

async function ensureMigrationsTable(): Promise<void> {
  await withClient(async (c) => {
    await c.query(`CREATE SCHEMA IF NOT EXISTS market_pulse`);
    await c.query(`
      CREATE TABLE IF NOT EXISTS market_pulse.schema_migrations (
        filename   TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
  });
}

async function appliedSet(): Promise<Set<string>> {
  return withClient(async (c) => {
    const r = await c.query<{ filename: string }>(
      `SELECT filename FROM market_pulse.schema_migrations`,
    );
    return new Set(r.rows.map((row) => row.filename));
  });
}

async function applyMigration(filename: string, sql: string): Promise<void> {
  await withClient(async (c) => {
    await c.query("BEGIN");
    try {
      await c.query(sql);
      await c.query(
        `INSERT INTO market_pulse.schema_migrations (filename) VALUES ($1)
         ON CONFLICT (filename) DO NOTHING`,
        [filename],
      );
      await c.query("COMMIT");
      log.info("migration applied", { filename });
    } catch (err) {
      await c.query("ROLLBACK");
      throw err;
    }
  });
}

export async function migrate(): Promise<void> {
  await ensureMigrationsTable();
  const applied = await appliedSet();
  const files = (await readdir(MIGRATIONS_DIR))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of files) {
    if (applied.has(file)) {
      log.debug("skip migration", { file });
      continue;
    }
    const sql = await readFile(join(MIGRATIONS_DIR, file), "utf8");
    await applyMigration(file, sql);
  }
  log.info("migrations complete", { count: files.length });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  migrate()
    .then(() => pool.end())
    .catch((err) => {
      log.error("migrate failed", { err: err.message });
      process.exit(1);
    });
}
