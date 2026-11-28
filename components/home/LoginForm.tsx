"use client";

import { useId, useState, type FormEvent } from "react";
import type { Role } from "@/lib/auth/types";
import { styles } from "./styles";
import { HOME_FOR } from "./useSession";

interface Props {
  role: Role;
  /** Demo credentials to fill in (mock auth only). */
  demo?: { email: string; password: string };
}

/** Email + password for one role. On success, goes to that role's view. */
export default function LoginForm({ role, demo }: Props) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, role }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setError(body.error ?? "Couldn't log in. Try again.");
        return;
      }
      window.location.assign(HOME_FOR[role]);
    } catch {
      setError("Couldn't reach the server. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className={styles.loginForm} onSubmit={submit} noValidate>
      <div className={styles.field}>
        <label htmlFor={`${id}-email`}>Email</label>
        <input
          id={`${id}-email`}
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </div>
      <div className={styles.field}>
        <label htmlFor={`${id}-password`}>Password</label>
        <input
          id={`${id}-password`}
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </div>
      {error && (
        <p role="alert" className={styles.error}>
          Error: {error}
        </p>
      )}
      <button type="submit" className={styles.primaryButton} disabled={busy}>
        {busy ? "Logging in…" : role === "carer" ? "Log in as carer" : "Log in"}
      </button>
      {demo && (
        <button
          type="button"
          className={styles.secondaryButton}
          onClick={() => {
            setEmail(demo.email);
            setPassword(demo.password);
          }}
        >
          Fill in the demo {role === "carer" ? "carer" : "user"} login
        </button>
      )}
    </form>
  );
}
