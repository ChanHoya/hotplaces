import type { Metadata, Viewport } from 'next';
import { Noto_Sans_KR } from 'next/font/google';
import './globals.css';

const notoSansKr = Noto_Sans_KR({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-noto-sans-kr',
  display: 'swap',
});

export const metadata: Metadata = {
  title: '수도권 맛집 스튜디오 | 경기·인천 드라이브 맛집 & 카페 가이드',
  description:
    '네이버 지도 공유 리스트 기반 수도권(경기·인천) 434개 엄선 맛집·카페·나들이 스팟을 한눈에 탐색하고 길찾기까지 연결하는 스튜디오 웹앱',
  openGraph: {
    title: '수도권 맛집 스튜디오 | 경기·인천 맛집 & 카페 434선',
    description:
      '지도 전체 조망·카테고리 즉시 필터·근처 카페 코스 추천·네이버·카카오·티맵 원클릭 길찾기',
    type: 'website',
    locale: 'ko_KR',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#121214',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" className={`${notoSansKr.variable} dark h-full antialiased`}>
      <body className="h-full bg-[#121214] font-sans text-[#F4F4F5]">{children}</body>
    </html>
  );
}
