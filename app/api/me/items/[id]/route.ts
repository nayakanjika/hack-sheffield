import { NextResponse, type NextRequest } from "next/server";
import { requireRole } from "@/lib/auth";
import type { ItemPatch } from "@/lib/items";
import { updateItem } from "@/lib/store";

/** PATCH { status?, sharedWithCarer?, carerSummary? } → the updated item. Users only, own items only. */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireRole(request, "user");
  if (session instanceof NextResponse) return session;
  const { id } = await params;
  const body = (await request.json().catch(() => null)) as ItemPatch | null;
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const item = updateItem(session.accountId, id, body);
  if (!item) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ item });
}
