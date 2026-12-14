import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import pg from "pg";

const { Client } = pg;
const connectionString = process.env.MIGRATIONS_DATABASE_URL || process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("MIGRATIONS_DATABASE_URL or DATABASE_URL is required. No database was changed.");
}

const migrationsDirectory = fileURLToPath(new URL("../db/migrations/", import.meta.url));
const client = new Client({
  connectionString,
  application_name: "gtech-migration-runner",
  connectionTimeoutMillis: 10_000,
});

let lockAcquired = false;

try {
  await client.connect();
  await client.query("SELECT pg_advisory_lock(hashtext('gtech:application-migrations'))");
  lockAcquired = true;

  await client.query("CREATE SCHEMA IF NOT EXISTS app_private");
  await client.query(`
    CREATE TABLE IF NOT EXISTS app_private.schema_migrations (
      version text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);

  const files = (await readdir(migrationsDirectory))
    .filter((name) => /^\d+_[a-z0-9_]+\.sql$/.test(name))
    .sort();

  for (const file of files) {
    const version = file.replace(/\.sql$/, "");
    const existing = await client.query(
      "SELECT 1 FROM app_private.schema_migrations WHERE version = $1",
      [version],
    );
    if (existing.rowCount) {
      process.stdout.write(`skip ${version}\n`);
      continue;
    }

    const sql = await readFile(path.join(migrationsDirectory, file), "utf8");
    process.stdout.write(`apply ${version}\n`);
    await client.query(sql);
    await client.query(
      "INSERT INTO app_private.schema_migrations (version) VALUES ($1)",
      [version],
    );
  }

  process.stdout.write("Database migrations complete.\n");
} finally {
  if (lockAcquired) {
    await client.query("SELECT pg_advisory_unlock(hashtext('gtech:application-migrations'))").catch(() => undefined);
  }
  await client.end().catch(() => undefined);
}
