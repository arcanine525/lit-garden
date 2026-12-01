import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import { database } from '../db';
import { issueTemporaryPassword } from '../../../infra/auth/password';
import { fenceStudentWrites } from '../student-drafts/policy';
import { fenceReplyWrites, fenceReviewWrites } from '../reviews/policy';

export const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const kindToAudit = {
  create_teacher: 'PROVISION', suspend_teacher: 'SUSPEND',
  resume_teacher: 'RESUME', reset_student: 'RESET'
} as const;
type Kind = keyof typeof kindToAudit;
type State = 'reserved' | 'unknown' | 'needs_admin' | 'committed';
type Operation = { id: string; kind: Kind; state: State; target_user_id: string; request_digest: string };
type Person = { id: string; username: string; display_name: string; status: string; role: string };
export type Mutation =
  | { kind: 'create_teacher'; key: string; username: string; name: string }
  | { kind: 'suspend_teacher' | 'resume_teacher'; key: string; userId: string }
  | { kind: 'reset_student'; key: string; userId: string; identityVerified: true };

export class IdentityError extends Error {
  constructor(public readonly status: number, public readonly code: string) { super(code); }
}

async function audit(connection: PoolClient, actor: string, operation: Operation, outcome: string) {
  await connection.query(`
    INSERT INTO garden.audit_events(actor_id,action_code,target_kind,target_id,identity_operation_id,outcome)
    VALUES ($1,$2,'user',$3,$4,$5)
  `, [actor, kindToAudit[operation.kind], operation.target_user_id, operation.id, outcome]);
}

async function tx<Output>(run: (connection: PoolClient) => Promise<Output>) {
  const connection = await database().connect();
  try {
    await connection.query('BEGIN');
    const result = await run(connection);
    await connection.query('COMMIT');
    return result;
  } catch (error) {
    await connection.query('ROLLBACK');
    if ((error as { code?: string }).code === '23505') throw new IdentityError(409, 'ALREADY_EXISTS_OR_PENDING');
    throw error;
  } finally {
    connection.release();
  }
}

export type DirectoryAccount = {
  id: string; username: string; display_name: string; role: 'teacher' | 'student';
  status: 'active' | 'suspended' | 'provisioning';
  drive_checked_at: Date | null;
  pending_identity_operation_id: string | null;
  drive_state: 'ready' | 'reconnect_required' | 'unavailable' | null;
};

export async function accountDirectory(role?: DirectoryAccount['role']) {
  const { rows } = await database().query<DirectoryAccount>(`
    SELECT users.id, users.username, users.display_name, users.role, users.status,
      drive.state AS drive_state, drive.checked_at AS drive_checked_at,
      pending.id AS pending_identity_operation_id
    FROM garden.users LEFT JOIN garden.drive_connections AS drive ON drive.teacher_id=users.id
    LEFT JOIN garden.identity_operations AS pending ON pending.target_user_id=users.id
      AND pending.kind IN ('suspend_teacher','resume_teacher') AND pending.state IN ('reserved','unknown')
    WHERE users.role = ANY($1::text[]) ORDER BY users.role,users.username
  `, [role ? [role] : ['teacher','student']]);
  return rows;
}

