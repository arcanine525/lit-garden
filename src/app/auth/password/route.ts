import { NextRequest, NextResponse } from 'next/server';
import { allowedForm, loginForm, passwordForm, signedIn } from '../../../server/auth/forms';
import { appOrigin } from '../../../server/auth/origin';
import { finishPasswordChange } from '../../../server/auth/password-login';
import { flowCookie } from '../../../server/auth/session';

export function GET(request: NextRequest) {
  return request.cookies.has(flowCookie) ? passwordForm() : NextResponse.redirect(new URL('/auth/login',appOrigin()));
}

export async function POST(request: NextRequest) {
  if (!allowedForm(request)) return passwordForm('Yêu cầu không hợp lệ.',403);
  try {
    const form = await request.formData();
    const password = form.get('password-new');
    if (typeof password !== 'string' || password.length < 12 || password.length > 256 || password !== form.get('password-confirm')) {
      return passwordForm('Hai mật khẩu phải khớp và dài từ 12 đến 256 ký tự.',422);
    }
    const user = await finishPasswordChange(request.cookies.get(flowCookie)?.value ?? '',password);
    if (!user) return loginForm(false,'Phiên đổi mật khẩu đã hết hạn. Vui lòng đăng nhập lại.',401);
    if (user === 'same') return passwordForm('Vui lòng chọn mật khẩu khác mật khẩu hiện tại.',422);
    return await signedIn(user);
  } catch {
    return passwordForm('Chưa lưu được mật khẩu. Vui lòng thử lại.',503);
  }
}
