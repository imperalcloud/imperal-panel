import { NextRequest, NextResponse } from 'next/server';

const COOKIE = process.env.SESSION_COOKIE_NAME || '__sl_session';

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const token = req.cookies.get(COOKIE)?.value;

  // Static assets, always public
  if (
    pathname.endsWith('.svg') ||
    pathname.endsWith('.png') ||
    pathname.endsWith('.ico') ||
    pathname.endsWith('.jpg') ||
    pathname.endsWith('.css') ||
    pathname.endsWith('.js')
  ) {
    return NextResponse.next();
  }

  // Public routes, no auth needed
  if (
    // Optional first-party analytics proxy endpoints when configured.
    pathname === '/.well-known/security.txt' ||
    pathname.startsWith('/t/') ||
    pathname.startsWith('/login') ||
    pathname.startsWith('/forgot-password') ||
    pathname.startsWith('/reset-password') ||
    pathname.startsWith('/auth/') ||
    pathname.startsWith('/invite/') ||
    pathname.startsWith('/setup') ||
    // Card-confirmed gate escape hatch (2026-07-29): a user stuck at
    // "add a payment method to finish setting up your account" is by
    // definition not logged in yet, this page and its API routes must be
    // reachable without a session, same as /login itself.
    pathname.startsWith('/complete-payment') ||
    pathname.startsWith('/api/setup/') ||
    pathname.startsWith('/api/auth/') ||
    pathname.startsWith('/api/invites/') ||
    // Marketplace, public browsing (install/check require auth at API level)
    pathname.startsWith('/marketplace') ||
    pathname.startsWith('/api/marketplace/apps') ||
    pathname.startsWith('/api/marketplace/featured') ||
    pathname.startsWith('/api/marketplace/categories') ||
    pathname.startsWith('/api/marketplace/developer')
  ) {
    return NextResponse.next();
  }

  // Protected routes, redirect to login if no session.
  // Preserve the original path as ?next= so a deep-link (e.g. /cli-authorize for
  // `imperal-mcp login`) survives the login round-trip.
  if (!token) {
    const loginUrl = new URL('/login', req.url);
    if (pathname !== '/login') {
      loginUrl.searchParams.set('next', pathname + req.nextUrl.search);
    }
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

// The bulk evidence upload route is EXCLUDED from middleware on purpose.
// Next middleware buffers the request body under a 10MB ceiling
// (middlewareClientMaxBodySize) and TRUNCATES anything larger, which corrupted
// multi-MB evidence uploads: the multipart lost its closing boundary, the Cases
// API saw no `file` part, and returned 422 ("No file content received"). The
// route streams the body straight through to the Cases API and runs its OWN
// session + unlock auth, so skipping middleware here is necessary (no
// truncation) and safe (the route self-authenticates).
export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|api/ext/sharelock/cases/[^/]+/evidence).*)'],
};
