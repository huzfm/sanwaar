import localFont from 'next/font/local';
import { Providers } from '@/components/providers';
import { Suspense } from 'react';
import { SiteHeader, SiteHeaderFallback } from '@/components/site/header';
import { SiteFooter } from '@/components/site/footer';
import './globals.css';

const manrope = localFont({
  src: './fonts/manrope.woff2',
  variable: '--font-manrope',
  weight: '200 800',
  display: 'swap',
});
const playfair = localFont({
  src: './fonts/playfair.woff2',
  variable: '--font-playfair',
  weight: '400 900',
  display: 'swap',
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';

export const metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: 'Sanwaar — Bridal wear to buy or rent', template: '%s · Sanwaar' },
  description:
    'Buy or rent verified bridal lehengas, sherwanis and more, and book makeup artists and hairstylists for your big day.',
  applicationName: 'Sanwaar',
  openGraph: { type: 'website', siteName: 'Sanwaar', locale: 'en_IN' },
  twitter: { card: 'summary_large_image' },
};

export const viewport = {
  themeColor: '#fcfaf6',
  colorScheme: 'light',
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en-IN"
      className={`${manrope.variable} ${playfair.variable} scroll-pt-34 [--radius:0.25rem]`}
    >
      <body className="flex min-h-dvh flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:shadow-soft"
        >
          Skip to content
        </a>
        <Providers>
          <Suspense fallback={<SiteHeaderFallback />}>
            <SiteHeader />
          </Suspense>
          <main id="main" className="flex-1">
            {children}
          </main>
          <SiteFooter />
        </Providers>
      </body>
    </html>
  );
}
