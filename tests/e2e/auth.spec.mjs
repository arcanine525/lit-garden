import { test, expect } from '@playwright/test';
import { enter, fixture, key, origin, sessionHash, setPassword } from './auth-fixture.mjs';

test('T08 student without email changes temporary password before the API creates a session', async ({ page, context }) => {
  await fixture(async ({ username, password, identity, db }) => {
    expect((await db.query('SELECT temporary FROM garden.local_credentials WHERE user_id=$1',[identity.id])).rows)
      .toEqual([{ temporary:true }]);
    expect((await page.request.get('/api/me')).status()).toBe(401);
    await enter(page, username, password);
    const permanent = key();
    await setPassword(page, permanent);
    await expect(page.getByText('Người thử nghiệm · Học sinh')).toBeVisible();
    const me = await page.request.get('/api/me');
    expect(me.status()).toBe(200);
    expect(await me.json()).toEqual({
      user: { id: identity.id, username, display_name: 'Người thử nghiệm', role: 'student' }
    });

    const cookie = (await context.cookies(origin)).find(item => item.name === 'garden_session');
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Lax' });
    const rejected = await page.request.post('/auth/logout', { headers: { Origin: 'https://example.invalid' }, maxRedirects: 0 });
    expect(rejected.status()).toBe(403);
    expect((await page.request.get('/api/me')).status()).toBe(200);

    await page.getByRole('button', { name: 'Đăng xuất' }).click();
    await expect(page.getByRole('heading', { name: 'Vào khu vườn của mình' })).toBeVisible();
    expect((await page.request.get('/api/me', { headers: { Cookie: `garden_session=${cookie.value}` } })).status()).toBe(401);
    const stored = await db.query('SELECT count(*) FROM garden.app_sessions WHERE handle_digest=$1', [sessionHash(cookie.value)]);
    expect(stored.rows[0].count).toBe('0');
  }, 'student');
});

test('An authenticated teacher can change their password from the account bar', async ({ page }) => {
  await fixture(async ({ username,password }) => {
    await enter(page,username,password);
    const permanent = key();
    await setPassword(page,permanent);
    await page.getByRole('link',{ name:'Đổi mật khẩu',exact:true }).click();
    await page.getByLabel('Tên đăng nhập').fill(username);
    await page.getByLabel('Mật khẩu',{ exact:true }).fill(permanent);
    await page.getByRole('button',{ name:'Đăng nhập',exact:true }).click();
    await expect(page.getByRole('heading',{ name:'Đổi mật khẩu',exact:true })).toBeVisible();
    const replacement = key();
    await page.getByLabel('Mật khẩu mới',{ exact:true }).fill(replacement);
    await page.getByLabel('Nhập lại mật khẩu mới').fill(replacement);
    await page.getByRole('button',{ name:'Đổi mật khẩu',exact:true }).click();
    await expect(page.getByRole('button',{ name:'Đăng xuất' })).toBeVisible();
    expect((await page.request.get('/api/me')).status()).toBe(200);
  },'teacher');
});

test('T08 creates the admin from the operator secret and rejects expired teacher sessions', async ({ page, context }) => {
  await fixture(async ({ username, password, db }) => {
    const linked = await db.query(`SELECT role,status FROM garden.users u
      JOIN garden.local_credentials c ON c.user_id=u.id WHERE username=$1`, [process.env.APP_BOOTSTRAP_USER]);
    expect(linked.rows).toEqual([{ role: 'admin', status: 'active' }]);
    await enter(page, username, password);
    await setPassword(page, key());
    await expect(page.getByText('Người thử nghiệm · Giáo viên')).toBeVisible();
    const me = await page.request.get('/api/me');
    expect((await me.json()).user.role).toBe('teacher');
    const cookie = (await context.cookies(origin)).find(item => item.name === 'garden_session');
    const expired = await db.query("UPDATE garden.app_sessions SET expires_at=now()-interval '1 second' WHERE handle_digest=$1",
      [sessionHash(cookie.value)]);
    expect(expired.rowCount).toBe(1);
    expect((await page.request.get('/api/me')).status()).toBe(401);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Vào khu vườn của mình' })).toBeVisible();
  }, 'teacher');
});

test('T08 an administrator receives the admin role from their PostgreSQL account', async ({ page }) => {
  await fixture(async ({ username, password }) => {
    await enter(page, username, password);
    await setPassword(page, key());
    await expect(page.getByText('Người thử nghiệm · Quản trị viên')).toBeVisible();
    const me = await page.request.get('/api/me');
    expect(me.status()).toBe(200);
    expect((await me.json()).user.role).toBe('admin');
  }, 'admin');
});

test('Login rejects cross-origin posts, throttles wrong passwords and rejects a replayed password change', async ({ page,context }) => {
  await fixture(async ({ username,password,identity,db }) => {
    const form = { username,password };
    expect((await page.request.post('/auth/login',{ form, headers:{ Origin:'https://example.invalid' } })).status()).toBe(403);
    for (let i=0; i<10; i++) {
      expect((await page.request.post('/auth/login',{ form:{ username,password:'invalid' }, headers:{ Origin:origin } })).status()).toBe(401);
    }
    expect((await page.request.post('/auth/login',{ form, headers:{ Origin:origin } })).status()).toBe(401);
    await db.query("UPDATE garden.local_credentials SET window_end=now() WHERE user_id=$1",[identity.id]);
    await enter(page,username,password);
    const firstChallenge = (await context.cookies(origin)).find(cookie => cookie.name === 'garden_password_change');
    await page.request.post('/auth/logout',{ headers:{ Origin:origin },maxRedirects:0 });
    const changed = key();
    expect((await page.request.post('/auth/password',{ form:{ 'password-new':changed,'password-confirm':changed },
      headers:{ Origin:origin,Cookie:`garden_password_change=${firstChallenge.value}` } })).status()).toBe(401);
    await enter(page,username,password);
    const challenge = (await context.cookies(origin)).find(cookie => cookie.name === 'garden_password_change');
    const replacement = key();
    await setPassword(page,replacement);
    await expect.poll(async () => (await page.request.get('/api/me')).status()).toBe(200);
    expect((await page.request.post('/auth/password',{ form:{ 'password-new':replacement,'password-confirm':replacement },
      headers:{ Origin:origin,Cookie:`garden_password_change=${challenge.value}` } })).status()).toBe(401);
    expect((await page.request.post('/auth/login',{ form, headers:{ Origin:origin } })).status()).toBe(401);
  },'student');
});
