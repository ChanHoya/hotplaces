import rawCatchtableDataset from '@/data/catchtable-places.json';
import { normalizeRegion } from '@/lib/naver-parser';
import { CategoryGroup, Place, PlacesDataset } from '@/types/place';

export interface CatchtableImportItem {
  name: string;
  regionHint?: string;
  themeBadges?: string[];
  chefName?: string;
  catchtableUrl?: string;
}

interface KakaoLocalDocument {
  id: string;
  place_name: string;
  category_name: string;
  category_group_code: string;
  phone: string;
  address_name: string;
  road_address_name: string;
  x: string;
  y: string;
  place_url: string;
}

const staticCatchtableDataset = rawCatchtableDataset as PlacesDataset;

function normalizeFuzzyName(str: string): string {
  return (str || '').toLowerCase().replace(/[\s()[\]·\-_&]/g, '');
}

function formatSubCategory(categoryName: string): string {
  const parts = (categoryName || '')
    .split('>')
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0];
  return parts.slice(-2).join(' > ');
}

function splitCsvLine(line: string): string[] {
  const delimiter = line.includes('\t') ? '\t' : line.includes('|') ? '|' : ',';
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseCatchtableImportText(
  rawText: string,
  defaultThemeBadges: string[] = ['캐치테이블']
): CatchtableImportItem[] {
  const lines = (rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));

  const items: CatchtableImportItem[] = [];
  const normalizedDefaults = defaultThemeBadges.map((b) => b.trim()).filter(Boolean);

  for (let idx = 0; idx < lines.length; idx += 1) {
    const cols = splitCsvLine(lines[idx]);
    const name = (cols[0] || '').trim();
    if (!name) continue;

    if (
      idx === 0 &&
      /^(상호|상호명|이름|매장명|식당명|name)$/i.test(name.replace(/\s+/g, ''))
    ) {
      continue;
    }

    const regionHint = (cols[1] || '').trim() || undefined;
    const rawThemes = (cols[2] || '').trim();
    const rowBadges = rawThemes
      ? rawThemes
          .split(/[;/|]/)
          .map((t) => t.trim())
          .filter(Boolean)
      : [];

    const themeBadges = Array.from(
      new Set(rowBadges.length > 0 ? rowBadges : normalizedDefaults)
    );
    const chefName = (cols[3] || '').trim() || undefined;
    const rawUrl = (cols[4] || '').trim();
    const catchtableUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : undefined;

    items.push({
      name,
      regionHint,
      themeBadges: themeBadges.length > 0 ? themeBadges : ['캐치테이블'],
      chefName,
      catchtableUrl,
    });
  }

  return items;
}

function scoreKakaoDoc(doc: KakaoLocalDocument, item: CatchtableImportItem): number {
  const targetNorm = normalizeFuzzyName(item.name);
  const docNorm = normalizeFuzzyName(doc.place_name);
  const addr = `${doc.road_address_name || ''} ${doc.address_name || ''}`;
  const regionTokens = (item.regionHint || '').split(/\s+/).filter(Boolean);

  let score = 0;
  if (docNorm === targetNorm) score += 120;
  else if (docNorm.includes(targetNorm) || targetNorm.includes(docNorm)) score += 65;

  if (doc.category_group_code === 'FD6' || doc.category_group_code === 'CE7') score += 45;
  else if (/음식점|카페|술집|베이커리/.test(doc.category_name || '')) score += 20;

  let regionMatches = 0;
  for (const tok of regionTokens) {
    const bare = tok.replace(/(특별시|광역시|특별자치도|시|군|구|동)$/, '');
    if (addr.includes(tok) || (bare.length >= 2 && addr.includes(bare))) {
      score += 40;
      regionMatches += 1;
    }
  }
  if (regionTokens.length > 0 && regionMatches === 0) {
    score -= 60;
  }

  return score;
}

