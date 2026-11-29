"use client";

// The front door: forwards to the home screen. A static page (not a server redirect) so the offline
// service worker caches it and the installed app still opens with no signal.
// The original all-in-one screen (cube wall, Backend/Outsider panels) now lives at /demo.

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
