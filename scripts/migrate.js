import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import nextEnv from "@next/env";
import pg from "pg";
import { buildPgConfig } from "../src/lib/db.js";

const { loadEnvConfig } = nextEnv;
const { Client } = pg;

const MIGRATIONS_DIR = path.join(process.cwd(), "db", "migrations");
const MIGRATION_LOCK_KEY = 72839104;

function sha256(content) {
  return crypto.createHash("sha256").update(content, "utf8").digest("hex");
}

async function ensureMigrationsTable(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename text PRIMARY KEY,
      checksum text NOT NULL,
      applied_at timestamptz NOT NULL DEFAULT now()
    );
  `);
  await client.query(`ALTER TABLE schema_migrations ENABLE ROW LEVEL SECURITY;`);
}

async function runMigrations() {
  loadEnvConfig(process.cwd());

  const clientConfig = buildPgConfig(process.env.DATABASE_URL);
  const client = new Client(clientConfig);

  await client.connect();

  try {
    await ensureMigrationsTable(client);

    const entries = await fs.readdir(MIGRATIONS_DIR, { withFileTypes: true });
    const migrationFiles = entries
      .filter((entry) => entry.isFile() && entry.name.endsWith(".sql"))
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b));

    if (migrationFiles.length === 0) {
      console.log("No migration files found in db/migrations.");
      return;
    }

    const { rows: appliedRows } = await client.query(
      "SELECT filename, checksum FROM schema_migrations ORDER BY filename ASC;"
    );
    const appliedMap = new Map(appliedRows.map((row) => [row.filename, row.checksum]));

    let appliedCount = 0;

    for (const filename of migrationFiles) {
      const fullPath = path.join(MIGRATIONS_DIR, filename);
      const sql = await fs.readFile(fullPath, "utf8");
      const checksum = sha256(sql);

      if (appliedMap.has(filename)) {
        const recordedChecksum = appliedMap.get(filename);
        if (recordedChecksum !== checksum) {
          throw new Error(
            `Migration "${filename}" has changed since it was applied (checksum mismatch). Create a new numbered migration instead.`
          );
        }
        console.log(`Skipping already-applied migration: ${filename}`);
        continue;
      }

      await client.query("BEGIN");
      try {
        // Transaction-scoped advisory lock avoids concurrent migration races and
        // stays compatible with PgBouncer transaction pooling.
        await client.query("SELECT pg_advisory_xact_lock($1);", [MIGRATION_LOCK_KEY]);

        const recheck = await client.query(
          "SELECT checksum FROM schema_migrations WHERE filename = $1;",
          [filename]
        );
        if (recheck.rowCount > 0) {
          if (recheck.rows[0].checksum !== checksum) {
            throw new Error(
              `Migration "${filename}" was applied concurrently with a different checksum.`
            );
          }
          await client.query("COMMIT");
          console.log(`Skipping already-applied migration: ${filename}`);
          continue;
        }

        await client.query(sql);
        await client.query(
          "INSERT INTO schema_migrations (filename, checksum) VALUES ($1, $2);",
          [filename, checksum]
        );
        await client.query("COMMIT");
        appliedCount += 1;
        console.log(`Applied migration: ${filename}`);
      } catch (migrationError) {
        try {
          await client.query("ROLLBACK");
        } catch {
          // Ignore rollback error so original failure propagates.
        }
        throw migrationError;
      }
    }

    console.log(
      appliedCount === 0
        ? "Database schema is already up to date."
        : `Completed ${appliedCount} migration(s).`
    );
  } finally {
    await client.end().catch(() => {});
  }
}

runMigrations().catch((error) => {
  const codePart = error?.code ? ` (${error.code})` : "";
  console.error(`Migration failed${codePart}: ${error?.message || "Unknown error"}`);
  process.exitCode = 1;
});
