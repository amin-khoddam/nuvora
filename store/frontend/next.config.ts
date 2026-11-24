import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

/**
 * Headers applied to every response. Kept conservative on purpose: a nonce-based
 * script CSP is not viable without a custom document, so we only lock down the
 * directives that cannot break Next.js' inline runtime.
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=()",
  },
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
  },
] as const;

/** Browser → Next.js → backend: the session cookie stays first-party and no CORS is involved. */
const backendUrl =
  process.env.BACKEND_URL ?? (process.env.NODE_ENV === "production" ? undefined : "http://localhost:3001");
if (!backendUrl) throw new Error("BACKEND_URL must be set to the backend origin (e.g. https://api.example.com)");

const nextConfig: NextConfig = {
  output: process.env.VERCEL ? undefined : "standalone",
  poweredByHeader: false,
  reactStrictMode: true,
  images: {
    // Placeholder host for mock product images. Replace with the real CDN host.
    remotePatterns: [{ protocol: "https", hostname: "placehold.co" }],
  },
  experimental: {
    optimizePackageImports: ["lucide-react", "framer-motion"],
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${backendUrl}/api/:path*` }];
  },
  async headers() {
    return [{ source: "/:path*", headers: [...securityHeaders] }];
  },
};

export default createNextIntlPlugin()(nextConfig);