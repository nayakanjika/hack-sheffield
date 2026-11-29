import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Cubicle",
    short_name: "Cubicle",
    start_url: "/home",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#1d4ed8", // --colour-primary
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
