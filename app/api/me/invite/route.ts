import { NextResponse, type NextRequest } from "next/server";
import { requireRole } from "@/lib/auth";
import { createInvite } from "@/lib/store";

/** POST → a fresh 6-digit invite code for a carer (single use, 15 minutes). Users only. */
export async function POST(request: NextRequest) {
  const session = await requireRole(request, "user");
  if (session instanceof NextResponse) return session;
  const { code, expiresAt } = createInvite(session.accountId);
  return NextResponse.json({ code, expiresAt: new Date(expiresAt).toISOString() });
}
