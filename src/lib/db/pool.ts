import "server-only";

import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from "pg";

declare global {
  // Reuse a single pool across Next.js hot reloads in development.
  // eslint-disable-next-line no-var
  var __gtechPostgresPool: Pool | undefined;
}

export function getPool(): Pool {
  if (globalThis.__gtechPostgresPool) return globalThis.__gtechPostgresPool;

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is required for Neon PostgreSQL access.");
  }

  const pool = new Pool({
    connectionString,
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    keepAlive: true,
    application_name: "gtech-creative-media",
  });

  // Keep the process alive only for active work; idle clients are discarded
  // by the pool and transient idle-client errors do not crash the web process.
  pool.on("error", () => undefined);
  globalThis.__gtechPostgresPool = pool;
  return pool;
}

export async function query<Row extends QueryResultRow = QueryResultRow>(
  text: string,
  values: readonly unknown[] = [],
): Promise<QueryResult<Row>> {
  return getPool().query<Row>(text, [...values]);
}

export async function withTransaction<T>(
  operation: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await operation(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
