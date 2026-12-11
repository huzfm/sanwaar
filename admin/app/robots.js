/** Block all crawlers on the admin app. */
export default function robots() {
  return { rules: [{ userAgent: '*', disallow: '/' }] };
}
