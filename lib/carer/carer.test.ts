import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it } from "vitest";
import { POST as login } from "@/app/api/auth/login/route";
import { POST as linkCarer } from "@/app/api/carer/link/route";
import { GET as carerUsers } from "@/app/api/carer/users/route";
import { GET as carerItems } from "@/app/api/carer/users/[userId]/items/route";
import { DELETE as revoke } from "@/app/api/me/carers/[carerId]/route";
import { GET as myCarers } from "@/app/api/me/carers/route";
import { POST as invite } from "@/app/api/me/invite/route";
import { GET as myItems } from "@/app/api/me/items/route";
import { DEMO_LOGINS } from "@/lib/auth/mock";
import { SESSION_COOKIE } from "@/lib/auth/types";
import { redactCarerText, toCarerItem } from "@/lib/carer/build";
import { CARER_ITEM_FIELDS } from "@/lib/carer/types";
import type { Item } from "@/lib/items";
import { seedItems } from "@/lib/mockData";
import { resetStore } from "@/lib/store";

const BASE = "http://localhost";
const USER_ID = "usr_sam";
const CARER_ID = "car_alex";

async function cookieFor(role: "user" | "carer") {
  const res = await login(
    new NextRequest(`${BASE}/api/auth/login`, {
      method: "POST",
      body: JSON.stringify({ ...DEMO_LOGINS[role], role }),
    }),
  );
  expect(res.status).toBe(200);
  const token = res.cookies.get(SESSION_COOKIE)?.value;
  expect(token).toBeTruthy();
  return `${SESSION_COOKIE}=${token}`;
}

