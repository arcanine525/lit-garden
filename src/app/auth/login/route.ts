import { NextRequest, NextResponse } from 'next/server';
import { allowedForm, loginForm, signedIn } from '../../../server/auth/forms';
import { appOrigin } from '../../../server/auth/origin';
import { startPasswordChange, verifyLogin } from '../../../server/auth/password-login';
import { attemptTtl, flowCookie, revokeLoginCookies, sessionCookie, setAuthCookie } from '../../../server/auth/session';

export function GET(request: NextRequest) {
  return loginForm(request.nextUrl.searchParams.get('action') === 'password');
}

export async function POST(request: NextRequest) {
  const change = request.nextUrl.searchParams.get('action') === 'password';
  if (!allowedForm(request)) return loginForm(change,'Yêu cầu không hợp lệ.',403);
  try {
    const form = await request.formData();
    const account = await verifyLogin(String(form.get('username') ?? '').trim().toLowerCase(), String(form.get('password') ?? ''));
    if (!account) return loginForm(change,'Tên đăng nhập hoặc mật khẩu chưa đúng. Nếu đã thử nhiều lần, hãy chờ 5 phút.',401);
    await revokeLoginCookies(request.cookies.get(sessionCookie)?.value, request.cookies.get(flowCookie)?.value);
    if (!change && !account.temporary) return await signedIn(account);
    const token = await startPasswordChange(account.id,account.auth_epoch);
    const result = NextResponse.redirect(new URL('/auth/password',appOrigin()),303);
    setAuthCookie(result,sessionCookie,'',0);
    setAuthCookie(result,flowCookie,token,attemptTtl);
    return result;
  } catch (error) {
    const code = error instanceof Error && 'code' in error ? String(error.code) : '';
    const reason = /^[A-Z0-9_]{4,32}$/.test(code) ? code :
      error instanceof Error && /timeout/i.test(error.message) ? 'TIMEOUT' : 'UNAVAILABLE';
    console.error('auth_login_failed', reason);
    return loginForm(change,'Chưa kết nối được dịch vụ đăng nhập. Vui lòng thử lại.',503);
  }
}
