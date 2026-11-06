import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function middleware(request: NextRequest) {
  // Extract token securely from cookies
  const token = request.cookies.get('smartcare_token')?.value || request.cookies.get('token')?.value;
  const pathname = request.nextUrl.pathname;
  
  // We ONLY care about protecting the dashboard.
  const isProtected = pathname.startsWith('/dashboard');

  // If they want the dashboard but have no token, kick them to login.
  if (isProtected && !token) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirect_to', pathname);
    return NextResponse.redirect(loginUrl);
  }

  // WE HAVE REMOVED THE RULE THAT AUTO-REDIRECTS LOGGED-IN USERS AWAY FROM /login
  // You will now freely land on the Login or Register page when you click the buttons.

  return NextResponse.next();
}

// Apply middleware STRICTLY to the dashboard now
export const config = {
  matcher: [
    '/dashboard/:path*'
  ],
};