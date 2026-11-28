import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: '수도권 맛집 스튜디오',
    short_name: '수도권맛집',
    description: '경기·인천 드라이브 맛집 & 카페 큐레이션 지도 웹앱',
    start_url: '/',
    display: 'standalone',
    background_color: '#121214',
    theme_color: '#121214',
    icons: [
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
      },
    ],
  };
}
