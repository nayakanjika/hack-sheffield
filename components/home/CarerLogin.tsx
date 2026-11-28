"use client";

import LoginForm from "./LoginForm";
import { styles } from "./styles";

/** The carer side of the login page: what a carer can and can't see, then the form. */
export default function CarerLogin({ demo }: { demo?: { email: string; password: string } }) {
  return (
    <div className={styles.loginPanel}>
      <h2 className={styles.loginTitle}>Log in as a carer</h2>
      <p>
        A carer is a family member or support worker linked to someone. You&apos;ll see what&apos;s due and
        what&apos;s urgent, but never their letters, names, numbers or amounts.
      </p>
      <p className={styles.muted}>
        First time? Ask them for a 6-digit code from their User page. You&apos;ll enter it after logging in.
      </p>
      <LoginForm role="carer" demo={demo} />
    </div>
  );
}
