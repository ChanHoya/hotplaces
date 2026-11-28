import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import {
  buildMergedCatchtableDataset,
  CatchtableImportItem,
  geocodeCatchtableImports,
  parseCatchtableImportText,
} from '@/lib/catchtable-server';
import {
  deleteCustomCatchtablePlace,
  readCustomCatchtablePlaces,
  upsertCustomCatchtablePlaces,
} from '@/lib/catchtable-store';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

export async function GET() {
  try {
    const { places, storage } = await readCustomCatchtablePlaces();
    const dataset = buildMergedCatchtableDataset(places);
    return NextResponse.json(
      { dataset, customCount: places.length, storage },
      { headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: '캐치테이블 목록을 불러오지 못했습니다.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(request: NextRequest) {
  let body: {
    text?: string;
    items?: CatchtableImportItem[];
    defaultThemeBadges?: string[];
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { error: '잘못된 요청 형식입니다.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const apiKey = process.env.KAKAO_REST_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: '서버에 KAKAO_REST_API_KEY가 설정되어 있지 않아 자동 위치 변환을 실행할 수 없습니다.' },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  const defaultBadges = Array.isArray(body?.defaultThemeBadges)
    ? body.defaultThemeBadges.map(String).filter(Boolean)
    : ['캐치테이블'];

  const items = Array.isArray(body?.items) && body.items.length > 0
    ? body.items
    : parseCatchtableImportText(body?.text || '', defaultBadges);

  if (items.length === 0) {
    return NextResponse.json(
      { error: '등록할 업소 목록이 비어 있습니다. "상호명, 지역" 형식으로 입력해 주세요.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const { places: geocoded, failed } = await geocodeCatchtableImports(items, apiKey);
    if (geocoded.length === 0) {
      return NextResponse.json(
        {
          error: '카카오맵에서 일치하는 업소를 찾지 못했습니다. 지역명(예: 서울 강남구)을 함께 입력해 주세요.',
          failed,
        },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const { places: allCustom, storage } = await upsertCustomCatchtablePlaces(geocoded);
    const dataset = buildMergedCatchtableDataset(allCustom);

    return NextResponse.json(
      {
        dataset,
        addedCount: geocoded.length,
        failed,
        storage,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: '캐치테이블 일괄 등록 처리 중 오류가 발생했습니다.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const id = (request.nextUrl.searchParams.get('id') || '').trim();
  if (!id) {
    return NextResponse.json(
      { error: '삭제할 업소 ID가 필요합니다.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const { places: allCustom, storage } = await deleteCustomCatchtablePlace(id);
    const dataset = buildMergedCatchtableDataset(allCustom);
    return NextResponse.json({ dataset, storage }, { headers: NO_STORE_HEADERS });
  } catch {
    return NextResponse.json(
      { error: '업소 삭제 중 오류가 발생했습니다.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
