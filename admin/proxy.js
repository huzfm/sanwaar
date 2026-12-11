import { NextResponse } from 'next/server';

/**
 * Optimistic gate for the staff/vendor app: signed-out visitors go to /login.
 * Only the non-secret session hint is checked here; every API call enforces auth, role
 * permissions and ownership, so this is a convenience, not the security boundary.
 */
const PUBLIC = ['/login', '/signup', '/verify-email', '/reset-password'];

export function proxy(request) {
  const { pathname, search } = request.nextUrl;
  if (PUBLIC.some((p) => pathname === p || pathname.startsWith(`${p}/`)))
    return NextResponse.next();
  if (request.cookies.has('swa_session')) return NextResponse.next();
  const url = new URL('/login', request.url);
  if (pathname !== '/') url.searchParams.set('next', pathname + search);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ['/((?!_next/|favicon.ico|robots.txt|.*\\.(?:png|jpg|svg|webp|ico)$).*)'],
};
