import type { PoolConfig } from 'pg';

function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing server setting: ${name}`);
  return value;
}

export function runtimeConnectionUrl(env: NodeJS.ProcessEnv) {
  const direct = env.DATABASE_URL;
  if (env.VERCEL === '1' && direct && new URL(direct).hostname === 'db.prisma.io') return direct;
  return env.DATABASE_URL_POOLED || direct;
}

export function connectionConfig(connectionString?: string, database?: string): PoolConfig {
  if (connectionString) {
    let url: URL;
    try { url = new URL(connectionString); }
    catch { throw new Error('Invalid PostgreSQL connection URL'); }
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname) {
      throw new Error('Expected a PostgreSQL connection URL');
    }
    if (database) url.pathname = '/' + encodeURIComponent(database);
    if (['db.prisma.io', 'pooled.db.prisma.io'].includes(url.hostname)) {
      url.searchParams.set('sslmode', 'verify-full');
    }
    return { connectionString: url.href };
  }
  const port = Number(required('APP_DB_PORT'));
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid APP_DB_PORT');
  return {
    host: required('APP_DB_HOST'), port, database: database ?? required('APP_DB_NAME'),
    user: required('APP_DB_USER'), password: required('APP_DB_PASSWORD')
  };
}
