import { pathToFileURL } from 'node:url';
import { migrationPool } from '../db/migrate.mjs';
import { isUsername } from '../../src/shared/username.ts';
import { hashPassword } from './password.ts';

export async function provisionIdentity(db, { username, name, role, password, bootstrap = false, enroll = false }) {
  if (!isUsername(username) || !['admin','teacher','student'].includes(role)) {
    throw new Error('Invalid account');
  }
  const connection = await db.connect();
  try {
    await connection.query('BEGIN');
    if (!enroll) {
      await connection.query(`INSERT INTO garden.users(username, display_name, role) VALUES ($1,$2,$3)
        ${bootstrap ? 'ON CONFLICT (username) DO NOTHING' : ''}`, [username,name,role]);
    }
    const { rows: [user] } = await connection.query(
      'SELECT id,role,status FROM garden.users WHERE username=$1 FOR UPDATE', [username]);
    if (!user || user.role !== role || user.status !== 'active') throw new Error('Active account and role must match');
    const hasCredential = await connection.query('SELECT 1 FROM garden.local_credentials WHERE user_id=$1', [user.id]);
    if (!hasCredential.rowCount) {
      await connection.query('INSERT INTO garden.local_credentials(user_id,verifier) VALUES ($1,$2)',
        [user.id, await hashPassword(password)]);
      await connection.query('UPDATE garden.users SET auth_epoch=auth_epoch+1 WHERE id=$1', [user.id]);
    } else if (enroll) throw new Error('A local password already exists');
    if (role === 'teacher') await connection.query('INSERT INTO garden.teachers(id) VALUES ($1) ON CONFLICT DO NOTHING', [user.id]);
    if (role === 'student') await connection.query('INSERT INTO garden.students(id) VALUES ($1) ON CONFLICT DO NOTHING', [user.id]);
    await connection.query('COMMIT');
    return { id: user.id };
  } catch (error) {
    await connection.query('ROLLBACK');
    throw error;
  } finally {
    connection.release();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const enroll = process.argv[2] === '--enroll-existing';
  const db = migrationPool();
  try {
    await provisionIdentity(db, enroll ? {
      username: process.env.APP_ENROLL_USER, role: process.env.APP_ENROLL_ROLE,
      password: process.env.APP_ENROLL_PASSWORD, enroll
    } : {
      username: process.env.APP_BOOTSTRAP_USER, name: 'Quản trị viên', role: 'admin',
      password: process.env.APP_BOOTSTRAP_PASSWORD, bootstrap: true
    });
    console.log(enroll ? 'Existing account enrolled.' : 'Application administrator ready.');
  } catch (error) {
    console.error('Account setup failed:', error.code ?? error.message);
    process.exitCode = 1;
  } finally {
    await db.end();
  }
}
