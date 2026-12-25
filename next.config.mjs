const isDev = process.env.NODE_ENV !== 'production';

/** Origin of a configured URL, e.g. a custom auth domain or a regional
 * Realtime Database URL, so the CSP allows exactly the project in use. */
function originOf(value, protocol = 'https:') {
    if (!value) return null;
    try {
        const url = new URL(value.includes('://') ? value : `${protocol}//${value}`);
        return url.origin;
    } catch {
        return null;
    }
}

const databaseOrigin = originOf(process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL);
const authDomainOrigin = originOf(process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN);

// Realtime Database: US databases live on *.firebaseio.com, others on
// *.firebasedatabase.app. It talks over WebSockets and falls back to
// long-polling via <script> tags, so it needs both connect-src and script-src.
const firebaseDbHosts = [
    'https://*.firebaseio.com',
    'https://*.firebasedatabase.app',
    databaseOrigin,
].filter(Boolean);
const firebaseDbSockets = ['wss://*.firebaseio.com', 'wss://*.firebasedatabase.app'];
if (databaseOrigin) firebaseDbSockets.push(databaseOrigin.replace(/^http/, 'ws'));

const csp = [
    "default-src 'self'",
    // 'unsafe-inline' is required by Next.js' inline bootstrap scripts without
    // a nonce setup; 'wasm-unsafe-eval' by the zbar barcode engine.
    `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' ${isDev ? "'unsafe-eval' " : ''}${firebaseDbHosts.join(' ')}`,
    `connect-src 'self' ${firebaseDbHosts.join(' ')} ${firebaseDbSockets.join(' ')} https://identitytoolkit.googleapis.com https://securetoken.googleapis.com${isDev ? ' ws: http://127.0.0.1:* http://localhost:*' : ''}`,
    "img-src 'self' data: blob:",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "media-src 'self' blob: mediastream:",
    "worker-src 'self' blob:",
    // The database hosts are here for long-polling, which uses a hidden frame.
    `frame-src 'self' ${firebaseDbHosts.join(' ')} https://*.firebaseapp.com https://*.web.app${authDomainOrigin ? ` ${authDomainOrigin}` : ''}`,
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
].join('; ');

const securityHeaders = [
    // Set CSP_REPORT_ONLY=true to try the policy without enforcing it (e.g.
    // with a custom Firebase setup), then check the browser console.
    {
        key: process.env.CSP_REPORT_ONLY === 'true' ? 'Content-Security-Policy-Report-Only' : 'Content-Security-Policy',
        value: csp,
    },
    {key: 'X-Frame-Options', value: 'DENY'},
    {key: 'X-Content-Type-Options', value: 'nosniff'},
    {key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin'},
    {key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()'},
    {key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains'},
];

/** @type {import('next').NextConfig} */
const nextConfig = {
    reactStrictMode: true,
    poweredByHeader: false,
    experimental: {
        optimizePackageImports: ['lucide-react'],
    },
    async headers() {
        return [
            {source: '/:path*', headers: securityHeaders},
            {
                // Always revalidate the service worker so fixes reach devices.
                source: '/sw.js',
                headers: [{key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate'}],
            },
        ];
    },
};

export default nextConfig;
