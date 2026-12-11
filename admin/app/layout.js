import localFont from 'next/font/local';
import { Providers } from '@/components/providers';
import './globals.css';

const dmSans = localFont({
  src: './fonts/dm-sans.woff2',
  variable: '--font-dm-sans',
  weight: '100 1000',
  display: 'swap',
});
const playfair = localFont({
  src: './fonts/playfair.woff2',
  variable: '--font-playfair',
  weight: '400 900',
  display: 'swap',
});

// Admin is private: never indexed, never linked from the customer site.
export const metadata = {
  title: { default: 'Sanwaar Admin', template: '%s · Sanwaar Admin' },
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: { index: false, follow: false },
  },
};

export const viewport = { themeColor: '#fcfaf6', colorScheme: 'light' };

export default function RootLayout({ children }) {
  return (
    <html
      lang="en-IN"
      className={`${dmSans.variable} ${playfair.variable} scroll-pt-18 [--muted:#f3eee8]`}
    >
      <body className="min-h-dvh">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
