/**
 * Security headers shared by every route. Static CSP (no nonces) so pages stay cacheable
 * with cacheComponents/PPR. Next's inline bootstrap scripts need 'unsafe-inline' without nonces;
 * Phase 7 hardening revisits nonce-based CSP for dynamic routes.
 * @param {{ apiUrl: string, imageHosts?: string[], isDev: boolean, noindex?: boolean }} opts
 */
export function securityHeaders({
  apiUrl,
  imageHosts = [],
  uploadHosts = [],
  isDev,
  noindex = false,
}) {
  const apiOrigin = new URL(apiUrl).origin;
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${apiOrigin} ${[...imageHosts, ...uploadHosts].join(' ')}`.trim(),
    "font-src 'self'",
    `connect-src 'self' ${apiOrigin} ${uploadHosts.join(' ')}${isDev ? ' ws:' : ''}`.replace(
      /\s+/g,
      ' ',
    ),
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ['upgrade-insecure-requests']),
  ].join('; ');

  return [
    { key: 'Content-Security-Policy', value: csp },
    { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    {
      key: 'Permissions-Policy',
      value: 'camera=(), microphone=(), geolocation=(self), payment=(self)',
    },
    { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
    ...(noindex ? [{ key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' }] : []),
  ];
}