async function searchKakao(query: string, apiKey: string): Promise<KakaoLocalDocument[]> {
  const url = new URL('https://dapi.kakao.com/v2/local/search/keyword.json');
  url.searchParams.set('query', query);
  url.searchParams.set('size', '5');
  const res = await fetch(url, {
    headers: { Authorization: `KakaoAK ${apiKey}` },
    cache: 'no-store',
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) {
    throw new Error(`카카오 로컬 검색 실패 (HTTP ${res.status})`);
  }
  const data = (await res.json()) as { documents?: KakaoLocalDocument[] };
  return Array.isArray(data?.documents) ? data.documents : [];
}

async function geocodeSingleImport(
  item: CatchtableImportItem,
  apiKey: string,
  timestamp: number
): Promise<Place | null> {
  const firstQuery = `${item.regionHint || ''} ${item.name}`.trim();
  let docs = await searchKakao(firstQuery, apiKey);
  if (docs.length === 0 && item.regionHint) {
    docs = await searchKakao(item.name, apiKey);
  }
  if (docs.length === 0) return null;

  let best: KakaoLocalDocument | null = null;
  let bestScore = -Infinity;
  for (const doc of docs) {
    const lat = Number(doc.y);
    const lng = Number(doc.x);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 32 || lat > 39 || lng < 124 || lng > 132) {
      continue;
    }
    const sc = scoreKakaoDoc(doc, item);
    if (sc > bestScore) {
      bestScore = sc;
      best = doc;
    }
  }

  if (!best || bestScore <= -20) return null;

  const lat = Number(best.y);
  const lng = Number(best.x);
  const address = (best.road_address_name || best.address_name || '').trim();
  const { sido, sigungu } = normalizeRegion(address);
  const subCategory = formatSubCategory(best.category_name);
  const isCafe =
    best.category_group_code === 'CE7' ||
    /카페|베이커리|제과|빵/.test(best.category_name || '');
  const categoryGroup: CategoryGroup = isCafe ? 'CAFE' : 'FOOD';
  const category = isCafe ? '카페' : '음식점';
  const placeName = (best.place_name || item.name).trim();
  const encodedName = encodeURIComponent(placeName);
  const badges = (item.themeBadges || ['캐치테이블']).filter(Boolean);
  const tags = Array.from(new Set(['#캐치테이블', ...badges.map((b) => `#${b}`)]));

  return {
    id: `ct-${best.id}`,
    naverSid: '',
    name: placeName,
    category,
    categoryGroup,
    sido,
    sigungu,
    address,
    lat,
    lng,
    available: true,
    registeredAt: timestamp,
    updatedAt: timestamp,
    cidPath: [],
    rcode: '',
    links: {
      naverPlace: `https://map.naver.com/p/search/${encodedName}`,
      naverMobile: `https://m.map.naver.com/search2/searchMore.naver?query=${encodedName}`,
      kakaoSearch: `https://map.kakao.com/link/search/${encodedName}`,
      kakaoDirections: `https://map.kakao.com/link/to/${encodedName},${lat},${lng}`,
      naverDirections: `https://map.naver.com/p/directions/-/${lng},${lat},${encodedName},-,PLACE_POI/-/car`,
      tmapUrl: `tmap://route?rGoName=${encodedName}&rGoX=${lng}&rGoY=${lat}`,
      kakaoPlaceUrl: best.place_url || undefined,
      catchtableUrl:
        item.catchtableUrl ||
        `https://app.catchtable.co.kr/ct/search/total?keyword=${encodeURIComponent(item.name)}`,
    },
    ...(subCategory ? { subCategory } : {}),
    ...(best.phone ? { phone: best.phone } : {}),
    curation: {
      ...(item.chefName ? { summary: item.chefName } : {}),
      tags,
    },
    listId: '__catchtable__',
    listName: '캐치테이블',
    sourceType: 'catchtable',
    themeBadges: badges,
    ...(item.chefName ? { chefName: item.chefName } : {}),
    isCustomCatchtable: true,
  };
}

