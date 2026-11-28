"use client";

import Link from "next/link";
import HomeShell from "@/components/home/HomeShell";
import LinkedCarers from "@/components/home/LinkedCarers";
import { styles } from "@/components/home/styles";
import { useSession } from "@/components/home/useSession";

/** The "User" page: account basics and carer access. Users only. */
export default function ProfilePage() {
  const session = useSession("user");
  return (
    <HomeShell>
      {session ? (
        <>
          <div className={styles.placeholder}>
            <h1 className={styles.heading}>Hello, {session.firstName}</h1>
            <p>
              <Link href="/home">Back to your letters</Link>
            </p>
          </div>
          <LinkedCarers />
        </>
      ) : (
        <p className={styles.muted}>Loading…</p>
      )}
    </HomeShell>
  );
}
