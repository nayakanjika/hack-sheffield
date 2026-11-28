import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { mockAuth } from "./mock";
import { SESSION_COOKIE, type Role, type Session } from "./types";

/** The auth provider in use. Swap mockAuth for a real AuthProvider here; nothing else changes. */
export const auth = mockAuth;

export { SESSION_COOKIE } from "./types";
export type { Account, Role, Session } from "./types";

/**
 * Every API route starts with this: no session is 401, the wrong role is 403.
 * Returns the session, or the error response to send back.
 */
export async function requireRole(request: NextRequest, role: Role): Promise<Session | NextResponse> {
  const session = await auth.getSession(request.cookies.get(SESSION_COOKIE)?.value);
  if (!session) return NextResponse.json({ error: "Not logged in" }, { status: 401 });
  if (session.role !== role) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  return session;
}

export function sessionCookie(token: string, expiresAt: number) {
  return {
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: "lax" as const, // with POST-only changes, this blocks cross-site form posts
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(expiresAt),
  };
}
