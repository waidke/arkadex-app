import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'assets.tcgdex.net',
        port: '',
        pathname: '/id/SV/**',
      },
    ],
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 768, 1024, 1200],
    imageSizes: [256, 384, 512],
    minimumCacheTTL: 2592000,
    qualities: [75, 90],
  },
};

export default nextConfig;
