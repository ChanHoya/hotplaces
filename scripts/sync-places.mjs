import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const OUTPUT_PATH = path.join(PROJECT_ROOT, 'src', 'data', 'places.json');

const DEFAULT_SHARES = '7dd3ac3f3d284d7cb2557aa3615bdde7:수도권 맛집';
const RAW_SHARES = process.env.NAVER_SHARE_IDS || (process.env.NAVER_SHARE_ID ? `${process.env.NAVER_SHARE_ID}:수도권 맛집` : DEFAULT_SHARES);

const SIDO_MAP = new Map([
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
  ['울산광역시', '울산'],
  ['전북특별자치도', '전북'],
  ['전라남도', '전남'],
  ['경상북도', '경북'],
  ['경상남도', '경남'],
  ['제주특별자치도', '제주'],
]);

function parseShareConfigs(raw) {
  return raw
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const [id, ...rest] = entry.split(':');
      return {
        shareId: id.trim(),
        label: rest.join(':').trim() || '',
      };
    })
    .filter((item) => item.shareId);
}

function normalizeRegion(address) {
  const tokens = (address || '').trim().split(/\s+/).filter(Boolean);
  const rawSido = tokens[0] || '';
  const sido = SIDO_MAP.get(rawSido) || rawSido || '기타';
  const sigungu = tokens[1] || '기타';
  return { sido, sigungu };
}

function mapCategoryGroup(category) {
  if (category === '음식점') return 'FOOD';
  if (category === '카페') return 'CAFE';
  if (category === '여행') return 'TRAVEL';
  return 'OTHER';
}

function buildCurationTags({ name, address, categoryGroup }) {
  const tags = [];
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
  if (categoryGroup === 'CAFE' || /베이커리|브레드|빵|로스터/.test(name)) {
    tags.push('#베이커리·카페');
  }
  if (categoryGroup === 'TRAVEL') {
    tags.push('#나들이');
  }
  return tags;
}

function buildLinks({ name, sid, px, py, kakaoPlaceUrl }) {
  const encodedName = encodeURIComponent(name);
  const links = {
    naverPlace: `https://map.naver.com/p/entry/place/${sid}`,
    naverMobile: `https://m.place.naver.com/place/${sid}/home`,
    kakaoSearch: `https://map.kakao.com/link/search/${encodedName}`,
    kakaoDirections: `https://map.kakao.com/link/to/${encodedName},${py},${px}`,
    naverDirections: `https://map.naver.com/p/directions/-/${px},${py},${encodedName},${sid},PLACE_POI/-/car`,
    tmapUrl: `tmap://route?rGoName=${encodedName}&rGoX=${px}&rGoY=${py}`,
  };
  if (kakaoPlaceUrl) {
    links.kakaoPlaceUrl = kakaoPlaceUrl;
  }
  return links;
}

