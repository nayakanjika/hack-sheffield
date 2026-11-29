import { createSerwistRoute } from "@serwist/turbopack";

// Serves the service worker at /serwist/sw.js. The pages are precached so the app opens with no signal.
export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } = createSerwistRoute({
  swSrc: "app/sw.ts",
  useNativeEsbuild: true,
  // "/" forwards to "/home", so the new home screen (and its login) must be cached too.
  additionalPrecacheEntries: ["/", "/home", "/login", "/scan", "/approve", "/settings", "/letter", "/backup", "/demo"].map((url) => ({
    url,
    revision: crypto.randomUUID(),
  })),
});
