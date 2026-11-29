"use client";

// The front door: forwards to the login page (people "log in" to their device's letters, carers use
// Auth0, and both have a demo login). A static page (not a server redirect) so the offline service
// worker caches it and the installed app still opens with no signal.
// The original all-in-one screen (cube wall, Backend/Outsider panels) now lives at /demo.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function Root() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/login");
  }, [router]);

  return (
    <main>
      <p>
        Opening Cubicle… <Link href="/login">Log in</Link>
      </p>
    </main>
  );
}
