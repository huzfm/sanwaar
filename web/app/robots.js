const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';

export default function robots() {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/account',
          '/cart',
          '/checkout',
          '/orders',
          '/bookings',
          '/wishlist',
          '/login',
          '/verify-email',
          '/reset-password',
        ],
      },
    ],
    sitemap: `${SITE}/sitemap.xml`,
  };
}
