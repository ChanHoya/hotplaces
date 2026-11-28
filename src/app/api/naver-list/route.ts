import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { fetchNaverListDataset, NaverListError } from '@/lib/naver-server';

export async function GET(request: NextRequest) {
  const input =
    request.nextUrl.searchParams.get('input') ||
    request.nextUrl.searchParams.get('url') ||
    request.nextUrl.searchParams.get('shareId') ||
    '';

  try {
    const dataset = await fetchNaverListDataset(input);
    return NextResponse.json(dataset, {
      headers: {
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
      },
    });
  } catch (err: unknown) {
    if (err instanceof NaverListError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: '네이버 지도 API 처리 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}
