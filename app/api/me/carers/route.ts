import { NextResponse, type NextRequest } from "next/server";
import { auth, requireRole } from "@/lib/auth";
import type { LinkedCarer } from "@/lib/carer/types";
import { lastViewedBy, linkedCarerLinks } from "@/lib/store";

/** GET → the carers linked to the signed-in user, with when each last viewed. Users only. */
export async function GET(request: NextRequest) {
  const session = await requireRole(request, "user");
  if (session instanceof NextResponse) return session;
  const carers: LinkedCarer[] = [];
  for (const link of linkedCarerLinks(session.accountId)) {
    const account = await auth.getAccount(link.carerId);
    if (!account) continue;
    const viewed = lastViewedBy(session.accountId, link.carerId);
    carers.push({
      id: link.carerId,
      firstName: account.firstName,
      linkedAt: new Date(link.linkedAt).toISOString(),
      lastViewedAt: viewed ? new Date(viewed).toISOString() : null,
    });
  }
  return NextResponse.json({ carers });
}
