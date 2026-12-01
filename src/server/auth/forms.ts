import { NextResponse } from 'next/server';
import { appOrigin } from './origin';
import { createSession, flowCookie, sessionCookie, setAuthCookie } from './session';

const headers = {
  'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
};

// All text and markup passed to these templates is defined by the application.
function document(title: string, main: string, status: number) {
  return new NextResponse(`<!doctype html><html lang="vi"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} · Vườn Văn</title>
    <link rel="icon" href="/favicon.ico" type="image/x-icon">
    <link rel="stylesheet" href="/auth-assets/garden.css"></head><body>${main}</body></html>`, { status,headers });
}

export function loginForm(change: boolean, error = '', status = 200) {
  return document('Đăng nhập', `<main class="login">
    <div class="art"><img src="/auth-assets/img/book.webp" alt="Khu vườn nhỏ trên trang sách">
      <p>Một khu vườn nhỏ,<br>nhiều trang viết<br>đang chờ.</p></div>
    <div class="login-content"><div class="brand"><span class="flower" aria-hidden="true">✿</span>
      <p class="wordmark">Vườn Văn</p><small>Không gian sáng tạo và kết nối</small></div>
    <h1>Vào khu vườn của mình</h1>${error ? `<p role="alert">${error}</p>` : ''}
    <form action="/auth/login${change ? '?action=password' : ''}" method="post">
      <label for="username">Tên đăng nhập</label><input id="username" name="username" maxlength="30" autocomplete="username" required>
      <label for="password">Mật khẩu</label><input id="password" name="password" type="password" maxlength="256" autocomplete="current-password" required>
      <button type="submit">Đăng nhập</button></form>
    <p class="muted">Học sinh dùng tài khoản do giáo viên cấp.</p>
    <p class="help">Quên mật khẩu? Liên hệ giáo viên phụ trách hoặc quản trị viên để được cấp lại.</p>
    <nav class="auth-links" aria-label="Thông tin về Vườn Văn"><a href="/about">Giới thiệu</a><span aria-hidden="true">·</span><a href="/privacy">Quyền riêng tư</a><span aria-hidden="true">·</span><a href="/terms">Điều khoản</a></nav></div></main>`, status);
}

export function passwordForm(error = '', status = 200) {
  return document('Đổi mật khẩu', `<main class="password-gate"><p class="wordmark">Vườn Văn</p><h1>Đổi mật khẩu</h1>
    <section><h2>Đặt mật khẩu mới</h2><p class="notice">Dùng từ 12 đến 256 ký tự và nhập lại để xác nhận.</p>
    ${error ? `<p role="alert">${error}</p>` : ''}
    <form action="/auth/password" method="post"><label for="password-new">Mật khẩu mới</label>
      <input id="password-new" name="password-new" type="password" minlength="12" maxlength="256" autocomplete="new-password" required>
      <label for="password-confirm">Nhập lại mật khẩu mới</label>
      <input id="password-confirm" name="password-confirm" type="password" minlength="12" maxlength="256" autocomplete="new-password" required>
      <button type="submit">Đổi mật khẩu</button></form></section></main>`, status);
}

export function allowedForm(request: Request) {
  return request.headers.get('origin') === appOrigin()
    && request.headers.get('content-type')?.split(';')[0] === 'application/x-www-form-urlencoded';
}

export async function signedIn(user: { id: string; auth_epoch: string }) {
  const session = await createSession(user.id, user.auth_epoch);
  if (!session) return loginForm(false,'Vui lòng đăng nhập lại.',401);
  const result = NextResponse.redirect(new URL('/',appOrigin()),303);
  setAuthCookie(result,sessionCookie,session.handle,session.maxAge);
  setAuthCookie(result,flowCookie,'',0);
  return result;
}
