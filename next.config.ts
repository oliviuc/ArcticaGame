import type { NextConfig } from "next";

const nextConfig: NextConfig = {
    // Lets phones open the dev server through a Cloudflare quick tunnel
    // (`cloudflared tunnel --url http://localhost:3000`); dev only.
    allowedDevOrigins: ["*.trycloudflare.com"],
    devIndicators: false,
    cacheComponents: true,
    partialPrefetching: true,
    reactCompiler: true,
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
