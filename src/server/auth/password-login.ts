import { createHash, randomBytes } from 'node:crypto';
import { hashPassword, matchesPassword } from '../../../infra/auth/password';
import { isUsername } from '../../shared/username';
import { database } from '../db';
import { attemptTtl } from './session';

const digest = (token: string) => createHash('sha256').update(token).digest('hex');
const dummyVerifier = 's1:' + '0'.repeat(32) + ':' + '0'.repeat(64);

export async function verifyLogin(username: string, password: string) {
  if (!isUsername(username) || !password || password.length > 256) return null;
  // Reserve an attempt before verifying, so parallel requests share the same limit.
  const { rows: [account] } = await database().query<{
    id: string; auth_epoch: string; verifier: string; temporary: boolean
  }>(`
    UPDATE garden.local_credentials c SET
      attempts=CASE WHEN window_end<=now() THEN 1 ELSE attempts+1 END,
      window_end=CASE WHEN window_end<=now() THEN now()+interval '5 minutes' ELSE window_end END
    FROM garden.users u WHERE u.id=c.user_id AND u.username=$1 AND u.status='active'
      AND (c.window_end<=now() OR c.attempts<10)
    RETURNING u.id,u.auth_epoch,c.verifier,c.temporary
  `, [username]);
  const verified = await matchesPassword(password, account?.verifier ?? dummyVerifier);
  if (!account || !verified) return null;
  await database().query('UPDATE garden.local_credentials SET attempts=0 WHERE user_id=$1 AND verifier=$2',
    [account.id, account.verifier]);
  return account;
}

export async function startPasswordChange(id: string, epoch: string) {
  const token = randomBytes(32).toString('base64url');
  await database().query('DELETE FROM garden.password_changes WHERE expires_at<=now()');
  await database().query(`INSERT INTO garden.password_changes(handle_digest,user_id,auth_epoch,expires_at)
    VALUES ($1,$2,$3,now()+$4*interval '1 second')`, [digest(token),id,epoch,attemptTtl]);
  return token;
}

export async function finishPasswordChange(token: string, password: string) {
  if (!/^[\w-]{43}$/.test(token)) return null;
  const db = await database().connect();
  try {
    await db.query('BEGIN');
    const { rows: [user] } = await db.query(`
      SELECT u.id,c.verifier FROM garden.password_changes p
      JOIN garden.users u ON u.id=p.user_id JOIN garden.local_credentials c ON c.user_id=u.id
      WHERE p.handle_digest=$1 AND p.expires_at>now() AND u.status='active' AND p.auth_epoch=u.auth_epoch
      FOR UPDATE OF u
    `, [digest(token)]);
    if (!user || await matchesPassword(password,user.verifier)) {
      await db.query('ROLLBACK');
      return user ? 'same' as const : null;
    }
    await db.query('UPDATE garden.local_credentials SET verifier=$2,temporary=false,attempts=0 WHERE user_id=$1',
      [user.id, await hashPassword(password)]);
    const { rows: [updated] } = await db.query<{ id: string; auth_epoch: string }>(
      'UPDATE garden.users SET auth_epoch=auth_epoch+1 WHERE id=$1 RETURNING id,auth_epoch', [user.id]);
    await db.query('DELETE FROM garden.password_changes WHERE user_id=$1', [user.id]);
    await db.query('DELETE FROM garden.app_sessions WHERE user_id=$1', [user.id]);
    await db.query('COMMIT');
    return updated;
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    db.release();
  }
}
