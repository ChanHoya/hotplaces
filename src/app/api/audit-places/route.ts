import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { mergeAuditRecords, readAuditMap } from '@/lib/audit-store';
import { AuditRecord } from '@/types/place';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

const MOBILE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

interface AuditInputItem {
  auditKey?: string;
  naverSid?: string;
  name?: string;
  lat?: number;
  lng?: number;
  available?: boolean;
  mismatchDetails?: string[];
}

function normalizeFuzzyName(str: string): string {
  return (str || '').toLowerCase().replace(/[\s()[\]·\-_&]/g, '');
}

async function checkNonNaverViaKakao(item: AuditInputItem, now: string): Promise<AuditRecord> {
  const apiKey = process.env.KAKAO_REST_API_KEY?.trim();
  if (!apiKey || !item.name) {
    return {
      status: 'SUSPECT',
      reason: '수동 확인 필요 (네이버 ID 없음)',
      checkedAt: now,
    };
  }

  try {
    const url = new URL('https://dapi.kakao.com/v2/local/search/keyword.json');
    url.searchParams.set('query', item.name);
    if (typeof item.lng === 'number' && typeof item.lat === 'number') {
      url.searchParams.set('x', String(item.lng));
      url.searchParams.set('y', String(item.lat));
      url.searchParams.set('radius', '450');
    }
    url.searchParams.set('size', '5');

    const res = await fetch(url, {
      headers: { Authorization: `KakaoAK ${apiKey}` },
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      return {
        status: 'SUSPECT',
        reason: `카카오 응답 이상 (HTTP ${res.status})`,
        checkedAt: now,
      };
    }

    const data = (await res.json()) as { documents?: Array<{ place_name?: string }> };
    const docs = Array.isArray(data?.documents) ? data.documents : [];
    const targetNorm = normalizeFuzzyName(item.name);
    const matched = docs.some((d) => {
      const dn = normalizeFuzzyName(d.place_name || '');
      return dn === targetNorm || dn.includes(targetNorm) || targetNorm.includes(dn);
    });

    if (matched) {
      return {
        status: 'OPEN',
        reason: '카카오 로컬 정상 확인',
        checkedAt: now,
      };
    }

    return {
      status: 'CLOSED',
      reason: '카카오 로컬 미검색 · 폐업/이전 의심',
      checkedAt: now,
    };
  } catch {
    return {
      status: 'SUSPECT',
      reason: '응답 지연 · 재확인 필요',
      checkedAt: now,
    };
  }
}

async function checkSinglePlace(item: AuditInputItem): Promise<AuditRecord> {
  const now = new Date().toISOString();

  if (item.available === false || item.mismatchDetails?.includes('UNAVAILABLE')) {
    return {
      status: 'CLOSED',
      reason: '네이버 북마크 폐업/삭제 표시',
      checkedAt: now,
    };
  }

  const rawSid = (item.naverSid || '').trim();
  if (!rawSid || !/^\d{5,15}$/.test(rawSid)) {
    return checkNonNaverViaKakao(item, now);
  }

  const sid = encodeURIComponent(rawSid);
  try {
    const res = await fetch(`https://m.place.naver.com/place/${sid}/home`, {
      redirect: 'follow',
      headers: {
        'User-Agent': MOBILE_UA,
        'Accept-Language': 'ko-KR,ko;q=0.9',
      },
      signal: AbortSignal.timeout(6000),
    });

    if (res.status === 404 || res.status === 410) {
      return {
        status: 'CLOSED',
        reason: `네이버 플레이스 미존재 (HTTP ${res.status})`,
        checkedAt: now,
      };
    }

    const html = await res.text();
    const isClosedShell =
      /찾을 수 없|존재하지 않|삭제된 페이지|폐업|영업종료/.test(html) && html.length < 280000;

    if (isClosedShell) {
      return {
        status: 'CLOSED',
        reason: '네이버 플레이스 미존재/폐업 확인',
        checkedAt: now,
      };
    }

    if (res.ok) {
      return {
        status: 'OPEN',
        reason: '네이버 플레이스 정상 확인',
        checkedAt: now,
      };
    }

    return {
      status: 'SUSPECT',
      reason: `응답 이상 (HTTP ${res.status})`,
      checkedAt: now,
    };
  } catch {
    return {
      status: 'SUSPECT',
      reason: '응답 지연 · 재확인 필요',
      checkedAt: now,
    };
  }
}

export async function GET() {
  try {
    const result = await readAuditMap();
    return NextResponse.json(result, { headers: NO_STORE_HEADERS });
  } catch {
    return NextResponse.json(
      { error: '폐업 점검 이력을 불러오지 못했습니다.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(request: NextRequest) {
  let body: {
    manualOverride?: {
      auditKey?: string;
      naverSid?: string;
      status?: 'OPEN' | 'CLOSED';
      reason?: string;
    };
    places?: AuditInputItem[];
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { error: '잘못된 요청 형식입니다.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const overrideKey = (body?.manualOverride?.auditKey || body?.manualOverride?.naverSid || '').trim();
    if (overrideKey) {
      const status = body.manualOverride!.status === 'CLOSED' ? 'CLOSED' : 'OPEN';
      const reason =
        body.manualOverride!.reason?.trim() ||
        (status === 'CLOSED' ? '사용자 폐업 신고' : '사용자 정상 복구');

      const { records, storage } = await mergeAuditRecords(
        {
          [overrideKey]: {
            status,
            reason,
            checkedAt: new Date().toISOString(),
            manual: true,
          },
        },
        true
      );
      return NextResponse.json({ records, storage }, { headers: NO_STORE_HEADERS });
    }

    const rawPlaces = Array.isArray(body?.places) ? body.places : [];
    const batch = rawPlaces
      .map((p) => ({
        item: p,
        key: (p?.auditKey || p?.naverSid || '').trim(),
      }))
      .filter(({ key }) => /^[0-9a-zA-Z_-]{3,64}$/.test(key))
      .slice(0, 25);

    if (batch.length === 0) {
      return NextResponse.json(
        { error: '점검할 장소 목록이 비어 있습니다.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const updates: Record<string, AuditRecord> = {};
    const CONCURRENCY = 5;
    for (let i = 0; i < batch.length; i += CONCURRENCY) {
      const slice = batch.slice(i, i + CONCURRENCY);
      const settled = await Promise.all(
        slice.map(async ({ item, key }) => ({
          key,
          record: await checkSinglePlace(item),
        }))
      );
      for (const { key, record } of settled) {
        updates[key] = record;
      }
    }

    const { records, storage } = await mergeAuditRecords(updates, false);
    return NextResponse.json({ checked: updates, records, storage }, { headers: NO_STORE_HEADERS });
  } catch {
    return NextResponse.json(
      { error: '폐업 점검 처리 중 오류가 발생했습니다.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
