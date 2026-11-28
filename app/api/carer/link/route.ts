import { NextResponse, type NextRequest } from "next/server";
import { auth, requireRole } from "@/lib/auth";
import { redeemInvite } from "@/lib/store";

/** POST { code } → links this carer to the user who made the code. Carers only. 5 wrong codes lock it. */
export async function POST(request: NextRequest) {
  const session = await requireRole(request, "carer");
  if (session instanceof NextResponse) return session;
  const body = (await request.json().catch(() => null)) as { code?: unknown } | null;
  const code = typeof body?.code === "string" ? body.code.replace(/\s/g, "") : "";
  const result = redeemInvite(session.accountId, code);
  if (!result.ok) {
    return result.reason === "locked"
      ? NextResponse.json({ error: "Too many wrong codes. Try again in 15 minutes." }, { status: 429 })
      : NextResponse.json({ error: "That code isn't valid or has expired." }, { status: 400 });
  }
  const user = await auth.getAccount(result.userId);
  return NextResponse.json({ user: { id: result.userId, firstName: user?.firstName ?? "" } });
}
