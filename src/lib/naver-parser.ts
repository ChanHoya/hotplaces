import { CategoryGroup, Place, PlaceLinks, PlacesDataset } from '@/types/place';

export const ALLOWED_NAVER_HOSTS = new Set([
  'naver.me',
  'map.naver.com',
  'm.map.naver.com',
  'pages.map.naver.com',
  'm.place.naver.com',
]);

const SIDO_MAP = new Map<string, string>([
  ['경기도', '경기'],
  ['경기', '경기'],
  ['인천광역시', '인천'],
  ['인천', '인천'],
  ['서울특별시', '서울'],
  ['서울', '서울'],
  ['강원특별자치도', '강원'],
  ['강원도', '강원'],
  ['강원', '강원'],
  ['충청북도', '충북'],
  ['충북', '충북'],
  ['충청남도', '충남'],
  ['충남', '충남'],
  ['세종특별자치시', '세종'],
  ['대전광역시', '대전'],
  ['부산광역시', '부산'],
  ['대구광역시', '대구'],
  ['광주광역시', '광주'],
  ['전남광주통합특별시', '광주'],
  ['울산광역시', '울산'],
  ['전북특별자치도', '전북'],
  ['전라남도', '전남'],
  ['경상북도', '경북'],
  ['경상남도', '경남'],
  ['제주특별자치도', '제주'],
]);

