import { NextResponse, type NextRequest } from "next/server";
import { auth, SESSION_COOKIE } from "@/lib/auth";

/** POST → ends the session and clears the cookie. */
export async function POST(request: NextRequest) {
  await auth.signOut(request.cookies.get(SESSION_COOKIE)?.value);
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
