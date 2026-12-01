import { randomBytes, randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { provisionIdentity } from '../../infra/auth/bootstrap.mjs';
import { migrationPool } from '../../infra/db/migrate.mjs';
import { enter, key, origin, setPassword } from './auth-fixture.mjs';

const call = (page, data) => page.request.post('/api/admin/accounts', {
  data, headers: { Origin: origin }
});

test('T09 provisions accounts, revokes a reset session, and suspends and restores teacher access', async ({ browser }) => {
  test.setTimeout(70_000);
  const db = migrationPool();
  const identities = [];
  const browsers = [];
  const usernames = [];

  async function seed(role) {
    const username = `iam_${randomBytes(6).toString('hex')}`;
    usernames.push(username);
    const password = key();
    const identity = await provisionIdentity(db, { username, name: `Vai trò ${role}`, role, password });
    identities.push(identity);
    const context = await browser.newContext({ baseURL: origin });
    browsers.push(context);
    const page = await context.newPage();
    await enter(page, username, password);
    await setPassword(page, key());
    await expect.poll(async () => (await page.request.get('/api/me')).status()).toBe(200);
    return { page, identity, username };
  }

  try {
    const operator = await seed('admin');
    const teacherA = await seed('teacher');
    const teacherB = await seed('teacher');
    const student = await seed('student');

    expect((await teacherA.page.request.get('/api/admin/accounts')).status()).toBe(403);
    expect((await call(teacherB.page, {
      kind: 'reset_student', userId: student.identity.id, key: randomUUID(), identityVerified: true
    })).status()).toBe(403);
    await db.query(`INSERT INTO garden.drive_connections(teacher_id,google_subject,parent_folder_id,app_folder_id,
      refresh_token_ciphertext,token_key_id,granted_scopes,state)
      VALUES($1,'fixture-google','fixture-parent','fixture-folder','\\x00','fixture',ARRAY['drive.file'],'reconnect_required')`,
      [teacherA.identity.id]);

    for (const [path, present, absent] of [
      ['/admin/accounts', teacherA.username, student.username],
      ['/admin/accounts?role=student', student.username, teacherA.username]
    ]) {
      const response = await operator.page.request.get(path);
      expect(response.status()).toBe(200);
      const html = await response.text();
      expect(html.includes(present), 'first response includes the selected directory').toBe(true);
      expect(html.includes(absent), 'other directory stays out of the response').toBe(false);
    }

    // Hold only the directory read past the app's DB timeout. Authentication still works.
    const lock = await db.connect();
    try {
      await lock.query('BEGIN');
      await lock.query('LOCK TABLE garden.drive_connections IN ACCESS EXCLUSIVE MODE');
      await operator.page.goto('/admin/accounts');
      const teachers = operator.page.getByRole('region', { name: 'Giáo viên', exact: true });
      await expect(teachers.getByRole('alert')).toHaveText('Chưa tải được danh sách tài khoản.', { timeout: 15_000 });
    } finally {
      await lock.query('ROLLBACK');
      lock.release();
    }
    await expect(operator.page.getByRole('heading', { name: 'Giáo viên', exact:true })).toBeVisible();
    await operator.page.getByRole('button', { name: 'Thử lại' }).click();
    await expect(operator.page.getByText(teacherA.username, { exact: false })).toBeVisible();
    const directory = await (await operator.page.request.get('/api/admin/accounts')).json();
    const entry = directory.accounts.find(account => account.id === teacherA.identity.id);
    expect(entry.drive_state).toBe('reconnect_required');
    expect(Object.keys(entry).sort()).toEqual([
      'display_name', 'drive_checked_at', 'drive_state', 'id', 'pending_identity_operation_id', 'role', 'status', 'username'
    ]);

    const username = `issued.${randomBytes(5).toString('hex')}`;
    usernames.push(username);
    const page = operator.page;
    await page.getByText('Cấp tài khoản giáo viên', { exact: true }).click();
    const usernameField = page.getByRole('textbox', { name: 'Tên đăng nhập giáo viên' });
    const submit = page.getByRole('button', { name: 'Cấp tài khoản', exact: true });
    await expect(usernameField).toHaveAccessibleDescription(/3–30.*a–z.*0–9.*teacher\.demo/);
    const desktop = page.viewportSize();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByLabel('Họ tên giáo viên').fill('Hi');
    await usernameField.fill('teacher-demo');
    await submit.click();
    await expect(usernameField).toBeFocused();
    await expect(usernameField).toHaveJSProperty('validationMessage', 'Hãy thay dấu gạch ngang (-) bằng dấu chấm (.).');
    await usernameField.fill('ab');
    await submit.click();
    await expect(usernameField).toHaveJSProperty('validationMessage', 'Dùng 3–30 ký tự gồm chữ thường a–z, số 0–9, dấu chấm (.) hoặc dấu gạch dưới (_).');
    await usernameField.fill('teacher_demo');
    expect(await usernameField.evaluate(field => field.validity.valid)).toBe(true);
    await page.setViewportSize(desktop);
    await usernameField.fill(username);
    await expect(usernameField).toHaveJSProperty('validationMessage', '');
    const createSent = page.waitForResponse(response => response.url() === origin + '/api/admin/accounts' &&
      response.request().method() === 'POST');
    await submit.click();
    const created = await createSent;
    const create = created.request().postDataJSON();
    expect(create).toMatchObject({ kind: 'create_teacher', username, name: 'Hi' });
    expect(created.status()).toBe(200);
    expect(created.headers()['cache-control']).toBe('no-store');
    const issued = await created.json();
    expect(issued.operation.state).toBe('committed');
    expect(typeof issued.temporaryPassword).toBe('string');
    await expect(page.getByRole('listitem').filter({ hasText: username })).toContainText('Hi');
    const credential = page.getByRole('region', { name: 'Mật khẩu tạm' });
    await expect(credential).toBeVisible();
    await credential.getByRole('button', { name: 'Đã lưu' }).click();
    await expect(credential).toBeHidden();
    const temporary = async id => (await db.query('SELECT temporary FROM garden.local_credentials WHERE user_id=$1',[id])).rows[0].temporary;
    expect(await temporary(issued.operation.accountId)).toBe(true);
    const repeated = await (await call(operator.page, create)).json();
    expect(repeated.operation.id).toBe(issued.operation.id);
    expect(repeated).not.toHaveProperty('temporaryPassword');

    const directoryReads = [];
    page.on('request', request => {
      if (request.method() === 'GET' && new URL(request.url()).pathname === '/api/admin/accounts') {
        directoryReads.push(request.url());
      }
    });
    const reset = { kind: 'reset_student', userId: student.identity.id, key: randomUUID() };
    expect((await call(operator.page, reset)).status()).toBe(422);
    await operator.page.getByRole('link', { name:'Học sinh', exact:true }).click();
    await expect(page.getByRole('listitem').filter({ hasText:student.username })).toBeVisible();
    await page.getByRole('link', { name:'Quản lý tài khoản' }).click();
    await expect(page.getByRole('listitem').filter({ hasText:username })).toBeVisible();
    await expect(credential).toBeHidden();
    await page.getByRole('link', { name:'Học sinh', exact:true }).click();
    const search = operator.page.getByRole('searchbox', { name:'Tên hoặc tên đăng nhập' });
    await search.fill('khong-co-tai-khoan-nay');
    await search.press('Enter');
    await expect(page.getByRole('status')).toHaveText('Không tìm thấy tài khoản phù hợp.');
    await page.getByRole('button', { name: 'Xóa bộ lọc' }).click();
    await expect(search).toHaveValue('');
    await search.fill(student.username);
    await search.press('Enter');
    await expect(operator.page.getByRole('heading',{ name:'Tài khoản đã tìm thấy' })).toBeFocused();
    const studentRow = operator.page.getByRole('listitem').filter({ hasText:student.username });
    const resetButton = studentRow.getByRole('button',{ name:'Đặt lại mật khẩu' });
    const resetDialog = operator.page.getByRole('dialog',{ name:/Đặt lại mật khẩu của/ });
    await resetButton.focus();
    await resetButton.press('Enter');
    await expect(resetDialog.getByRole('button',{ name:'Quay lại',exact:true })).toBeFocused();
    const confirmReset = resetDialog.getByRole('button',{ name:'Xác nhận đặt lại',exact:true });
    await expect(confirmReset).toBeDisabled();
    await resetDialog.getByRole('checkbox').check();
    await operator.page.keyboard.press('Escape');
    await expect(resetDialog).not.toBeVisible();
    await expect(resetButton).toBeFocused();
    expect((await student.page.request.get('/api/me')).status()).toBe(200);
    await resetButton.press('Enter');
    await expect(confirmReset).toBeDisabled();
    await resetDialog.getByRole('checkbox').check();
    const resetSent = operator.page.waitForResponse(response => response.url() === origin + '/api/admin/accounts' &&
      response.request().method() === 'POST' && response.request().postDataJSON()?.kind === 'reset_student',{ timeout:14_000 });
    await confirmReset.press('Enter');
    const resetResponse = await resetSent;
    expect(resetResponse.status()).toBe(200);
    const resetResult = await resetResponse.json();
    await expect(resetDialog).not.toBeVisible();
    await expect(resetButton).toBeFocused();
    await expect(credential).toBeVisible();
    await page.getByRole('link', { name:'Quản lý tài khoản' }).click();
    await expect(page.getByRole('heading', { name:'Giáo viên', exact:true })).toBeVisible();
    await page.getByRole('link', { name:'Học sinh', exact:true }).click();
    await expect(page.getByRole('searchbox')).toBeVisible();
    await expect(credential).toBeHidden();
    expect(directoryReads, 'tab changes render without a second directory fetch').toEqual([]);
    expect((await student.page.request.get('/api/me')).status()).toBe(401);
    expect(await temporary(student.identity.id)).toBe(true);
    const studentContext = await browser.newContext({ baseURL: origin });
    browsers.push(studentContext);
    const freshStudent = await studentContext.newPage();
    await enter(freshStudent, student.username, resetResult.temporaryPassword);
    await setPassword(freshStudent, key());
    await expect.poll(async () => (await freshStudent.request.get('/api/me')).status()).toBe(200);

    const suspended = await call(operator.page, { kind:'suspend_teacher',userId:teacherA.identity.id,key:randomUUID() });
    expect(suspended.status()).toBe(200);
    const toggle = await suspended.json();
    expect(toggle.operation.state).toBe('committed');
    expect((await teacherA.page.request.get('/api/me')).status()).toBe(401);
    expect((await teacherB.page.request.get('/api/me')).status()).toBe(200);

    const restored = await call(operator.page, { kind: 'resume_teacher', userId: teacherA.identity.id, key: randomUUID() });
    expect(restored.status()).toBe(200);
    expect((await db.query('SELECT status FROM garden.users WHERE id=$1',[teacherA.identity.id])).rows[0].status).toBe('active');
    expect((await teacherA.page.request.get('/api/me')).status()).toBe(401);
    const checks = await db.query(`
      SELECT action_code,outcome,actor_id,target_id,occurred_at
      FROM garden.audit_events WHERE identity_operation_id=ANY($1) ORDER BY id
    `, [[issued.operation.id, resetResult.operation.id, toggle.operation.id]]);
    expect(checks.rows.map(row => [row.action_code, row.outcome])).toEqual([
      ['PROVISION', 'requested'], ['PROVISION', 'success'],
      ['RESET', 'requested'], ['RESET', 'success'],
      ['SUSPEND', 'requested'], ['SUSPEND', 'success']
    ]);
    expect(checks.rows.every(row => row.actor_id === operator.identity.id && row.target_id && row.occurred_at)).toBe(true);

    const metadata = await db.query(`
      SELECT (SELECT jsonb_agg(to_jsonb(operation)) FROM garden.identity_operations operation WHERE actor_id=$1) AS operations,
        (SELECT jsonb_agg(to_jsonb(event)) FROM garden.audit_events event WHERE actor_id=$1) AS audit
    `, [operator.identity.id]);
    const serialized = JSON.stringify(metadata.rows);
    expect(serialized).not.toContain(issued.temporaryPassword);
    expect(serialized).not.toContain(resetResult.temporaryPassword);

    await db.query("UPDATE garden.app_sessions SET authenticated_at=now()-interval '10 minutes' WHERE user_id=$1",
      [operator.identity.id]);
    expect((await operator.page.request.get('/api/admin/accounts')).status()).toBe(200);
    const staleAuth = await call(operator.page, { kind: 'suspend_teacher', userId: teacherA.identity.id, key: randomUUID() });
    expect(staleAuth.status()).toBe(403);
    expect(await staleAuth.json()).toEqual({ error: 'REAUTH_REQUIRED' });
  } finally {
    try {
      for (const context of browsers) await context.close();
      const { rows } = await db.query('SELECT id,username FROM garden.users WHERE username=ANY($1)', [usernames]);
      const ids = [...new Set(rows.map(row => row.id).concat(identities.map(identity => identity.id)))];
      await db.query('DELETE FROM garden.audit_events WHERE actor_id=ANY($1) OR target_id=ANY($1)', [ids]);
      await db.query('DELETE FROM garden.identity_operations WHERE actor_id=ANY($1) OR target_user_id=ANY($1)', [ids]);
      await db.query('DELETE FROM garden.drive_connections WHERE teacher_id=ANY($1)', [ids]);
      await db.query('DELETE FROM garden.students WHERE id=ANY($1)', [ids]);
      await db.query('DELETE FROM garden.teachers WHERE id=ANY($1)', [ids]);
      await db.query('DELETE FROM garden.users WHERE id=ANY($1)', [ids]);
    } finally {
      await db.end();
    }
  }
});
