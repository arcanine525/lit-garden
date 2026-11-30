import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import type { PoolClient } from 'pg';

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 32, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (error, key) => error ? reject(error) : resolve(key));
  });
}

export async function hashPassword(password: string) {
  if (typeof password !== 'string' || password.length < 12 || password.length > 256) throw new Error('Password must be 12 to 256 characters');
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return ['s1', salt.toString('hex'), key.toString('hex')].join(':');
}

export async function matchesPassword(password: string, verifier: string) {
  const parts = /^s1:([a-f0-9]{32}):([a-f0-9]{64})$/.exec(verifier);
  if (!parts) return false;
  const key = await derive(password, Buffer.from(parts[1], 'hex'));
  return timingSafeEqual(key, Buffer.from(parts[2], 'hex'));
}

export async function issueTemporaryPassword(db: PoolClient, userId: string) {
  const password = randomBytes(18).toString('base64url');
  await db.query(`
    INSERT INTO garden.local_credentials(user_id,verifier) VALUES ($1,$2)
    ON CONFLICT (user_id) DO UPDATE SET verifier=excluded.verifier, temporary=true, attempts=0, window_end=now()
  `, [userId, await hashPassword(password)]);
  return password;
}
