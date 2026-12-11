import { securityHeaders } from './lib/security-headers.mjs';

const isDev = process.env.NODE_ENV !== 'production';
const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
// Public CDN host(s) for product images, e.g. "cdn.sanwaar.in". Comma-separated.
// Storage hosts that receive direct (presigned) uploads, e.g. "sanwaar-private.s3.ap-south-1.amazonaws.com".
const uploadHosts = (process.env.UPLOAD_HOSTS ?? '')
  .split(',')
  .map((h) => h.trim())
  .filter(Boolean);
const imageHosts = (process.env.IMAGE_HOSTS ?? '')
  .split(',')
  .map((h) => h.trim())
  .filter(Boolean);

/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    agentFeedback: true,
    // The workspace shell waits for the staff session on the client before rendering pages,
    // so automatic per-page instant validation only reports that by-design gate. Validate
    // segments that opt in with `export const instant` instead.
    instantInsights: { validationLevel: 'manual-warning' },
  },
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  reactStrictMode: true,
  images: {
    remotePatterns: [
      ...imageHosts.map((hostname) => ({ protocol: 'https', hostname })),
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
          noindex: true,
          uploadHosts: uploadHosts.map((h) => `https://${h}`),
        }),
      },
    ];
  },
};

export default nextConfig;
