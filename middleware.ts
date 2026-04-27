import { NextResponse, type NextRequest } from "next/server";

const protectedPrefixes = ["/settings", "/chat", "/compare", "/admin", "/conversations"];

export function middleware(request: NextRequest) {
  const isProtected = protectedPrefixes.some((prefix) => request.nextUrl.pathname.startsWith(prefix));
  if (!isProtected) return NextResponse.next();
  if (request.cookies.get("compare_session")?.value) return NextResponse.next();

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/settings/:path*", "/chat/:path*", "/compare/:path*", "/admin/:path*", "/conversations/:path*"],
};
