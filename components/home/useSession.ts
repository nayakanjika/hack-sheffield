"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { Role } from "@/lib/auth/types";

export interface ClientSession {
  role: Role;
  firstName: string;
}

/** Where each role belongs. */
export const HOME_FOR: Record<Role, string> = { user: "/home", carer: "/carer-view" };

/**
 * The signed-in account, or null while loading. Sends people who aren't logged in to /login,
 * and people with the other role to their own view. The server checks again on every API call.
 */
export function useSession(required: Role): ClientSession | null {
  const router = useRouter();
  const [session, setSession] = useState<ClientSession | null>(null);

  useEffect(() => {
    let live = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (res) => {
        if (!live) return;
        if (res.status === 401) return router.replace("/login");
        if (!res.ok) throw new Error(String(res.status));
        const me = (await res.json()) as ClientSession;
        if (me.role !== required) return router.replace(HOME_FOR[me.role]);
        setSession(me);
      })
      .catch(() => live && router.replace("/login"));
    return () => {
      live = false;
    };
  }, [required, router]);

  return session;
}

export async function logOut() {
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
  // A full page load on purpose: it drops every bit of client state from the signed-out account.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/login");
}
