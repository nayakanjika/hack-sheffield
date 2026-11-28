import "server-only";
import { randomBytes } from "node:crypto";
import type { Account, AuthProvider, Role, Session } from "./types";

// MOCK auth for the demo: one seeded user and one seeded carer, sessions in memory.
// Not for production: passwords are compared in plain text and sessions vanish on restart.
// To use a real provider, implement AuthProvider (lib/auth/types.ts) and export it from lib/auth/index.ts.

interface MockAccount extends Account {
  password: string;
}

/** Demo logins, shown on the login page. Fictional people. */
export const DEMO_LOGINS = {
  user: { email: "sam@example.com", password: "demo-user" },
  carer: { email: "alex@example.com", password: "demo-carer" },
} as const;

const ACCOUNTS: MockAccount[] = [
  { id: "usr_sam", role: "user", firstName: "Sam", email: DEMO_LOGINS.user.email, password: DEMO_LOGINS.user.password },
  { id: "car_alex", role: "carer", firstName: "Alex", email: DEMO_LOGINS.carer.email, password: DEMO_LOGINS.carer.password },
];

const SESSION_MS = 8 * 60 * 60 * 1000; // 8 hours

// Kept on globalThis so dev hot-reloads don't log everyone out.
const g = globalThis as unknown as { __cubicleSessions?: Map<string, Session> };
const sessions = (g.__cubicleSessions ??= new Map<string, Session>());

/** Explicit fields, so the password can never ride along. */
function publicAccount(account: MockAccount): Account {
  return { id: account.id, role: account.role, firstName: account.firstName, email: account.email };
}

export const mockAuth: AuthProvider = {
  async signIn({ email, password, role }: { email: string; password: string; role: Role }) {
    const account = ACCOUNTS.find((a) => a.email === email.trim().toLowerCase() && a.role === role);
    if (!account || account.password !== password) return null;
    const session: Session = {
      token: randomBytes(32).toString("hex"),
      accountId: account.id,
      role: account.role,
      expiresAt: Date.now() + SESSION_MS,
    };
    sessions.set(session.token, session);
    return session;
  },

  async getSession(token) {
    if (!token) return null;
    const session = sessions.get(token);
    if (!session) return null;
    if (session.expiresAt < Date.now()) {
      sessions.delete(token);
      return null;
    }
    return session;
  },

  async signOut(token) {
    if (token) sessions.delete(token);
  },

  async getAccount(id) {
    const account = ACCOUNTS.find((a) => a.id === id);
    return account ? publicAccount(account) : null;
  },
};