function req(path: string, cookie?: string, init: { method?: string; body?: unknown } = {}) {
  return new NextRequest(`${BASE}${path}`, {
    method: init.method ?? "GET",
    headers: cookie ? { cookie } : {},
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
}

const params = <T,>(value: T) => ({ params: Promise.resolve(value) });

async function getCarerItems(cookie: string | undefined, userId = USER_ID) {
  return carerItems(req(`/api/carer/users/${userId}/items`, cookie), params({ userId }));
}

/** Every string in the full items that a carer must never see. */
function secretsOf(items: Item[]): string[] {
  const out: string[] = [];
  for (const item of items) {
    out.push(item.title, item.description, ...item.summaryWords);
  }
  return out.filter((s) => s.length > 3);
}

beforeEach(() => resetStore());

describe("carer API never leaks private fields", () => {
  it("returns only allow-listed fields, and no description, summary words or titles", async () => {
    const cookie = await cookieFor("carer");
    const res = await getCarerItems(cookie);
    expect(res.status).toBe(200);
    const raw = await res.text();
    const body = JSON.parse(raw) as { user: Record<string, unknown>; items: Record<string, unknown>[] };

    expect(body.items.length).toBeGreaterThan(0);
    for (const item of body.items) {
      expect(Object.keys(item).sort()).toEqual([...CARER_ITEM_FIELDS].sort());
      expect(item).not.toHaveProperty("description");
      expect(item).not.toHaveProperty("summaryWords");
      expect(item).not.toHaveProperty("title");
      expect(item).not.toHaveProperty("carerSummary");
      expect(item).not.toHaveProperty("sharedWithCarer");
    }
    // The user object is first name only.
    expect(Object.keys(body.user)).toEqual(["firstName"]);

    // Not one private string appears anywhere in the raw response.
    for (const secret of secretsOf(seedItems())) expect(raw).not.toContain(secret);
    // No money amounts, and no 3+ digit numbers apart from the ISO deadline dates.
    expect(raw).not.toMatch(/[£$€]/);
    expect(raw.replace(/"\d{4}-\d{2}-\d{2}"/g, "")).not.toMatch(/\d{3,}/);
  });

  it("only includes items the user shared", async () => {
    const cookie = await cookieFor("carer");
    const body = (await (await getCarerItems(cookie)).json()) as { items: { id: string }[] };
    const shared = seedItems().filter((i) => i.sharedWithCarer).map((i) => i.id);
    expect(body.items.map((i) => i.id).sort()).toEqual(shared.sort());
  });

  it("toCarerItem builds from the allow-list even if an item grows new private fields", () => {
    const item = { ...seedItems()[0], secretNote: "private", accountNumber: "12345678" } as Item;
    const carerItem = toCarerItem(item);
    expect(Object.keys(carerItem).sort()).toEqual([...CARER_ITEM_FIELDS].sort());
  });

  it("redacts amounts, numbers and emails from the user-written carer summary", () => {
    expect(redactCarerText("Pay £186.40 ref 44712")).toBe("Pay [amount] ref [number]");
    expect(redactCarerText("Call 0114 496 0000")).toBe("Call [number]");
    expect(redactCarerText("email sam@example.com")).toBe("email [email]");
    expect(redactCarerText("Appointment")).toBe("Appointment");
  });

  it("falls back to the category label when there's no carer summary", async () => {
    const cookie = await cookieFor("carer");
    const body = (await (await getCarerItems(cookie)).json()) as { items: { id: string; summary: string }[] };
    const dentist = body.items.find((i) => i.id === "itm_08");
    expect(dentist?.summary).toBe("Health task");
  });
});

describe("carer API checks role and link on every route", () => {
  it("401 without a session", async () => {
    expect((await getCarerItems(undefined)).status).toBe(401);
    expect((await carerUsers(req("/api/carer/users"))).status).toBe(401);
  });

  it("403 for a user (wrong role) on carer routes", async () => {
    const user = await cookieFor("user");
    expect((await getCarerItems(user)).status).toBe(403);
    expect((await carerUsers(req("/api/carer/users", user))).status).toBe(403);
    expect((await linkCarer(req("/api/carer/link", user, { method: "POST", body: { code: "123456" } }))).status).toBe(403);
  });

  it("403 for a carer on user routes", async () => {
    const carer = await cookieFor("carer");
    expect((await myItems(req("/api/me/items", carer))).status).toBe(403);
    expect((await invite(req("/api/me/invite", carer, { method: "POST" }))).status).toBe(403);
  });

  it("403 for a carer asking about a user they aren't linked to", async () => {
    const carer = await cookieFor("carer");
    expect((await getCarerItems(carer, "usr_someone_else")).status).toBe(403);
  });

  it("403 straight after the user revokes access, and access returns after relinking with a code", async () => {
    const user = await cookieFor("user");
    const carer = await cookieFor("carer");
    expect((await getCarerItems(carer)).status).toBe(200);

    const revoked = await revoke(req(`/api/me/carers/${CARER_ID}`, user, { method: "DELETE" }), params({ carerId: CARER_ID }));
    expect(revoked.status).toBe(200);
    expect((await getCarerItems(carer)).status).toBe(403);

    const { code } = (await (await invite(req("/api/me/invite", user, { method: "POST" }))).json()) as { code: string };
    expect(code).toMatch(/^\d{6}$/);
    const linked = await linkCarer(req("/api/carer/link", carer, { method: "POST", body: { code } }));
    expect(linked.status).toBe(200);
    expect((await getCarerItems(carer)).status).toBe(200);

    // Codes are single use.
    expect((await linkCarer(req("/api/carer/link", carer, { method: "POST", body: { code } }))).status).toBe(400);
  });

  it("locks linking after 5 wrong codes", async () => {
    const carer = await cookieFor("carer");
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await linkCarer(req("/api/carer/link", carer, { method: "POST", body: { code: "000000" } }));
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 4)).toEqual([400, 400, 400, 400]);
    expect(statuses[4]).toBe(429);
    expect(statuses[5]).toBe(429);
  });
});

describe("carer access is logged", () => {
  it("records who viewed and when, for the user's linked-carers list", async () => {
    const user = await cookieFor("user");
    const carer = await cookieFor("carer");
    const before = (await (await myCarers(req("/api/me/carers", user))).json()) as { carers: { id: string; lastViewedAt: string | null }[] };
    expect(before.carers[0]).toMatchObject({ id: CARER_ID, lastViewedAt: null });

    await getCarerItems(carer);
    const after = (await (await myCarers(req("/api/me/carers", user))).json()) as { carers: { lastViewedAt: string | null }[] };
    expect(after.carers[0].lastViewedAt).not.toBeNull();
    expect(Date.now() - Date.parse(after.carers[0].lastViewedAt!)).toBeLessThan(5_000);
  });

  it("does not log a refused request", async () => {
    const user = await cookieFor("user");
    await getCarerItems(user); // 403: wrong role
    const after = (await (await myCarers(req("/api/me/carers", user))).json()) as { carers: { lastViewedAt: string | null }[] };
    expect(after.carers[0].lastViewedAt).toBeNull();
  });
});
