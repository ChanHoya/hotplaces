import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const DATA_PATH = path.join(PROJECT_ROOT, 'src', 'data', 'places.json');
const ENV_LOCAL_PATH = path.join(PROJECT_ROOT, '.env.local');

const isOptional = process.argv.includes('--optional');
const forceAll = process.argv.includes('--force');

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

function formatSubCategory(categoryName) {
  const parts = (categoryName || '')
    .split('>')
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0];
  return parts.slice(-2).join(' > ');
}

function pickBestDocument(place, documents) {
  if (!Array.isArray(documents) || documents.length === 0) return null;
  const targetNorm = normalizeName(place.name);
  let best = documents[0];
  let bestScore = -Infinity;

  for (const doc of documents) {
    const docNorm = normalizeName(doc.place_name);
    let score = 0;
    if (docNorm === targetNorm) score += 100;
    else if (docNorm.includes(targetNorm) || targetNorm.includes(docNorm)) score += 50;
    const dist = Number(doc.distance || 500);
    score -= dist / 25;
    if (score > bestScore) {
      bestScore = score;
      best = doc;
    }
  }
  return best;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function queryKakaoLocal(place, apiKey) {
  const url = new URL('https://dapi.kakao.com/v2/local/search/keyword.json');
  url.searchParams.set('query', place.name);
  url.searchParams.set('x', String(place.lng));
  url.searchParams.set('y', String(place.lat));
  url.searchParams.set('radius', '500');
  url.searchParams.set('size', '5');

  const res = await fetch(url, {
    headers: {
      Authorization: `KakaoAK ${apiKey}`,
    },
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} from Kakao Local API: ${body.slice(0, 160)}`);
  }

  const data = await res.json();
  return pickBestDocument(place, data?.documents || []);
}

async function main() {
  const apiKey = await loadRestApiKey();
  if (!apiKey) {
    const msg =
      '[enrich:places] KAKAO_REST_API_KEY가 설정되지 않았습니다.\n' +
      '  → 카카오 개발자 콘솔 > 앱 > 플랫폼 키 > REST API 키를 복사하여 .env.local에\n' +
      '    KAKAO_REST_API_KEY=발급받은_REST_API_키 형태로 추가한 뒤 다시 실행하세요.';
    if (isOptional) {
      console.log(`${msg}\n[enrich:places] --optional 모드로 건너뜁니다.`);
      return;
    }
    console.error(msg);
    process.exit(1);
  }

  const raw = await fs.readFile(DATA_PATH, 'utf8');
  const dataset = JSON.parse(raw);
  const places = dataset.places || [];

  const targets = places.filter((p) => forceAll || !p.subCategory || !p.phone);
  console.log(`[enrich:places] Total ${places.length} places, enriching ${targets.length} targets...`);

  let updated = 0;
  let matched = 0;

  for (let i = 0; i < targets.length; i += 1) {
    const place = targets[i];
    try {
      const doc = await queryKakaoLocal(place, apiKey);
      if (doc) {
        matched += 1;
        const subCategory = formatSubCategory(doc.category_name);
        if (subCategory && place.subCategory !== subCategory) {
          place.subCategory = subCategory;
          updated += 1;
        }
        if (doc.phone && place.phone !== doc.phone) {
          place.phone = doc.phone;
          updated += 1;
        }
        if (doc.place_url && place.links?.kakaoPlaceUrl !== doc.place_url) {
          place.links = { ...place.links, kakaoPlaceUrl: doc.place_url };
          updated += 1;
        }
      }
    } catch (err) {
      console.warn(`[enrich:places] Failed for "${place.name}": ${err.message}`);
    }

    if ((i + 1) % 50 === 0) {
      await fs.writeFile(DATA_PATH, `${JSON.stringify(dataset, null, 2)}\n`, 'utf8');
      console.log(`[enrich:places] Checkpoint saved (${i + 1}/${targets.length}, matched=${matched})`);
    }
    await sleep(80);
  }

  await fs.writeFile(DATA_PATH, `${JSON.stringify(dataset, null, 2)}\n`, 'utf8');
  console.log(`[enrich:places] Done. Matched ${matched}/${targets.length}, fields updated: ${updated}`);
}

main().catch((err) => {
  console.error('[enrich:places] Error:', err.message);
  process.exit(1);
});
