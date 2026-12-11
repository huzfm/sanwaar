import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';

/**
 * Cached server-side reads of PUBLIC catalog data (no cookies, no user data).
 * Each function is a `use cache` entry so public pages prerender into the static shell
 * and revalidate every few minutes.
 */
const API_URL =
  process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

async function get(path, { required = false } = {}) {
  try {
    const res = await fetch(`${API_URL}/api/v1${path}`, {
      headers: { Accept: 'application/json' },
    });
    if (res.status === 404) return null;
    const body = await res.json();
    if (!res.ok || !body.success) throw new Error('The catalogue is temporarily unavailable.');
    return body.data;
  } catch (error) {
    if (required) throw error;
    return null; // API down: render empty states instead of failing the page
  }
}

export async function getCategories() {
  'use cache';
  cacheLife('hours');
  cacheTag('categories');
  return (await get('/categories')) ?? [];
}

export async function getCities() {
  'use cache';
  cacheLife('hours');
  return (await get('/cities')) ?? [];
}

export async function getFeaturedProducts() {
  'use cache';
  cacheLife('minutes');
  cacheTag('products');
  return (await get('/products?limit=8&sort=newest')) ?? [];
}

export async function getProduct(slug) {
  'use cache';
  cacheLife('minutes');
  cacheTag('products', `product:${slug}`);
  return get(`/products/${encodeURIComponent(slug)}`, { required: true });
}

export async function getProductReviews(slug) {
  'use cache';
  cacheLife('minutes');
  return (await get(`/products/${encodeURIComponent(slug)}/reviews?limit=10`)) ?? [];
}

export async function getArtists() {
  'use cache';
  cacheLife('minutes');
  cacheTag('artists');
  return (await get('/artists?limit=24')) ?? [];
}

export async function getArtist(slug) {
  'use cache';
  cacheLife('minutes');
  cacheTag('artists', `artist:${slug}`);
  return get(`/artists/${encodeURIComponent(slug)}`, { required: true });
}

export async function getArtistReviews(slug) {
  'use cache';
  cacheLife('minutes');
  return (await get(`/artists/${encodeURIComponent(slug)}/reviews?limit=10`)) ?? [];
}

export async function getPolicies() {
  'use cache';
  cacheLife('hours');
  return get('/policies');
}

/** All approved product + artist slugs for the sitemap. */
export async function getSitemapEntries() {
  'use cache';
  cacheLife('hours');
  const products = [];
  for (let page = 1; page <= 20; page++) {
    const rows = await get(`/products?limit=50&page=${page}`);
    if (!rows?.length) break;
    products.push(...rows);
    if (rows.length < 50) break;
  }
  const artists = (await get('/artists?limit=50')) ?? [];
  return { products: products.map((p) => p.slug), artists: artists.map((a) => a.slug) };
}