export async function geocodeCatchtableImports(
  items: CatchtableImportItem[],
  apiKey: string
): Promise<{ places: Place[]; failed: string[] }> {
  const limited = items.slice(0, 50);
  const places: Place[] = [];
  const failed: string[] = [];
  const CONCURRENCY = 4;
  const now = Date.now();

  for (let i = 0; i < limited.length; i += CONCURRENCY) {
    const slice = limited.slice(i, i + CONCURRENCY);
    const settled = await Promise.all(
      slice.map(async (item, idx) => {
        try {
          const place = await geocodeSingleImport(item, apiKey, now - (i + idx));
          return { item, place };
        } catch {
          return { item, place: null };
        }
      })
    );

    for (const { item, place } of settled) {
      if (place) places.push(place);
      else failed.push(item.regionHint ? `${item.name} (${item.regionHint})` : item.name);
    }
  }

  return { places, failed };
}

export function buildMergedCatchtableDataset(customPlaces: Place[]): PlacesDataset {
  const byId = new Map<string, Place>();
  const fuzzyToId = new Map<string, string>();

  const ingest = (list: Place[], isCustom: boolean) => {
    for (const p of list) {
      const fuzzyKey = `${normalizeFuzzyName(p.name)}@${p.lat.toFixed(3)},${p.lng.toFixed(3)}`;
      const existingId = byId.has(p.id) ? p.id : fuzzyToId.get(fuzzyKey);

      if (existingId) {
        const prev = byId.get(existingId)!;
        const mergedBadges = Array.from(
          new Set([...(prev.themeBadges || []), ...(p.themeBadges || [])])
        );
        const mergedTags = Array.from(
          new Set([...(prev.curation?.tags || []), ...(p.curation?.tags || [])])
        );
        byId.set(existingId, {
          ...prev,
          ...(isCustom ? { isCustomCatchtable: true } : {}),
          themeBadges: mergedBadges,
          chefName: prev.chefName || p.chefName,
          subCategory: prev.subCategory || p.subCategory,
          phone: prev.phone || p.phone,
          links: {
            ...prev.links,
            kakaoPlaceUrl: prev.links.kakaoPlaceUrl || p.links.kakaoPlaceUrl,
            catchtableUrl: p.links.catchtableUrl || prev.links.catchtableUrl,
          },
          curation:
            mergedTags.length > 0
              ? { ...prev.curation, tags: mergedTags }
              : prev.curation,
        });
      } else {
        const cloned: Place = {
          ...p,
          links: { ...p.links },
          themeBadges: p.themeBadges ? [...p.themeBadges] : undefined,
          curation: p.curation
            ? { ...p.curation, tags: [...(p.curation.tags || [])] }
            : undefined,
          sourceType: 'catchtable',
          ...(isCustom ? { isCustomCatchtable: true } : {}),
        };
        byId.set(p.id, cloned);
        fuzzyToId.set(fuzzyKey, p.id);
      }
    }
  };

  ingest(staticCatchtableDataset.places || [], false);
  ingest(customPlaces, true);

  const mergedPlaces = Array.from(byId.values());
  const categoryGroupCounts: Record<CategoryGroup, number> = {
    FOOD: 0,
    CAFE: 0,
    TRAVEL: 0,
    OTHER: 0,
  };
  const sidoCounts: Record<string, number> = {};

  for (const p of mergedPlaces) {
    categoryGroupCounts[p.categoryGroup] = (categoryGroupCounts[p.categoryGroup] || 0) + 1;
    sidoCounts[p.sido] = (sidoCounts[p.sido] || 0) + 1;
  }

  return {
    meta: {
      ...staticCatchtableDataset.meta,
      shareId: '__catchtable__',
      folderName: '캐치테이블',
      syncedAt: new Date().toISOString(),
      totalCount: mergedPlaces.length,
      categoryGroupCounts,
      sidoCounts,
      memo: `흑백요리사 · 미쉐린 · 블루리본 전국 ${mergedPlaces.length}곳${
        customPlaces.length > 0 ? ` (추가 ${customPlaces.length}곳 포함)` : ''
      }`,
    },
    places: mergedPlaces,
  };
}
