import { createSerwistRoute } from "@serwist/turbopack";

// Serves the service worker at /serwist/sw.js. The pages are precached so the app opens with no signal.
export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } = createSerwistRoute({
  swSrc: "app/sw.ts",
  useNativeEsbuild: true,
  additionalPrecacheEntries: ["/", "/scan", "/approve", "/settings", "/letter", "/backup"].map((url) => ({
    url,
    revision: crypto.randomUUID(),
  })),
});
