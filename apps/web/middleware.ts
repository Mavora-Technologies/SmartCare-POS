import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function middleware(request: NextRequest) {
  // Extract token securely from cookies
  const token = request.cookies.get('smartcare_token')?.value || request.cookies.get('token')?.value;
  
  const pathname = request.nextUrl.pathname;
  const isProtected = pathname.startsWith('/dashboard');
  const isAuthPage = pathname === '/login' || pathname === '/register';

  // STATE A & C: Unauthenticated user trying to access a protected route
  if (isProtected && !token) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirect_to', pathname);
    return NextResponse.redirect(loginUrl);
  }

  // STATE E: Only redirect away from login to dashboard if a token strictly exists 
  // (Note: DashboardLayout client-side verification will instantly boot them if the token is fake)
  if (isAuthPage && token && token.length > 10) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  return NextResponse.next();
}

// Apply middleware strictly to these routes
export const config = {
  matcher: [
    '/dashboard/:path*',
    '/login',
    '/register'
  ],
};