import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // REQUIRED for how this app is actually served in production.
  // Production standalone server (`node server.js`) requires standalone mode,
  // exists when Next builds in standalone mode — it bundles the server plus a
  // minimal node_modules into .next/standalone.
  //
  // Until 2026-08-15 this line was missing here while the live release DID
  // carry output:"standalone" in its baked config, because every release so
  // far was built on a developer laptop and copied up (the release's own
  // server.js still records outputFileTracingRoot=/Users/...). A build run on
  // the server would silently produce no server.js at all and the service
  // would fail to start. Anything that changes how the app is SERVED belongs
  // in the repo, not in one machine's local checkout.
  output: 'standalone',
  serverExternalPackages: ['jsdom', 'isomorphic-dompurify'],
  poweredByHeader: false,
  eslint: { ignoreDuringBuilds: true },
  typescript: { ignoreBuildErrors: false },
  experimental: {
    serverActions: {
      bodySizeLimit: '100mb',
    },
  },

  // Optional first-party analytics proxy. Enabled only when ANALYTICS_PROXY_URL is configured.
  async rewrites() {
    const target = (process.env.ANALYTICS_PROXY_URL || '').trim().replace(/\/+$/, '');
    if (!target) return [];
    return [
      {
        source: '/t/:path*',
        destination: `${target}/:path*`,
      },
    ];
  },
};

export default nextConfig;
