import { attachDatabasePool } from '@vercel/functions';
import { Pool } from 'pg';
import { connectionConfig, runtimeConnectionUrl } from '../../infra/db/connection';

let pool: Pool | undefined;

export function database(): Pool {
  if (pool) return pool;
  const url = runtimeConnectionUrl(process.env);
  pool = new Pool({
    ...connectionConfig(url),
    connectionTimeoutMillis: 8000,
    // Transaction poolers do not necessarily accept statement_timeout at startup.
    ...(process.env.DATABASE_URL_POOLED || (url && process.env.VERCEL === '1') ? { query_timeout: 10000 } : { statement_timeout: 2500 }),
    ...(process.env.VERCEL === '1' ? { idleTimeoutMillis: 5000 } : {}),
    max: 5
  });
  if (process.env.VERCEL === '1') attachDatabasePool(pool);
  // pg can emit an error when an idle connection dies during a dependency restart.
  pool.on('error', () => process.stderr.write('postgres_idle_connection_closed\n'));
  return pool;
}
