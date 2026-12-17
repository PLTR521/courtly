import type { MetadataRoute } from 'next';
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'COURTLY 실내 테니스', short_name: 'COURTLY', lang: 'ko', start_url: '/', scope: '/', display: 'standalone',
    background_color: '#f8f5ed', theme_color: '#f8f5ed',
    icons: [
      { src: '/assets/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/assets/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    ],
  };
}
