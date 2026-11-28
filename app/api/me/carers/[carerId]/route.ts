import { NextResponse, type NextRequest } from "next/server";
import { requireRole } from "@/lib/auth";
import { revokeCarer } from "@/lib/store";

/** DELETE → revokes that carer's access straight away. Users only, own links only. */
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ carerId: string }> }) {
  const session = await requireRole(request, "user");
  if (session instanceof NextResponse) return session;
  const { carerId } = await params;
  if (!revokeCarer(session.accountId, carerId)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
