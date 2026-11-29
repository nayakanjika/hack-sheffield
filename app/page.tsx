"use client";

// The front door: forwards to the home screen (which sends logged-out users to /login).
// A static page, not a server redirect, so the offline service worker can cache it and the
// installed app still opens without signal. The original all-in-one screen now lives at /demo.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function Root() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/home");
  }, [router]);

  return (
    <main>
      <p>
        Opening your letters… <Link href="/home">Go to your letters</Link>
      </p>
    </main>
  );
}
