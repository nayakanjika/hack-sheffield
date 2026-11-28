import "server-only";
import { randomInt } from "node:crypto";
import type { Item, ItemPatch } from "./items";
import { seedItems } from "./mockData";

// MOCK data store for the demo, in server memory (resets when the server restarts).
// Same shape a real database would need: swap these functions for DB queries.

const INVITE_MS = 15 * 60 * 1000; // invite codes last 15 minutes
const MAX_FAILED_CODES = 5; // then the carer is locked out of linking for a while
const LOCKOUT_MS = 15 * 60 * 1000;

interface Link {
  userId: string;
  carerId: string;
  linkedAt: number;
}

interface Invite {
  userId: string;
  expiresAt: number;
}

interface AccessEntry {
  carerId: string;
  userId: string;
  at: number;
}

interface Store {
  items: Map<string, Item[]>; // by user id
  links: Link[];
  invites: Map<string, Invite>; // by code
  access: AccessEntry[];
  failedCodes: Map<string, { count: number; lockedUntil: number }>; // by carer id
}

function createStore(): Store {
  return {
    items: new Map([["usr_sam", seedItems()]]),
    // The seeded carer starts linked, so the demo carer view has something to show.
    links: [{ userId: "usr_sam", carerId: "car_alex", linkedAt: Date.now() - 3 * 86_400_000 }],
    invites: new Map(),
    access: [],
    failedCodes: new Map(),
  };
}

// Kept on globalThis so dev hot-reloads keep the data.
const g = globalThis as unknown as { __cubicleStore?: Store };

function store(): Store {
  g.__cubicleStore ??= createStore();
  return g.__cubicleStore;
}

/** Tests only: start from the seed again. */
export function resetStore() {
  g.__cubicleStore = createStore();
}

// ---------- Items (the user's own) ----------

export function listItems(userId: string): Item[] {
  return store().items.get(userId) ?? [];
}

/** Applies only the fields a user may change. Returns null if the item isn't theirs. */
export function updateItem(userId: string, itemId: string, patch: ItemPatch): Item | null {
  const items = listItems(userId);
  const item = items.find((i) => i.id === itemId);
  if (!item) return null;
  if (patch.status === "todo" || patch.status === "done") item.status = patch.status;
  if (typeof patch.sharedWithCarer === "boolean") item.sharedWithCarer = patch.sharedWithCarer;
  if (typeof patch.carerSummary === "string") item.carerSummary = patch.carerSummary.slice(0, 80);
  return item;
}

// ---------- Links between users and carers ----------

export function isLinked(userId: string, carerId: string): boolean {
  return store().links.some((l) => l.userId === userId && l.carerId === carerId);
}

export function linkedCarerLinks(userId: string): Link[] {
  return store().links.filter((l) => l.userId === userId);
}

export function linkedUserIds(carerId: string): string[] {
  return store().links.filter((l) => l.carerId === carerId).map((l) => l.userId);
}

export function revokeCarer(userId: string, carerId: string): boolean {
  const s = store();
  const before = s.links.length;
  s.links = s.links.filter((l) => !(l.userId === userId && l.carerId === carerId));
  return s.links.length < before;
}

/** A new 6-digit code for this user (replacing any earlier one). Single use, 15 minutes. */
export function createInvite(userId: string): { code: string; expiresAt: number } {
  const s = store();
  for (const [code, invite] of s.invites) if (invite.userId === userId) s.invites.delete(code);
  let code: string;
  do code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  while (s.invites.has(code));
  const expiresAt = Date.now() + INVITE_MS;
  s.invites.set(code, { userId, expiresAt });
  return { code, expiresAt };
}

export type RedeemResult = { ok: true; userId: string } | { ok: false; reason: "invalid" | "locked" };

/** A carer enters a code once to link. Wrong codes count towards a lockout. */
export function redeemInvite(carerId: string, code: string): RedeemResult {
  const s = store();
  const now = Date.now();
  const failed = s.failedCodes.get(carerId);
  if (failed && failed.lockedUntil > now) return { ok: false, reason: "locked" };

  const invite = /^\d{6}$/.test(code) ? s.invites.get(code) : undefined;
  if (!invite || invite.expiresAt < now) {
    const lockExpired = failed !== undefined && failed.lockedUntil !== 0 && failed.lockedUntil <= now;
    const count = (lockExpired ? 0 : (failed?.count ?? 0)) + 1;
    s.failedCodes.set(carerId, { count, lockedUntil: count >= MAX_FAILED_CODES ? now + LOCKOUT_MS : 0 });
    return { ok: false, reason: count >= MAX_FAILED_CODES ? "locked" : "invalid" };
  }

  s.invites.delete(code);
  s.failedCodes.delete(carerId);
  if (!isLinked(invite.userId, carerId)) s.links.push({ userId: invite.userId, carerId, linkedAt: now });
  return { ok: true, userId: invite.userId };
}

// ---------- Access log ----------

export function logCarerAccess(carerId: string, userId: string) {
  store().access.push({ carerId, userId, at: Date.now() });
}

export function lastViewedBy(userId: string, carerId: string): number | null {
  const entries = store().access.filter((a) => a.userId === userId && a.carerId === carerId);
  return entries.length ? entries[entries.length - 1].at : null;
}

export function accessLog(userId: string): AccessEntry[] {
  return store().access.filter((a) => a.userId === userId);
}
