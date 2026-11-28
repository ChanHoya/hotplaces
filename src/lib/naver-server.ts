import {
  ALLOWED_NAVER_HOSTS,
  extractShareIdFromText,
  normalizeNaverBookmarkPayload,
} from '@/lib/naver-parser';
import { PlacesDataset } from '@/types/place';

const REQUEST_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Accept-Language': 'ko-KR,ko;q=0.9',
};

export class NaverListError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export async function fetchNaverListDataset(rawInput: string): Promise<PlacesDataset> {
  const input = (rawInput || '').trim();
  if (!input) {
    throw new NaverListError('네이버 지도 공유 리스트 URL 또는 shareId를 입력해 주세요.', 400);
  }

  let shareId: string | null = null;
  let sourceUrl: string | undefined;

  if (/^https?:\/\//i.test(input)) {
    let parsed: URL;
    try {
      parsed = new URL(input);
    } catch {
      throw new NaverListError('올바른 URL 형식이 아닙니다.', 400);
    }

    if (!ALLOWED_NAVER_HOSTS.has(parsed.hostname)) {
      throw new NaverListError(
        '허용된 네이버 지도 도메인(naver.me, map.naver.com)만 불러올 수 있습니다.',
        400
      );
    }

    sourceUrl = parsed.toString();
    shareId = extractShareIdFromText(sourceUrl);

    if (!shareId || parsed.hostname === 'naver.me') {
      let finalUrl: URL;
      try {
        const redirectRes = await fetch(sourceUrl, {
          redirect: 'follow',
          headers: REQUEST_HEADERS,
        });
        finalUrl = new URL(redirectRes.url);
      } catch {
        throw new NaverListError('단축 URL(naver.me)을 확인하는 중 오류가 발생했습니다.', 502);
      }

      if (!ALLOWED_NAVER_HOSTS.has(finalUrl.hostname)) {
        throw new NaverListError(
          '리다이렉트된 주소가 허용된 네이버 지도 도메인이 아닙니다.',
          400
        );
      }
      shareId = extractShareIdFromText(finalUrl.toString()) || shareId;
    }
  } else {
    shareId = extractShareIdFromText(input);
  }

  if (!shareId) {
    throw new NaverListError(
      '유효한 네이버 지도 공유 리스트 링크(naver.me 또는 map.naver.com/p/favorite/.../folder/...)를 입력해 주세요.',
      400
    );
  }

  const bookmarkEndpoint = `https://pages.map.naver.com/save-pages/api/maps-bookmark/v3/shares/${encodeURIComponent(
    shareId
  )}/bookmarks?start=0&limit=5000&sort=lastUseTime`;

  let apiRes: Response;
  try {
    apiRes = await fetch(bookmarkEndpoint, {
      headers: {
        ...REQUEST_HEADERS,
        Referer: 'https://map.naver.com/',
        Accept: 'application/json',
      },
      cache: 'no-store',
    });
  } catch {
    throw new NaverListError('네이버 지도 API 통신 중 오류가 발생했습니다.', 502);
  }

  if (!apiRes.ok) {
    throw new NaverListError(
      `네이버 지도 리스트를 불러오지 못했습니다 (HTTP ${apiRes.status}).`,
      apiRes.status === 404 ? 404 : 502
    );
  }

  const contentType = apiRes.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new NaverListError('비공개 폴더이거나 지원되지 않는 네이버 지도 리스트 형식입니다.', 404);
  }

  const payload = await apiRes.json();
  const dataset = normalizeNaverBookmarkPayload(payload, shareId, sourceUrl);

  if (dataset.places.length === 0) {
    throw new NaverListError('불러온 리스트에 표시할 수 있는 공개 장소가 없습니다.', 404);
  }

  return dataset;
}
