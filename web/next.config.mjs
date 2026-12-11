import { securityHeaders } from './lib/security-headers.mjs';

const isDev = process.env.NODE_ENV !== 'production';
const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
// Public CDN host(s) for product images, e.g. "cdn.sanwaar.in". Comma-separated.
const imageHosts = (process.env.IMAGE_HOSTS ?? '')
  .split(',')
  .map((h) => h.trim())
  .filter(Boolean);

/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  reactStrictMode: true,
  images: {
    remotePatterns: [
      ...imageHosts.map((hostname) => ({ protocol: 'https', hostname })),
      // Locally stored uploads are served by the API (/static) in development.
      (() => {
        const u = new URL(apiUrl);
        return {
          protocol: u.protocol.replace(':', ''),
          hostname: u.hostname,
          port: u.port,
          pathname: '/static/**',
        };
      })(),
    ],
    // The dev API runs on localhost; Next blocks optimising private-IP images unless allowed.
    dangerouslyAllowLocalIP: isDev,
  },
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: securityHeaders({
          apiUrl,
          imageHosts: imageHosts.map((h) => `https://${h}`),
          isDev,
          noindex: false,
          payments: true,
        }),
      },
    ];
  },
};

export default nextConfig;
