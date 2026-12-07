import type { MetadataRoute } from "next";

/** Night sky (`--sky`): the background of the player app, so the splash screen and status bar match. */
const NIGHT = "#121a3d";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Drone Draw",
    short_name: "Drone Draw",
    description: "Draw on your phone. A drone swarm draws it in the sky.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: NIGHT,
    theme_color: NIGHT,
    categories: ["games", "entertainment"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
