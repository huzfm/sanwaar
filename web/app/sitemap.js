import { getSitemapEntries } from '@/lib/server-api';

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';

export default async function sitemap() {
  const { products, artists } = await getSitemapEntries();
  const page = (path, priority, changeFrequency = 'weekly') => ({
    url: `${SITE}${path}`,
    changeFrequency,
    priority,
  });
  return [
    page('/', 1, 'daily'),
    page('/shop', 0.9, 'daily'),
    page('/artists', 0.8),
    page('/policies', 0.3, 'monthly'),
    page('/support', 0.3, 'monthly'),
    ...products.map((s) => page(`/p/${s}`, 0.7)),
    ...artists.map((s) => page(`/artists/${s}`, 0.6)),
  ];
}