export async function changeIdentity(actor: string, input: Mutation) {
  const fingerprint = createHash('sha256').update(JSON.stringify(input)).digest('hex');
  return tx(async connection => {
    const owner = await connection.query("SELECT id FROM garden.users WHERE id=$1 AND role='admin' AND status='active' FOR UPDATE", [actor]);
    if (!owner.rowCount) throw new IdentityError(403, 'FORBIDDEN');
    const replay = await connection.query<Operation>(`
      SELECT id,kind,state,target_user_id,request_digest FROM garden.identity_operations
      WHERE actor_id=$1 AND idempotency_key=$2
    `, [actor, input.key]);
    if (replay.rows[0]) {
      if (replay.rows[0].request_digest !== fingerprint) throw new IdentityError(409, 'REQUEST_CHANGED');
      return { operation: publicOperation(replay.rows[0]) };
    }

    let target: string;
    if (input.kind === 'create_teacher') {
      const created = await connection.query<{ id: string }>(`
        INSERT INTO garden.users(username,display_name,role) VALUES($1,$2,'teacher') RETURNING id
      `, [input.username, input.name]);
      target = created.rows[0].id;
      await connection.query('INSERT INTO garden.teachers(id) VALUES ($1)', [target]);
    } else {
      target = input.userId;
      const { rows } = await connection.query<Person>(`
        SELECT id,role,status FROM garden.users WHERE id=$1 FOR UPDATE
      `, [target]);
      const account = rows[0];
      const role = input.kind === 'reset_student' ? 'student' : 'teacher';
      if (!account || account.role !== role || account.status === 'provisioning') throw new IdentityError(404, 'ACCOUNT_NOT_FOUND');
      if (input.kind === 'resume_teacher' && account.status !== 'suspended') throw new IdentityError(409, 'ACCOUNT_NOT_SUSPENDED');
      await connection.query('UPDATE garden.users SET status=$2, auth_epoch=auth_epoch+1 WHERE id=$1',
        [target, input.kind === 'suspend_teacher' ? 'suspended' : 'active']);
      await connection.query('DELETE FROM garden.app_sessions WHERE user_id=$1', [target]);
      if (input.kind === 'suspend_teacher') {
        await fenceStudentWrites(connection,{ teacher:target });
        await fenceReviewWrites(connection,target);
      }
      if (input.kind === 'reset_student') {
        await fenceStudentWrites(connection,{ student:target });
        await fenceReplyWrites(connection,{ student:target });
      }
    }
    const { rows } = await connection.query<Operation>(`
      INSERT INTO garden.identity_operations(actor_id,target_user_id,kind,idempotency_key,request_digest)
      VALUES ($1,$2,$3,$4,$5) RETURNING id,kind,state,target_user_id,request_digest
    `, [actor, target, input.kind, input.key, fingerprint]);
    await audit(connection, actor, rows[0], 'requested');
    const temporaryPassword = input.kind === 'create_teacher' || input.kind === 'reset_student'
      ? await issueTemporaryPassword(connection, target) : undefined;
    await connection.query("UPDATE garden.identity_operations SET state='committed' WHERE id=$1", [rows[0].id]);
    await audit(connection, actor, rows[0], 'success');
    return { operation: publicOperation({ ...rows[0], state: 'committed' }), temporaryPassword };
  });
}

function publicOperation(operation: Operation) {
  return { id: operation.id, kind: operation.kind, state: operation.state, accountId: operation.target_user_id };
}

// Finish a previously interrupted teacher toggle from the legacy identity provider.
export async function reconcileIdentity(actor: string, id: string) {
  return tx(async connection => {
    const { rows: [op] } = await connection.query<Operation>(
      'SELECT id,kind,state,target_user_id,request_digest FROM garden.identity_operations WHERE id=$1 FOR UPDATE', [id]);
    if (!op) throw new IdentityError(404, 'OP_NOT_FOUND');
    if (!['suspend_teacher','resume_teacher'].includes(op.kind)) throw new IdentityError(409, 'REQUIRES_OPERATOR');
    if (op.state === 'committed') return { operation: publicOperation(op) };
    if (!['unknown','reserved'].includes(op.state)) throw new IdentityError(409, 'REQUIRES_OPERATOR');
    await connection.query("UPDATE garden.users SET status=$2,auth_epoch=auth_epoch+1 WHERE id=$1",
      [op.target_user_id, op.kind === 'suspend_teacher' ? 'suspended' : 'active']);
    await connection.query('DELETE FROM garden.app_sessions WHERE user_id=$1', [op.target_user_id]);
    await connection.query("UPDATE garden.identity_operations SET state='committed' WHERE id=$1", [id]);
    await audit(connection, actor, op, 'success');
    return { operation: publicOperation({ ...op, state: 'committed' }) };
  });
}
