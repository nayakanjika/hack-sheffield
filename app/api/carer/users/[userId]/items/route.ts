import { NextResponse, type NextRequest } from "next/server";
import { auth, requireRole } from "@/lib/auth";
import { carerItemsFor } from "@/lib/carer/build";
import { isLinked, listItems, logCarerAccess } from "@/lib/store";

/**
 * GET → { user: { firstName }, items: CarerItem[] } for a user this carer is linked to.
 * Carers only, and only with a current link: 403 otherwise. Only shared items, built through
 * the allow-list (lib/carer/build.ts). Every successful read is logged for the user to see.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ userId: string }> }) {
  const session = await requireRole(request, "carer");
  if (session instanceof NextResponse) return session;
  const { userId } = await params;
  if (!isLinked(userId, session.accountId)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const account = await auth.getAccount(userId);
  if (!account) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  logCarerAccess(session.accountId, userId);
  return NextResponse.json(
    { user: { firstName: account.firstName }, items: carerItemsFor(listItems(userId)) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
