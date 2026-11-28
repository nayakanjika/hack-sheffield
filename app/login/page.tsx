"use client";

import { useEffect, useState } from "react";
import CarerLogin from "@/components/home/CarerLogin";
import HomeShell from "@/components/home/HomeShell";
import LoginForm from "@/components/home/LoginForm";
import { styles } from "@/components/home/styles";
import { HOME_FOR, type ClientSession } from "@/components/home/useSession";

// Mock auth: the demo logins. A real provider would replace this page's form, not the rest of the app.
const DEMO = {
  user: { email: "sam@example.com", password: "demo-user" },
  carer: { email: "alex@example.com", password: "demo-carer" },
};

export default function LoginPage() {
  const [role, setRole] = useState<"user" | "carer">("user");

  // Already logged in: straight to the right view.
  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<ClientSession>) : null))
      .then((me) => {
        if (me) window.location.replace(HOME_FOR[me.role]);
      })
      .catch(() => undefined);
  }, []);

  return (
    <HomeShell mode="guest">
      <div className={styles.loginWrap}>
        <h1 className={styles.heading}>Log in</h1>

        <fieldset className={styles.roleToggle}>
          <legend>Log in as</legend>
          {(
            [
              ["user", "Me"],
              ["carer", "A carer"],
            ] as const
          ).map(([value, label]) => (
            <label key={value} className={styles.segment}>
              <input
                type="radio"
                name="login-role"
                value={value}
                checked={role === value}
                onChange={() => setRole(value)}
              />
              <span>{label}</span>
            </label>
          ))}
        </fieldset>

        {role === "user" ? (
          <div className={styles.loginPanel}>
            <h2 className={styles.loginTitle}>Log in to your letters</h2>
            <LoginForm role="user" demo={DEMO.user} />
          </div>
        ) : (
          <CarerLogin demo={DEMO.carer} />
        )}
      </div>
    </HomeShell>
  );
}
