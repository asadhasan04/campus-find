import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: [
    '@campus-find/design-system',
    '@campus-find/shared',
    '@campus-find/types',
    '@campus-find/validation',
  ],
};

export default nextConfig;
