import { NextResponse } from 'next/server';

/**
 * Optimistic route gate: send signed-out visitors to /login before rendering account pages.
 * It only checks the non-secret session hint cookie; the API enforces real authentication
 * and ownership on every request, so this is UX, not a security boundary.
 */
export function proxy(request) {
  if (request.cookies.has('sw_session')) return NextResponse.next();
  const url = new URL('/login', request.url);
  url.searchParams.set('next', request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    '/account/:path*',
    '/cart',
    '/checkout',
    '/orders/:path*',
    '/bookings/:path*',
    '/wishlist',
  ],
};
