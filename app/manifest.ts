import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Elit Tahmin Master Ligi',
    short_name: 'ETM Ligi',
    description: 'Elit Tahmin Master Ligi Canlı Skor, Tahmin ve Dünya Ligleri Merkezi',
    start_url: '/canli',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#050b14',
    theme_color: '#050b14',
    categories: ['sports', 'entertainment'],
    icons: [
      {
        src: '/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any'
      },
      {
        src: '/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any'
      },
      {
        src: '/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable'
      }
    ]
  };
}