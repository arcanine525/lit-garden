import { NextRequest, NextResponse } from 'next/server';
import { appOrigin } from '../../../server/auth/origin';
import { flowCookie, revokeLoginCookies, sessionCookie, setAuthCookie } from '../../../server/auth/session';

export async function POST(request: NextRequest) {
  const origin = appOrigin();
  if (request.headers.get('origin') !== origin) {
    return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
  }
  try {
    await revokeLoginCookies(request.cookies.get(sessionCookie)?.value, request.cookies.get(flowCookie)?.value);
  } catch {
    return NextResponse.json({ error: 'UNAVAILABLE' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
  const response = NextResponse.redirect(new URL('/', origin), 303);
  setAuthCookie(response, flowCookie, '', 0);
  setAuthCookie(response, sessionCookie, '', 0);
  return response;
}
