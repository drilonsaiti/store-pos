import type {Metadata, Viewport} from 'next';
import {Golos_Text, Sofia_Sans_Condensed} from 'next/font/google';
import {Providers} from '@/components/providers';
import {RegisterServiceWorker} from '@/components/pwa/register-service-worker';
import './globals.css';

// Golos Text covers Albanian and Macedonian in one design. Sofia Sans is only
// for prices: its Cyrillic uses Bulgarian letter shapes, which look wrong in
// Macedonian. `subsets` picks what loads first; the rest loads when needed.
const sans = Golos_Text({subsets: ['latin', 'cyrillic'], variable: '--font-sans', display: 'swap'});
const price = Sofia_Sans_Condensed({subsets: ['latin'], variable: '--font-price', display: 'swap'});

export const metadata: Metadata = {
    title: {
        default: 'Store Console — Inventory & POS',
        template: '%s · Store Console',
    },
    description: 'Store management and point-of-sale system with barcode scanning.',
    manifest: '/manifest.json',
    icons: {icon: '/icon.svg'},
    appleWebApp: {capable: true, statusBarStyle: 'default', title: 'Store Console'},
};

export const viewport: Viewport = {
    width: 'device-width',
    initialScale: 1,
    // No maximumScale: pinch-zoom must stay available (WCAG 1.4.4). Inputs
    // use 16px text on mobile, so iOS doesn't auto-zoom on focus anyway.
    viewportFit: 'cover',
    themeColor: [
        {media: '(prefers-color-scheme: light)', color: '#f4f6f5'},
        {media: '(prefers-color-scheme: dark)', color: '#0f1413'},
    ],
};

export default function RootLayout({children}: { children: React.ReactNode }) {
    return (
        <html lang="en" suppressHydrationWarning>
        <body className={`${sans.variable} ${price.variable} font-sans antialiased`}>
        <Providers>{children}</Providers>
        <RegisterServiceWorker/>
        </body>
        </html>
    );
}
