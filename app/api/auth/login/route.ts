import { NextResponse, type NextRequest } from "next/server";
import { auth, sessionCookie, type Role } from "@/lib/auth";

/** POST { email, password, role } → sets the session cookie. Same error for any mismatch. */
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { email?: unknown; password?: unknown; role?: unknown } | null;
  const role = body?.role === "carer" ? "carer" : body?.role === "user" ? "user" : null;
  if (!body || typeof body.email !== "string" || typeof body.password !== "string" || !role) {
    return NextResponse.json({ error: "Email, password and role are needed" }, { status: 400 });
  }
  const session = await auth.signIn({ email: body.email, password: body.password, role: role as Role });
  if (!session) {
    return NextResponse.json({ error: "That email and password don't match an account of this type." }, { status: 401 });
  }
  const res = NextResponse.json({ role: session.role });
  res.cookies.set(sessionCookie(session.token, session.expiresAt));
  return res;
}
