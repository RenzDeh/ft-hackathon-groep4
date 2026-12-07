import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Dev only: let phones and other laptops on the local network (and an ngrok tunnel) load the dev server.
  allowedDevOrigins: ["10.*.*.*", "172.*.*.*", "192.168.*.*", "*.ngrok-free.app", "*.ngrok.app"],
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
