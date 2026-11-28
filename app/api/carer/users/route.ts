import { NextResponse, type NextRequest } from "next/server";
import { auth, requireRole } from "@/lib/auth";
import type { CarerLinkedUser } from "@/lib/carer/types";
import { linkedUserIds } from "@/lib/store";

/** GET → the users this carer is linked to (first name only). Carers only. */
export async function GET(request: NextRequest) {
  const session = await requireRole(request, "carer");
  if (session instanceof NextResponse) return session;
  const users: CarerLinkedUser[] = [];
  for (const id of linkedUserIds(session.accountId)) {
    const account = await auth.getAccount(id);
    if (account) users.push({ id, firstName: account.firstName });
  }
  return NextResponse.json({ users });
}