export function extractShareIdFromText(input: string): string | null {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;

  const folderMatch = trimmed.match(/\/folder\/([a-zA-Z0-9_-]{8,64})/);
  if (folderMatch?.[1]) {
    return folderMatch[1];
  }

  if (/^[a-zA-Z0-9_-]{8,64}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

export function normalizeRegion(address: string): { sido: string; sigungu: string } {
  const tokens = (address || '').trim().split(/\s+/).filter(Boolean);
  const rawSido = tokens[0] || '';
  const sigungu = tokens[1] || '기타';
  if (rawSido === '전남광주통합특별시') {
    const sido = sigungu.endsWith('구') ? '광주' : '전남';
    return { sido, sigungu };
  }
  const sido = SIDO_MAP.get(rawSido) || rawSido || '기타';
  return { sido, sigungu };
}

const TRAVEL_KEYWORD_RE =
  /캠핑|글램핑|야영장|수목원|식물원|박물관|미술관|전망대|해수욕장|해변|폭포|테마파크|케이블카|루지|아쿠아리움|동물원|한옥마을|산성|성곽|궁궐|레일바이크|출렁다리|호수공원/;

function mapCategoryGroup(category: string, cidPath?: string[], name?: string): CategoryGroup {
  if (category === '음식점') return 'FOOD';
  if (category === '카페') return 'CAFE';
  if (category === '여행') return 'TRAVEL';
  if (Array.isArray(cidPath) && cidPath.includes('222117')) return 'TRAVEL';
  if (
    (category === '생활/문화' || category === '숙박' || category === '기타') &&
    TRAVEL_KEYWORD_RE.test(name || '')
  ) {
    return 'TRAVEL';
  }
  return 'OTHER';
}

function buildCurationTags({
  name,
  address,
  categoryGroup,
  folderName,
}: {
  name: string;
  address: string;
  categoryGroup: CategoryGroup;
  folderName: string;
}): string[] {
  const tags: string[] = [];
  if (/강화군|옹진군|영종|용유|을왕|무의|대부도|제부|궁평|전곡항|오이도/.test(address)) {
    tags.push('#바다·섬');
  }
  if (/남양주시\s+(조안|화도|수동)|가평군|양평군|포천시|연천군|광주시/.test(address)) {
    tags.push('#북한강·숲');
  }
  if (/파주시|고양시/.test(address)) {
    tags.push('#파주·일산');
  }
  if (name.includes('본점')) {
    tags.push('#본점');
  }
  if (/로스터|로스팅|스페셜티|원두/.test(`${folderName} ${name}`)) {
    tags.push('#로스터리·스페셜티');
  } else if (categoryGroup === 'CAFE' || /베이커리|브레드|빵/.test(name)) {
    tags.push('#베이커리·카페');
  }
  if (categoryGroup === 'TRAVEL') {
    tags.push('#나들이');
  }
  return tags;
}

function buildLinks({
  name,
  sid,
  px,
  py,
}: {
  name: string;
  sid: string;
  px: number;
  py: number;
}): PlaceLinks {
  const encodedName = encodeURIComponent(name);
  return {
    naverPlace: `https://map.naver.com/p/entry/place/${sid}`,
    naverMobile: `https://m.place.naver.com/place/${sid}/home`,
    kakaoSearch: `https://map.kakao.com/link/search/${encodedName}`,
    kakaoDirections: `https://map.kakao.com/link/to/${encodedName},${py},${px}`,
    naverDirections: `https://map.naver.com/p/directions/-/${px},${py},${encodedName},${sid},PLACE_POI/-/car`,
    tmapUrl: `tmap://route?rGoName=${encodedName}&rGoX=${px}&rGoY=${py}`,
  };
}

interface RawBookmark {
  bookmarkId?: string | number;
  sid?: string | number;
  name?: string;
  displayName?: string;
  mcidName?: string;
  address?: string;
  px?: number;
  py?: number;
  available?: boolean;
  bookmarkMismatchInfo?: {
    isMatched?: boolean;
    details?: unknown[];
  };
  creationTime?: number;
  useTime?: number;
  lastUpdateTime?: number;
  cidPath?: Array<string | number>;
  rcode?: string | number;
}

interface RawNaverPayload {
  folder?: {
    name?: string;
    memo?: string;
    externalLink?: string;
    placeUserProfile?: { nick?: string };
  };
  bookmarkList?: RawBookmark[];
}

export function normalizeNaverBookmarkPayload(
  payload: unknown,
  shareId: string,
  sourceUrl?: string
): PlacesDataset {
  const data = (payload || {}) as RawNaverPayload;
  const bookmarks = Array.isArray(data.bookmarkList) ? data.bookmarkList : [];
  const folderName = (data.folder?.name || '네이버 공유 리스트').trim();

  const categoryGroupCounts: Record<CategoryGroup, number> = {
    FOOD: 0,
    CAFE: 0,
    TRAVEL: 0,
    OTHER: 0,
  };
  const sidoCounts: Record<string, number> = {};
  const seenSids = new Set<string>();
  const places: Place[] = [];

  for (const b of bookmarks) {
    if (
      typeof b?.px !== 'number' ||
      typeof b?.py !== 'number' ||
      !(b?.name || b?.displayName) ||
      !b?.sid
    ) {
      continue;
    }
    const sid = String(b.sid);
    if (seenSids.has(sid)) continue;
    seenSids.add(sid);

    const name = (b.name || b.displayName || '').trim();
    const category = (b.mcidName || '기타').trim();
    const cidPath = Array.isArray(b.cidPath) ? b.cidPath.map(String) : [];
    const categoryGroup = mapCategoryGroup(category, cidPath, name);
    const address = (b.address || '').trim();
    const { sido, sigungu } = normalizeRegion(address);

    categoryGroupCounts[categoryGroup] += 1;
    sidoCounts[sido] = (sidoCounts[sido] || 0) + 1;

    const tags = buildCurationTags({ name, address, categoryGroup, folderName });
    const mismatchDetails = Array.isArray(b.bookmarkMismatchInfo?.details)
      ? b.bookmarkMismatchInfo.details.map(String).filter(Boolean)
      : undefined;

    const place: Place = {
      id: String(b.bookmarkId ?? sid),
      naverSid: sid,
      name,
      category,
      categoryGroup,
      sido,
      sigungu,
      address,
      lat: Number(b.py),
      lng: Number(b.px),
      available: b.available !== false,
      registeredAt: Number(b.creationTime || b.useTime || 0),
      updatedAt: Number(b.useTime || b.lastUpdateTime || 0),
      cidPath: Array.isArray(b.cidPath) ? b.cidPath.map(String) : [],
      rcode: String(b.rcode || ''),
      links: buildLinks({
        name,
        sid,
        px: Number(b.px),
        py: Number(b.py),
      }),
      listId: shareId,
      listName: folderName,
    };

    if (mismatchDetails && mismatchDetails.length > 0) {
      place.mismatchDetails = mismatchDetails;
    }
    if (tags.length > 0) {
      place.curation = { tags };
    }

    places.push(place);
  }

  return {
    meta: {
      folderName,
      author: data.folder?.placeUserProfile?.nick || '',
      shareId,
      syncedAt: new Date().toISOString(),
      totalCount: places.length,
      categoryGroupCounts,
      sidoCounts,
      memo: data.folder?.memo?.trim() || undefined,
      externalLink: data.folder?.externalLink?.trim() || undefined,
      sourceUrl: sourceUrl || undefined,
    },
    places,
  };
}

export function getDatasetViewport(places: Place[]): { lat: number; lng: number; zoom: number } {
  if (places.length === 0) {
    return { lat: 37.55, lng: 127.04, zoom: 9 };
  }

  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;

  for (const p of places) {
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
    if (p.lng < minLng) minLng = p.lng;
    if (p.lng > maxLng) maxLng = p.lng;
  }

  const lat = (minLat + maxLat) / 2;
  const lng = (minLng + maxLng) / 2;
  const span = Math.max(maxLat - minLat, maxLng - minLng);

  let zoom = 9;
  if (span > 2.2) zoom = 7;
  else if (span > 1.3) zoom = 8;
  else if (span > 0.6) zoom = 9;
  else if (span > 0.25) zoom = 10;
  else zoom = 11;

  return { lat, lng, zoom };
}

function normalizeFuzzyName(name: string): string {
  return (name || '').toLowerCase().replace(/[\s()[\]·\-_&]/g, '');
}

export function buildUnifiedDataset(
  entries: Array<{ themeName: string; dataset: PlacesDataset }>
): PlacesDataset {
  const byKey = new Map<string, Place>();
  const fuzzyToKey = new Map<string, string>();
  let totalRawCount = 0;

  for (const { themeName, dataset } of entries) {
    for (const p of dataset.places) {
      totalRawCount += 1;
      const primaryKey = p.naverSid || p.id;
      const fuzzyKey = `${normalizeFuzzyName(p.name)}@${p.lat.toFixed(3)},${p.lng.toFixed(3)}`;
      const existingKey = byKey.has(primaryKey) ? primaryKey : fuzzyToKey.get(fuzzyKey);

      if (existingKey) {
        const existing = byKey.get(existingKey)!;
        const mergedTags = Array.from(
          new Set([...(existing.curation?.tags || []), ...(p.curation?.tags || [])])
        );
        const mergedThemes = Array.from(
          new Set([...(existing.sourceThemes || []), themeName])
        );
        const mergedMismatch = Array.from(
          new Set([...(existing.mismatchDetails || []), ...(p.mismatchDetails || [])])
        );
        const mergedBadges = Array.from(
          new Set([...(existing.themeBadges || []), ...(p.themeBadges || [])])
        );

        const merged: Place = {
          ...existing,
          naverSid: existing.naverSid || p.naverSid,
          available: existing.available && p.available,
          subCategory: existing.subCategory || p.subCategory,
          phone: existing.phone || p.phone,
          cidPath: existing.cidPath.length >= p.cidPath.length ? existing.cidPath : p.cidPath,
          updatedAt: Math.max(existing.updatedAt, p.updatedAt),
          links: {
            ...existing.links,
            kakaoPlaceUrl: existing.links.kakaoPlaceUrl || p.links.kakaoPlaceUrl,
            catchtableUrl: existing.links.catchtableUrl || p.links.catchtableUrl,
          },
          sourceThemes: mergedThemes,
          sourceType: existing.sourceType || p.sourceType,
          chefName: existing.chefName || p.chefName,
          travelSubCategory: existing.travelSubCategory || p.travelSubCategory,
          driveTip: existing.driveTip || p.driveTip,
          ...(mergedBadges.length > 0 ? { themeBadges: mergedBadges } : {}),
        };
        if (mergedTags.length > 0) {
          merged.curation = { ...existing.curation, tags: mergedTags };
        }
        if (mergedMismatch.length > 0) {
          merged.mismatchDetails = mergedMismatch;
        }
        byKey.set(existingKey, merged);
      } else {
        const cloned: Place = {
          ...p,
          links: { ...p.links },
          curation: p.curation ? { ...p.curation, tags: [...(p.curation.tags || [])] } : undefined,
          mismatchDetails: p.mismatchDetails ? [...p.mismatchDetails] : undefined,
          themeBadges: p.themeBadges ? [...p.themeBadges] : undefined,
          sourceThemes: [themeName],
        };
        byKey.set(primaryKey, cloned);
        fuzzyToKey.set(fuzzyKey, primaryKey);
      }
    }
  }

  const places = Array.from(byKey.values());
  const categoryGroupCounts: Record<CategoryGroup, number> = {
    FOOD: 0,
    CAFE: 0,
    TRAVEL: 0,
    OTHER: 0,
  };
  const sidoCounts: Record<string, number> = {};

  for (const p of places) {
    categoryGroupCounts[p.categoryGroup] += 1;
    sidoCounts[p.sido] = (sidoCounts[p.sido] || 0) + 1;
  }

  const duplicateRemovedCount = Math.max(0, totalRawCount - places.length);

  return {
    meta: {
      folderName: '통합 추천 장소',
      author: '',
      shareId: '__unified__',
      syncedAt: new Date().toISOString(),
      totalCount: places.length,
      categoryGroupCounts,
      sidoCounts,
      duplicateRemovedCount,
      memo: `전체 ${entries.length}개 테마 통합 · 중복 ${duplicateRemovedCount}곳 자동 제외`,
    },
    places,
  };
}
