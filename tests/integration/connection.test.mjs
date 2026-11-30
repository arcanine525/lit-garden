import assert from 'node:assert/strict';
import test from 'node:test';
import { connectionConfig } from '../../infra/db/connection.ts';

test('Prisma connection URLs retain credentials and options, verify TLS, and honor the fixture database', () => {
  for (const host of ['db.prisma.io','pooled.db.prisma.io']) {
    const url = new URL(`postgresql://fixture:p%40ss@${host}:5432/postgres?sslmode=require&application_name=garden`);
    const config = connectionConfig(url.href, 'scratch garden');
    const target = new URL(config.connectionString);
    assert.equal(target.host, url.host);
    assert.equal(target.username, url.username);
    assert.equal(target.password, url.password);
    assert.equal(target.pathname, '/scratch%20garden');
    assert.equal(target.searchParams.get('application_name'), 'garden');
    assert.equal(target.searchParams.get('sslmode'), 'verify-full');
  }
  const local = 'postgresql://127.0.0.1:5546/lit_garden';
  assert.equal(connectionConfig(local).connectionString, local);
  assert.throws(() => connectionConfig('https://example.invalid'), /PostgreSQL connection URL/);
});
