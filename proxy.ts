// Next.js 16 proxy (formerly middleware). Runs Auth0 only where it's needed:
// its own /auth/* routes (login, callback, logout) and the /carer page.
// Everything else (the main app and /api/*) never touches auth cookies.
import { NextResponse } from "next/server";
import { auth0 } from "./lib/auth0";

export async function proxy(request: Request) {
  if (!auth0) return NextResponse.next();
  return await auth0.middleware(request);
}

export const config = {
  matcher: ["/auth/:path*", "/carer/:path*"],
};
