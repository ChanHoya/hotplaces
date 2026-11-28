import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const SEED_PATH = path.join(PROJECT_ROOT, 'src', 'data', 'travel-seed.json');
const OUTPUT_PATH = path.join(PROJECT_ROOT, 'src', 'data', 'travel-places.json');
const ENV_LOCAL_PATH = path.join(PROJECT_ROOT, '.env.local');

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
  ['대전', '대전'],
  ['부산광역시', '부산'],
  ['부산', '부산'],
  ['대구광역시', '대구'],
  ['대구', '대구'],
  ['광주광역시', '광주'],
  ['전남광주통합특별시', '광주'],
  ['광주', '광주'],
  ['울산광역시', '울산'],
  ['울산', '울산'],
  ['전북특별자치도', '전북'],
  ['전라북도', '전북'],
  ['전북', '전북'],
  ['전라남도', '전남'],
  ['전남', '전남'],
  ['경상북도', '경북'],
  ['경북', '경북'],
  ['경상남도', '경남'],
  ['경남', '경남'],
  ['제주특별자치도', '제주'],
  ['제주도', '제주'],
  ['제주', '제주'],
]);

async function loadRestApiKey() {
  if (process.env.KAKAO_REST_API_KEY?.trim()) {
    return process.env.KAKAO_REST_API_KEY.trim();
  }
  try {
    const raw = await fs.readFile(ENV_LOCAL_PATH, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (key === 'KAKAO_REST_API_KEY' && val) {
        return val;
      }
    }
  } catch {
    // ignore missing .env.local
  }
  return '';
}

function normalizeName(str) {
  return (str || '').toLowerCase().replace(/[\s()[\]·\-_&]/g, '');
}

function normalizeRegion(address) {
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

function formatSubCategory(categoryName) {
  const parts = (categoryName || '')
    .split('>')
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0];
  return parts.slice(-2).join(' > ');
}

function scoreKakaoDoc(doc, seed) {
  const targetNorm = normalizeName(seed.name);
  const docNorm = normalizeName(doc.place_name);
  const addr = `${doc.road_address_name || ''} ${doc.address_name || ''}`;
  const regionTokens = (seed.regionHint || '').split(/\s+/).filter(Boolean);

  let score = 0;
  if (docNorm === targetNorm) score += 120;
  else if (docNorm.includes(targetNorm) || targetNorm.includes(docNorm)) score += 65;

  // Prefer tourist spots (AT4), cultural sites (CT1), parks/campgrounds
  if (doc.category_group_code === 'AT4' || doc.category_group_code === 'CT1') score += 50;
  else if (
    doc.category_group_code === 'AD5' ||
    /여행|관광|명소|공원|수목원|식물원|박물관|미술관|캠핑|야영|해변|해수욕장|폭포|테마파크|호수/.test(
      doc.category_name || ''
    )
  ) {
    score += 35;
  } else if (doc.category_group_code === 'PK6') {
    score -= 25;
  }

  let regionMatches = 0;
  for (const tok of regionTokens) {
    const bare = tok.replace(/(특별시|광역시|특별자치도|시|군|구|동|면|읍)$/, '');
    if (addr.includes(tok) || (bare.length >= 2 && addr.includes(bare))) {
      score += 45;
      regionMatches += 1;
    }
  }
  if (regionTokens.length > 0 && regionMatches === 0) {
    score -= 60;
  }

  return score;
}

