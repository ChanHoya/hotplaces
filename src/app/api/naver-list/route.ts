import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import {
  ALLOWED_NAVER_HOSTS,
  extractShareIdFromText,
  normalizeNaverBookmarkPayload,
} from '@/lib/naver-parser';

const REQUEST_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Accept-Language': 'ko-KR,ko;q=0.9',
};

export async function GET(request: NextRequest) {
  const input = (
    request.nextUrl.searchParams.get('input') ||
    request.nextUrl.searchParams.get('url') ||
    request.nextUrl.searchParams.get('shareId') ||
    ''
  ).trim();

  if (!input) {
    return NextResponse.json(
      { error: '네이버 지도 공유 리스트 URL 또는 shareId를 입력해 주세요.' },
      { status: 400 }
    );
  }

  let shareId: string | null = null;
  let sourceUrl: string | undefined;

  if (/^https?:\/\//i.test(input)) {
    let parsed: URL;
    try {
      parsed = new URL(input);
    } catch {
      return NextResponse.json(
        { error: '올바른 URL 형식이 아닙니다.' },
        { status: 400 }
      );
    }

    if (!ALLOWED_NAVER_HOSTS.has(parsed.hostname)) {
      return NextResponse.json(
        { error: '허용된 네이버 지도 도메인(naver.me, map.naver.com)만 불러올 수 있습니다.' },
        { status: 400 }
      );
    }

    sourceUrl = parsed.toString();
    shareId = extractShareIdFromText(sourceUrl);

    if (!shareId || parsed.hostname === 'naver.me') {
      try {
        const redirectRes = await fetch(sourceUrl, {
          redirect: 'follow',
          headers: REQUEST_HEADERS,
        });
        const finalUrl = new URL(redirectRes.url);
        if (!ALLOWED_NAVER_HOSTS.has(finalUrl.hostname)) {
          return NextResponse.json(
            { error: '리다이렉트된 주소가 허용된 네이버 지도 도메인이 아닙니다.' },
            { status: 400 }
          );
        }
        shareId = extractShareIdFromText(finalUrl.toString()) || shareId;
      } catch {
        return NextResponse.json(
          { error: '단축 URL(naver.me)을 확인하는 중 오류가 발생했습니다.' },
          { status: 502 }
        );
      }
    }
  } else {
    shareId = extractShareIdFromText(input);
  }

  if (!shareId) {
    return NextResponse.json(
      {
        error:
          '유효한 네이버 지도 공유 리스트 링크(naver.me 또는 map.naver.com/p/favorite/.../folder/...)를 입력해 주세요.',
      },
      { status: 400 }
    );
  }

  const bookmarkEndpoint = `https://pages.map.naver.com/save-pages/api/maps-bookmark/v3/shares/${encodeURIComponent(
    shareId
  )}/bookmarks?start=0&limit=5000&sort=lastUseTime`;

  try {
    const apiRes = await fetch(bookmarkEndpoint, {
      headers: {
        ...REQUEST_HEADERS,
        Referer: 'https://map.naver.com/',
        Accept: 'application/json',
      },
    });

    if (!apiRes.ok) {
      return NextResponse.json(
        { error: `네이버 지도 리스트를 불러오지 못했습니다 (HTTP ${apiRes.status}).` },
        { status: apiRes.status === 404 ? 404 : 502 }
      );
    }

    const contentType = apiRes.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return NextResponse.json(
        { error: '비공개 폴더이거나 지원되지 않는 네이버 지도 리스트 형식입니다.' },
        { status: 404 }
      );
    }

    const payload = await apiRes.json();
    const dataset = normalizeNaverBookmarkPayload(payload, shareId, sourceUrl);

    if (dataset.places.length === 0) {
      return NextResponse.json(
        { error: '불러온 리스트에 표시할 수 있는 공개 장소가 없습니다.' },
        { status: 404 }
      );
    }

    return NextResponse.json(dataset, {
      headers: {
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
      },
    });
  } catch {
    return NextResponse.json(
      { error: '네이버 지도 API 통신 중 오류가 발생했습니다.' },
      { status: 502 }
    );
  }
}
