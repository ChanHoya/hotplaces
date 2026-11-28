import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { fetchNaverListDataset, NaverListError } from '@/lib/naver-server';
import { deleteSharedTheme, readSharedThemes, upsertSharedTheme } from '@/lib/theme-store';
import { BUILTIN_THEMES } from '@/store/useAppStore';
import { ThemeCategory, ThemeTabEntry } from '@/types/place';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

export async function GET() {
  try {
    const result = await readSharedThemes();
    return NextResponse.json(result, { headers: NO_STORE_HEADERS });
  } catch {
    return NextResponse.json(
      { error: '공유 테마 목록을 불러오는 중 오류가 발생했습니다.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(request: NextRequest) {
  let body: { input?: string; customName?: string; themeCategory?: ThemeCategory };
  try {
    body = (await request.json()) as {
      input?: string;
      customName?: string;
      themeCategory?: ThemeCategory;
    };
  } catch {
    return NextResponse.json(
      { error: '잘못된 요청 형식입니다.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const input = (body?.input || '').trim();
  const customName = (body?.customName || '').trim();

  try {
    const dataset = await fetchNaverListDataset(input);
    const builtinMatch = BUILTIN_THEMES.find((t) => t.id === dataset.meta.shareId);
    const effectiveName = customName || dataset.meta.folderName || '새 테마 리스트';
    const isAutoTravel =
      dataset.meta.totalCount > 0 &&
      (dataset.meta.categoryGroupCounts.TRAVEL >= dataset.meta.totalCount * 0.35 ||
        /드라이브|여행|관광|명소|캠핑|차박|나들이|코스|수목원|공원/.test(effectiveName));

    const resolvedCategory: ThemeCategory =
      body.themeCategory === 'food' ||
      body.themeCategory === 'travel' ||
      body.themeCategory === 'mixed'
        ? body.themeCategory
        : isAutoTravel
          ? 'travel'
          : 'food';

    const theme: ThemeTabEntry = builtinMatch
      ? {
          ...builtinMatch,
          name: dataset.meta.folderName || builtinMatch.name,
          memo: dataset.meta.memo ?? builtinMatch.memo,
          externalLink: dataset.meta.externalLink ?? builtinMatch.externalLink,
          count: dataset.meta.totalCount,
        }
      : {
          id: dataset.meta.shareId,
          name: effectiveName,
          memo: dataset.meta.memo,
          sourceUrl: dataset.meta.sourceUrl || (/^https?:\/\//i.test(input) ? input : undefined),
          externalLink: dataset.meta.externalLink,
          isBuiltin: false,
          isStatic: false,
          count: dataset.meta.totalCount,
          themeCategory: resolvedCategory,
        };

    const { themes, storage } = await upsertSharedTheme(theme);

    return NextResponse.json(
      { theme, dataset, themes, storage },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: unknown) {
    if (err instanceof NaverListError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.status, headers: NO_STORE_HEADERS }
      );
    }
    return NextResponse.json(
      { error: '테마 리스트를 서버에 저장하는 중 오류가 발생했습니다.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const id = (request.nextUrl.searchParams.get('id') || '').trim();
  if (!id) {
    return NextResponse.json(
      { error: '삭제할 테마 ID가 필요합니다.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const { themes, storage } = await deleteSharedTheme(id);
    return NextResponse.json({ themes, storage }, { headers: NO_STORE_HEADERS });
  } catch {
    return NextResponse.json(
      { error: '테마 삭제 중 오류가 발생했습니다.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
