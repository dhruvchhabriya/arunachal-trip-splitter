import crypto from "node:crypto";
import pg from "pg";

if (typeof window !== "undefined") {
  throw new Error("src/lib/db.js is server-only and cannot be imported in client code.");
}

const { Pool, types } = pg;

const TYPE_PARSERS_REGISTERED = Symbol.for("arunachal.pg.typeParsersRegistered");
const POOL_STATE_KEY = Symbol.for("arunachal.pg.poolState");

function registerPgTypeParsers() {
  if (globalThis[TYPE_PARSERS_REGISTERED]) {
    return;
  }

  // Convert PostgreSQL BIGINT (int8, OID 20) into JS safe integers so monetary
  // paise columns remain exact numbers matching splitter.js invariants.
  types.setTypeParser(types.builtins.INT8, (value) => {
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed)) {
      throw new Error("PostgreSQL int8 value exceeds JavaScript safe integer limit");
    }
    return parsed;
  });

  // Return PostgreSQL DATE (OID 1082) as an exact YYYY-MM-DD string without
  // local timezone shifting.
  types.setTypeParser(types.builtins.DATE, (value) => value);

  globalThis[TYPE_PARSERS_REGISTERED] = true;
}

registerPgTypeParsers();

/**
 * Parses DATABASE_URL and builds a pg Client/Pool configuration object
 * with explicit Supabase-compatible SSL settings and sanitized errors.
 *
 * @param {string | undefined} rawConnectionString
 * @returns {import("pg").PoolConfig}
 */
export function buildPgConfig(rawConnectionString = process.env.DATABASE_URL) {
  if (typeof rawConnectionString !== "string" || rawConnectionString.trim() === "") {
    throw new Error("DATABASE_URL is not configured.");
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(rawConnectionString.trim());
  } catch {
    throw new Error("DATABASE_URL is not a valid PostgreSQL URI.");
  }

  if (parsedUrl.protocol !== "postgres:" && parsedUrl.protocol !== "postgresql:") {
    throw new Error("DATABASE_URL must use the postgres:// or postgresql:// scheme.");
  }

  const host = parsedUrl.hostname.replace(/^\[(.+)\]$/, "$1");
  if (!host) {
    throw new Error("DATABASE_URL must include a database hostname.");
  }

  const port = parsedUrl.port ? Number(parsedUrl.port) : 5432;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("DATABASE_URL contains an invalid port.");
  }

  const database = decodeURIComponent(parsedUrl.pathname.replace(/^\//, "")) || "postgres";
  const user = decodeURIComponent(parsedUrl.username) || undefined;
  const password = decodeURIComponent(parsedUrl.password) || undefined;
  const sslmode = (parsedUrl.searchParams.get("sslmode") || "").trim().toLowerCase();
  const applicationName = parsedUrl.searchParams.get("application_name") || undefined;

  const isLocalHost =
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host.endsWith(".local");

  const customCa = process.env.DATABASE_CA_CERT
    ? process.env.DATABASE_CA_CERT.replace(/\\n/g, "\n")
    : undefined;

  let ssl;
  if (sslmode === "disable") {
    ssl = false;
  } else if (customCa) {
    ssl = { rejectUnauthorized: true, ca: customCa };
  } else if (sslmode === "verify-full") {
    ssl = { rejectUnauthorized: true };
  } else if (sslmode === "verify-ca") {
    ssl = {
      rejectUnauthorized: true,
      checkServerIdentity: () => undefined,
    };
  } else if (
    sslmode === "require" ||
    sslmode === "prefer" ||
    sslmode === "no-verify" ||
    !isLocalHost
  ) {
    // Encrypt transit to hosted PostgreSQL (e.g. Supabase pooler/direct) without
    // requiring custom CA installation unless DATABASE_CA_CERT / verify-full is set.
    ssl = { rejectUnauthorized: false };
  } else {
    ssl = false;
  }

  return {
    host,
    port,
    database,
    user,
    password,
    ssl,
    application_name: applicationName,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  };
}

function getConfigFingerprint() {
  const rawUrl = (process.env.DATABASE_URL || "").trim();
  const ca = process.env.DATABASE_CA_CERT || "";
  return crypto.createHash("sha256").update(`${rawUrl}\n${ca}`).digest("hex");
}

/**
 * Returns the singleton server-side pg.Pool, preserving one pool across Next.js
 * hot reloads while rotating safely if DATABASE_URL changes.
 *
 * @returns {import("pg").Pool}
 */
export function getPool() {
  const fingerprint = getConfigFingerprint();
  const existing = globalThis[POOL_STATE_KEY];

  if (existing && existing.fingerprint === fingerprint) {
    return existing.pool;
  }

  if (existing?.pool) {
    existing.pool.end().catch(() => {});
  }

  const pool = new Pool(buildPgConfig());
  pool.on("error", (err) => {
    console.error("[db] Unexpected PostgreSQL pool error:", err?.code || "UNKNOWN");
  });

  globalThis[POOL_STATE_KEY] = { pool, fingerprint };
  return pool;
}

/**
 * Executes a parameterized SQL query against the shared server pool.
 *
 * @param {string} text
 * @param {unknown[]} [params]
 * @returns {Promise<import("pg").QueryResult>}
 */
export async function query(text, params = []) {
  return getPool().query(text, params);
}

/**
 * Executes a callback inside an explicit PostgreSQL transaction.
 * Rolls back automatically on any error and always releases the client.
 *
 * @template T
 * @param {(client: import("pg").PoolClient) => Promise<T>} fn
 * @returns {Promise<T>}
 */
export async function withTransaction(fn) {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Preserve the original error if rollback fails on a broken connection.
    }
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Closes the cached pool cleanly (for CLI scripts or tests).
 *
 * @returns {Promise<void>}
 */
export async function closePool() {
  const existing = globalThis[POOL_STATE_KEY];
  if (existing?.pool) {
    delete globalThis[POOL_STATE_KEY];
    await existing.pool.end();
  }
}
