import { isPracticeSite } from './src/shared/practiceSite.js';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // The browser cannot read the server's settings, so the build tells it.
  env: {
    NEXT_PUBLIC_PRACTICE_SITE: isPracticeSite(process.env) ? 'on' : '',
  },
  cacheComponents: false,
  partialPrefetching: false,
  async headers() {
    return [
      {
        source: '/reset-password/:path*',
        headers: [
          {
            key: 'Referrer-Policy',
            value: 'no-referrer',
          },
        ],
      },
      {
        source: '/pay/:path*',
        headers: [
          {
            key: 'Referrer-Policy',
            value: 'no-referrer',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