async function readExistingEnrichmentMap() {
  const map = new Map();
  try {
    const raw = await fs.readFile(OUTPUT_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    for (const p of parsed?.places || []) {
      if (p?.naverSid && (p.subCategory || p.phone || p.links?.kakaoPlaceUrl)) {
        map.set(String(p.naverSid), {
          subCategory: p.subCategory,
          phone: p.phone,
          kakaoPlaceUrl: p.links?.kakaoPlaceUrl,
        });
      }
    }
  } catch {
    // Ignore when places.json does not exist yet
  }
  return map;
}

async function fetchShareBookmarks(shareId) {
  const endpoint = `https://pages.map.naver.com/save-pages/api/maps-bookmark/v3/shares/${shareId}/bookmarks?start=0&limit=5000&sort=lastUseTime`;
  console.log(`[sync:places] Fetching Naver shared folder (${shareId})...`);
  const res = await fetch(endpoint, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      'Accept-Language': 'ko-KR,ko;q=0.9',
      Referer: 'https://map.naver.com/',
      Accept: 'application/json',
    },
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} ${res.statusText} from Naver bookmark API`);
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    const text = await res.text();
    throw new Error(`Expected JSON response, got ${contentType}: ${text.slice(0, 200)}`);
  }

  const payload = await res.json();
  const bookmarks = Array.isArray(payload?.bookmarkList) ? payload.bookmarkList : [];
  if (bookmarks.length === 0) {
    throw new Error(`bookmarkList is empty for ${shareId}; aborting without overwriting existing places.json`);
  }
  return { payload, bookmarks };
}

async function main() {
  const shareConfigs = parseShareConfigs(RAW_SHARES);
  if (shareConfigs.length === 0) {
    throw new Error('No share IDs configured');
  }

  const existingEnrichment = await readExistingEnrichmentMap();
  const seenSids = new Set();
  const places = [];
  const categoryGroupCounts = { FOOD: 0, CAFE: 0, TRAVEL: 0, OTHER: 0 };
  const sidoCounts = {};
  let primaryFolderName = '수도권 맛집';
  let primaryAuthor = '';

  for (let idx = 0; idx < shareConfigs.length; idx += 1) {
    const { shareId, label } = shareConfigs[idx];
    const { payload, bookmarks } = await fetchShareBookmarks(shareId);
    const listName = label || payload?.folder?.name || '수도권 맛집';
    if (idx === 0) {
      primaryFolderName = listName;
      primaryAuthor = payload?.folder?.placeUserProfile?.nick || '';
    }

    for (const b of bookmarks) {
      if (typeof b?.px !== 'number' || typeof b?.py !== 'number' || !(b?.name || b?.displayName) || !b?.sid) {
        continue;
      }
      const sid = String(b.sid);
      if (seenSids.has(sid)) continue;
      seenSids.add(sid);

      const name = (b.name || b.displayName || '').trim();
      const category = (b.mcidName || '기타').trim();
      const categoryGroup = mapCategoryGroup(category);
      const address = (b.address || '').trim();
      const { sido, sigungu } = normalizeRegion(address);

      categoryGroupCounts[categoryGroup] += 1;
      sidoCounts[sido] = (sidoCounts[sido] || 0) + 1;

      const prev = existingEnrichment.get(sid);
      const tags = buildCurationTags({ name, address, categoryGroup });
      const mismatchDetails = Array.isArray(b.bookmarkMismatchInfo?.details)
        ? b.bookmarkMismatchInfo.details.map(String).filter(Boolean)
        : undefined;

      const place = {
        id: String(b.bookmarkId),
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
          kakaoPlaceUrl: prev?.kakaoPlaceUrl,
        }),
        listId: shareId,
        listName,
      };

      if (prev?.subCategory) place.subCategory = prev.subCategory;
      if (prev?.phone) place.phone = prev.phone;
      if (mismatchDetails && mismatchDetails.length > 0) {
        place.mismatchDetails = mismatchDetails;
      }
      if (tags.length > 0) {
        place.curation = { tags };
      }

      places.push(place);
    }
  }

  if (places.length === 0) {
    throw new Error('Parsed places list is empty; aborting');
  }

  const koreanNameCount = places.filter((p) => /[가-힣]/.test(p.name)).length;
  if (koreanNameCount < places.length * 0.5) {
    throw new Error(
      `Expected Korean place names (got ${koreanNameCount}/${places.length}); aborting to avoid romanized names`
    );
  }

  const dataset = {
    meta: {
      folderName: primaryFolderName,
      author: primaryAuthor,
      shareId: shareConfigs[0].shareId,
      syncedAt: new Date().toISOString(),
      totalCount: places.length,
      categoryGroupCounts,
      sidoCounts,
    },
    places,
  };

  await fs.mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await fs.writeFile(OUTPUT_PATH, `${JSON.stringify(dataset, null, 2)}\n`, 'utf8');

  console.log(`[sync:places] Saved ${places.length} places (Korean: ${koreanNameCount}) to ${path.relative(PROJECT_ROOT, OUTPUT_PATH)}`);
  console.log('[sync:places] Categories:', categoryGroupCounts);
  console.log('[sync:places] Regions:', sidoCounts);
}

main().catch((err) => {
  console.error('[sync:places] Failed:', err.message);
  process.exit(1);
});