async function searchKakao(query, apiKey) {
  const url = new URL('https://dapi.kakao.com/v2/local/search/keyword.json');
  url.searchParams.set('query', query);
  url.searchParams.set('size', '6');
  const res = await fetch(url, {
    headers: { Authorization: `KakaoAK ${apiKey}` },
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status}: ${txt.slice(0, 120)}`);
  }
  const data = await res.json();
  return Array.isArray(data?.documents) ? data.documents : [];
}

async function geocodeSeed(seed, apiKey) {
  const firstQuery = `${seed.regionHint || ''} ${seed.name}`.trim();
  let docs = await searchKakao(firstQuery, apiKey);
  if (docs.length === 0 && seed.regionHint) {
    docs = await searchKakao(seed.name, apiKey);
  }
  if (docs.length === 0) return null;

  let best = null;
  let bestScore = -Infinity;
  for (const doc of docs) {
    const lat = Number(doc.y);
    const lng = Number(doc.x);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 32 || lat > 39 || lng < 124 || lng > 132) {
      continue;
    }
    const sc = scoreKakaoDoc(doc, seed);
    if (sc > bestScore) {
      bestScore = sc;
      best = doc;
    }
  }
  return best && bestScore > -10 ? best : null;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const apiKey = await loadRestApiKey();
  if (!apiKey) {
    console.error('[sync:travel] KAKAO_REST_API_KEY가 필요합니다.');
    process.exit(1);
  }

  const rawSeed = await fs.readFile(SEED_PATH, 'utf8');
  const seeds = JSON.parse(rawSeed);
  const byKakaoId = new Map();
  const unmatched = [];
  const baseTimestamp = Date.now();

  console.log(`[sync:travel] Geocoding ${seeds.length} curated Drive & Travel places...`);

  for (let i = 0; i < seeds.length; i += 1) {
    const seed = seeds[i];
    try {
      const doc = await geocodeSeed(seed, apiKey);
      if (!doc) {
        unmatched.push(`${seed.name} (${seed.regionHint})`);
        continue;
      }

      const kakaoId = String(doc.id);
      if (byKakaoId.has(kakaoId)) continue;

      const lat = Number(doc.y);
      const lng = Number(doc.x);
      const address = (doc.road_address_name || doc.address_name || '').trim();
      const { sido, sigungu } = normalizeRegion(address);
      const subCategory = formatSubCategory(doc.category_name);
      const placeName = doc.place_name || seed.name;
      const encodedName = encodeURIComponent(placeName);
      const tags = Array.from(new Set(['#드라이브·여행', ...(seed.tags || [])]));

      byKakaoId.set(kakaoId, {
        id: `tr-${kakaoId}`,
        naverSid: '',
        name: placeName,
        category: '여행',
        categoryGroup: 'TRAVEL',
        sido,
        sigungu,
        address,
        lat,
        lng,
        available: true,
        registeredAt: baseTimestamp - i * 1000,
        updatedAt: baseTimestamp - i * 1000,
        cidPath: [],
        rcode: '',
        links: {
          naverPlace: `https://map.naver.com/p/search/${encodedName}`,
          naverMobile: `https://m.map.naver.com/search2/searchMore.naver?query=${encodedName}`,
          kakaoSearch: `https://map.kakao.com/link/search/${encodedName}`,
          kakaoDirections: `https://map.kakao.com/link/to/${encodedName},${lat},${lng}`,
          naverDirections: `https://map.naver.com/p/directions/-/${lng},${lat},${encodedName},-,PLACE_POI/-/car`,
          tmapUrl: `tmap://route?rGoName=${encodedName}&rGoX=${lng}&rGoY=${lat}`,
          kakaoPlaceUrl: doc.place_url || undefined,
        },
        ...(subCategory ? { subCategory } : {}),
        ...(doc.phone ? { phone: doc.phone } : {}),
        curation: {
          ...(seed.driveTip ? { summary: seed.driveTip } : {}),
          tags,
        },
        listId: '__travel__',
        listName: '드라이브 · 여행',
        sourceType: 'travel',
        travelSubCategory: seed.travelSubCategory,
        ...(seed.driveTip ? { driveTip: seed.driveTip } : {}),
      });
    } catch (err) {
      unmatched.push(`${seed.name}: ${err.message}`);
    }
    await sleep(65);
  }

  const places = Array.from(byKakaoId.values());
  const categoryGroupCounts = { FOOD: 0, CAFE: 0, TRAVEL: places.length, OTHER: 0 };
  const sidoCounts = {};
  const subCounts = {};
  for (const p of places) {
    sidoCounts[p.sido] = (sidoCounts[p.sido] || 0) + 1;
    subCounts[p.travelSubCategory] = (subCounts[p.travelSubCategory] || 0) + 1;
  }

  const dataset = {
    meta: {
      folderName: '드라이브 · 여행',
      author: 'Drive & Travel Curation',
      shareId: '__travel__',
      syncedAt: new Date().toISOString(),
      totalCount: places.length,
      categoryGroupCounts,
      sidoCounts,
      memo: `전국 드라이브코스 · 여행지 ${places.length}곳 (8개 세부 테마 + 네이버 여행 리스트 통합)`,
    },
    places,
  };

  await fs.writeFile(OUTPUT_PATH, `${JSON.stringify(dataset, null, 2)}\n`, 'utf8');
  console.log(`[sync:travel] Saved ${places.length} places to src/data/travel-places.json`);
  console.log(`[sync:travel] Regions:`, sidoCounts);
  console.log(`[sync:travel] SubCategories:`, subCounts);
  if (unmatched.length > 0) {
    console.warn(`[sync:travel] Unmatched (${unmatched.length}):`, unmatched);
  }
}

main().catch((err) => {
  console.error('[sync:travel] Fatal:', err);
  process.exit(1);
});
