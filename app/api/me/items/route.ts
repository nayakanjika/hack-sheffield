import { NextResponse, type NextRequest } from "next/server";
import { requireRole } from "@/lib/auth";
import { listItems } from "@/lib/store";

/** GET → the signed-in user's own items, in full. Users only. */
export async function GET(request: NextRequest) {
  const session = await requireRole(request, "user");
  if (session instanceof NextResponse) return session;
  return NextResponse.json({ items: listItems(session.accountId) });
}
