import { NextResponse, type NextRequest } from 'next/server';
import { AUTH_COOKIE_FLAG } from '@/lib/utils/constants';

const PROTECTED_PREFIXES = [
  '/dashboard',
  '/submit',
  '/repository',
  '/content',
  '/posts',
  '/processing',
  '/search',
  '/settings',
];

const AUTH_ROUTES = ['/login', '/register', '/auth/login', '/auth/register'];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const hasSessionCookie = request.cookies.get(AUTH_COOKIE_FLAG)?.value === '1';
  const hasPreviewCookie = request.cookies.get('archivora_dev_preview')?.value === '1';
  const envPreview = process.env.NEXT_PUBLIC_ENABLE_DEV_PREVIEW === 'true';

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  if (isProtected && !hasSessionCookie && !hasPreviewCookie && !envPreview) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', pathname + request.nextUrl.search);
    return NextResponse.redirect(loginUrl);
  }

  const isAuthPage = AUTH_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );

  if (isAuthPage && hasSessionCookie) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/submit/:path*',
    '/repository/:path*',
    '/content/:path*',
    '/posts/:path*',
    '/processing/:path*',
    '/search/:path*',
    '/settings/:path*',
    '/login',
    '/register',
    '/auth/:path*',
  ],
};
