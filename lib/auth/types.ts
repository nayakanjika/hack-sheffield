// Auth contract. The app only talks to an AuthProvider, so the mock (lib/auth/mock.ts) can be
// swapped for a real provider (Auth0, Clerk, NextAuth…) by implementing these three methods.

export type Role = "user" | "carer";

export interface Account {
  id: string;
  role: Role;
  /** Shown to linked carers ("Carer view — Sam"). The only personal detail a carer ever gets. */
  firstName: string;
  email: string;
}

export interface Session {
  token: string;
  accountId: string;
  role: Role;
  expiresAt: number;
}

export interface AuthProvider {
  /** Checks credentials for that role. Returns a session, or null if they don't match. */
  signIn(input: { email: string; password: string; role: Role }): Promise<Session | null>;
  /** The session for a token from the session cookie, or null if missing or expired. */
  getSession(token: string | undefined): Promise<Session | null>;
  signOut(token: string | undefined): Promise<void>;
  getAccount(id: string): Promise<Account | null>;
}

/** The session cookie. HttpOnly, so page scripts can't read it. */
export const SESSION_COOKIE = "cubicle_session";
