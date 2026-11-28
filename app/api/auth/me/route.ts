import { NextResponse, type NextRequest } from "next/server";
import { auth, SESSION_COOKIE } from "@/lib/auth";

/** GET → { role, firstName } for the signed-in account, or 401. */
export async function GET(request: NextRequest) {
  const session = await auth.getSession(request.cookies.get(SESSION_COOKIE)?.value);
  if (!session) return NextResponse.json({ error: "Not logged in" }, { status: 401 });
  const account = await auth.getAccount(session.accountId);
  if (!account) return NextResponse.json({ error: "Not logged in" }, { status: 401 });
  return NextResponse.json({ role: account.role, firstName: account.firstName });
}
