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
  naverSid: string;
  name?: string;
  available?: boolean;
  mismatchDetails?: string[];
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

  const sid = encodeURIComponent(item.naverSid);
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
    manualOverride?: { naverSid?: string; status?: 'OPEN' | 'CLOSED'; reason?: string };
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
    if (body?.manualOverride?.naverSid) {
      const sid = String(body.manualOverride.naverSid).trim();
      const status = body.manualOverride.status === 'CLOSED' ? 'CLOSED' : 'OPEN';
      const reason =
        body.manualOverride.reason?.trim() ||
        (status === 'CLOSED' ? '사용자 폐업 신고' : '사용자 정상 복구');

      const { records, storage } = await mergeAuditRecords(
        {
          [sid]: {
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
      .filter((p) => p && typeof p.naverSid === 'string' && /^[0-9a-zA-Z_-]{3,40}$/.test(p.naverSid))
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
        slice.map(async (item) => ({
          sid: item.naverSid,
          record: await checkSinglePlace(item),
        }))
      );
      for (const { sid, record } of settled) {
        updates[sid] = record;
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
