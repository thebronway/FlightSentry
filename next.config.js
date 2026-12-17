/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: 'standalone',
  experimental: {
    instrumentationHook: true,
    serverComponentsExternalPackages: [
      'better-sqlite3',
      'imapflow',
      'mailparser',
      'node-ical',
      'aviation-codes',
    ],
    outputFileTracingIncludes: {
      '/api/**': [
        './node_modules/node-ical/**/*',
        './node_modules/temporal-polyfill/**/*',
        './node_modules/aviation-codes/**/*',
      ],
    },
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          {
            key: 'Content-Security-Policy',
            value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
          },
        ],
      },
    ];
  },
};

module.exports = nextConfig;