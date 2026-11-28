import { AuditRecord, CategoryGroup, FoodCuisine, Place, TravelSubCategory } from '@/types/place';

export interface CategoryMeta {
  group: CategoryGroup;
  label: string;
  color: string;
  bgTint: string;
  textColor: string;
  borderColor: string;
}

export const CATEGORY_META: Record<CategoryGroup, CategoryMeta> = {
  FOOD: {
    group: 'FOOD',
    label: '음식점',
    color: '#C5F955',
    bgTint: 'rgba(197, 249, 85, 0.14)',
    textColor: '#C5F955',
    borderColor: 'rgba(197, 249, 85, 0.35)',
  },
  CAFE: {
    group: 'CAFE',
    label: '카페',
    color: '#FF5CA8',
    bgTint: 'rgba(255, 92, 168, 0.14)',
    textColor: '#FF7AB8',
    borderColor: 'rgba(255, 92, 168, 0.35)',
  },
  TRAVEL: {
    group: 'TRAVEL',
    label: '여행',
    color: '#38BDF8',
    bgTint: 'rgba(56, 189, 248, 0.14)',
    textColor: '#60D1FA',
    borderColor: 'rgba(56, 189, 248, 0.35)',
  },
  OTHER: {
    group: 'OTHER',
    label: '기타',
    color: '#FBBF24',
    bgTint: 'rgba(251, 191, 36, 0.14)',
    textColor: '#FCD34D',
    borderColor: 'rgba(251, 191, 36, 0.35)',
  },
};

export const CATEGORY_FILTER_OPTIONS: Array<{ value: 'ALL' | CategoryGroup; label: string }> = [
  { value: 'ALL', label: '전체' },
  { value: 'FOOD', label: '음식점' },
  { value: 'CAFE', label: '카페' },
  { value: 'TRAVEL', label: '여행' },
  { value: 'OTHER', label: '기타' },
];

export const FOOD_CUISINE_OPTIONS: Array<{ value: 'ALL' | FoodCuisine; label: string }> = [
  { value: 'ALL', label: '음식점 전체' },
  { value: 'KOREAN', label: '한식' },
  { value: 'CHINESE', label: '중식' },
  { value: 'JAPANESE', label: '일식' },
  { value: 'OTHER', label: '기타' },
];

const FOOD_CUISINE_LABELS: Record<FoodCuisine, string> = {
  KOREAN: '한식',
  CHINESE: '중식',
  JAPANESE: '일식',
  OTHER: '기타',
};

export function getFoodCuisineLabel(cuisine: FoodCuisine): string {
  return FOOD_CUISINE_LABELS[cuisine];
}

export const TRAVEL_SUBCATEGORY_OPTIONS: Array<{
  value: 'ALL' | TravelSubCategory;
  label: string;
}> = [
  { value: 'ALL', label: '여행 전체' },
  { value: 'DRIVE_COAST', label: '드라이브·해안·호수' },
  { value: 'NATURE', label: '자연·산·계곡' },
  { value: 'PARK_GARDEN', label: '공원·수목원·정원' },
  { value: 'CULTURE', label: '문화·전시·유적' },
  { value: 'THEME_ACTIVITY', label: '테마파크·액티비티' },
  { value: 'CAMPING', label: '캠핑·차박' },
  { value: 'KIDS', label: '아이와 함께' },
  { value: 'NIGHT_OTHER', label: '야경·골목·기타' },
];

const TRAVEL_SUBCATEGORY_LABELS: Record<TravelSubCategory, string> = {
  DRIVE_COAST: '드라이브·해안·호수',
  NATURE: '자연·산·계곡',
  PARK_GARDEN: '공원·수목원·정원',
  CULTURE: '문화·전시·유적',
  THEME_ACTIVITY: '테마파크·액티비티',
  CAMPING: '캠핑·차박',
  KIDS: '아이와 함께',
  NIGHT_OTHER: '야경·골목·기타',
};

export function getTravelSubCategoryLabel(sub: TravelSubCategory): string {
  return TRAVEL_SUBCATEGORY_LABELS[sub];
}

export function classifyTravelSubCategory(
  place: Pick<Place, 'categoryGroup' | 'travelSubCategory' | 'cidPath' | 'subCategory' | 'name' | 'curation'>
): TravelSubCategory | null {
  if (place.categoryGroup !== 'TRAVEL') return null;
  if (place.travelSubCategory) return place.travelSubCategory;

  const cidSet = new Set(place.cidPath || []);
  const text = `${place.subCategory || ''} ${place.name || ''} ${(place.curation?.tags || []).join(' ')}`;

  if (/캠핑|글램핑|야영|차박|오토캠핑|솔향기/.test(text)) {
    return 'CAMPING';
  }
  if (/어린이|키즈|아이와|동물원|아쿠아리움|과학관|에버랜드|민속촌|레고랜드|팜랜드|오월드|퍼스트가든|피나클/.test(text)) {
    return 'KIDS';
  }
  if (
    cidSet.has('222121') ||
    /테마파크|케이블카|루지|레일바이크|출렁다리|스카이워크|모노레일|아트밸리|블루라인|9\.81|랜드/.test(text)
  ) {
    return 'THEME_ACTIVITY';
  }
  if (/드라이브|해안|해수욕장|해변|항구|포구|대교|바다|호수|저수지|호반|탄도|제부|궁평|두물머리|팔당|섭지코지|호미곶|한담/.test(text)) {
    return 'DRIVE_COAST';
  }
  if (
    cidSet.has('222120') && /수목원|식물원|정원|공원/.test(text) ||
    /수목원|식물원|정원|숲길|메타세쿼이아|화담숲|댑싸리|동백|카멜리아|근린공원|서울숲|올림픽공원|하늘공원/.test(text)
  ) {
    return 'PARK_GARDEN';
  }
  if (
    cidSet.has('222119') ||
    /박물관|미술관|전시|한옥|산성|성곽|화성|고궁|궁궐|사찰|유적|문화마을|차이나타운|전등사|불국사|첨성대|공산성|궁남지|안동하회/.test(text)
  ) {
    return 'CULTURE';
  }
  if (
    cidSet.has('222118') ||
    /폭포|계곡|산|국립공원|습지|주상절리|바람의언덕|비자림|일출봉|죽녹원|도담삼봉|의림지|미륵산/.test(text)
  ) {
    return 'NATURE';
  }
  if (cidSet.has('222122')) {
    return 'PARK_GARDEN';
  }
  if (/야경|타워|전망|시장|골목|한강공원|센트럴파크|더베이|동궁과월지/.test(text)) {
    return 'NIGHT_OTHER';
  }

  return 'NIGHT_OTHER';
}

export function getAuditKey(place: Pick<Place, 'id' | 'naverSid'>): string {
  return place.naverSid || place.id;
}

export function resolvePlaceAudit(
  place: Pick<Place, 'id' | 'naverSid' | 'available' | 'mismatchDetails'>,
  auditRecords?: Record<string, AuditRecord>
): AuditRecord | null {
  const key = getAuditKey(place);
  const saved = auditRecords?.[key] ?? (place.naverSid ? auditRecords?.[place.naverSid] : undefined);
  if (saved) return saved;
  if (place.available === false || place.mismatchDetails?.includes('UNAVAILABLE')) {
    return {
      status: 'CLOSED',
      reason: '네이버 즐겨찾기 폐업/삭제 표시',
      checkedAt: '',
    };
  }
  return null;
}

export function classifyFoodCuisine(
  place: Pick<Place, 'categoryGroup' | 'cidPath' | 'subCategory' | 'name'>
): FoodCuisine | null {
  if (place.categoryGroup !== 'FOOD') return null;

  const cidSet = new Set(place.cidPath || []);
  if (cidSet.has('220037') || cidSet.has('220048') || cidSet.has('220049')) {
    return 'KOREAN';
  }
  if (cidSet.has('220039')) return 'CHINESE';
  if (cidSet.has('220038')) return 'JAPANESE';

  const text = `${place.subCategory || ''} ${place.name || ''}`;
  if (/중식|중국|짜장|짬뽕|마라|딤섬|양꼬치|훠궈|중화|탕수육|반점|사천|광동|우육면|만두전골/.test(text)) {
    return 'CHINESE';
  }
  if (/일식|초밥|스시|라멘|돈까스|돈가스|소바|우동|이자카야|사시미|텐동|카츠|오마카세|규카츠|덮밥|모츠나베|가이세키|스시야|야키토리|텐푸라|오코노미야키|소바키리/.test(text)) {
    return 'JAPANESE';
  }
  if (/한식|국수|국밥|냉면|찌개|전골|고기|삼겹|갈비|순두부|설렁탕|감자탕|해장국|백반|한정식|삼계탕|보쌈|족발|칼국수|만두|막국수|부대찌개|매운탕|추어탕|장어|생선|회|해물|조개|닭갈비|찜닭|분식|떡볶이|순대|곰탕|비빔밥|두부|오리|곱창|막창|닭볶음|쌈밥|청국장|된장|김치|주꾸미|낙지|아귀|게장|물회|파전|정식|치킨|통닭|한우|평양|평냉|돼지국밥|육회|삼계|미역국|도토리|막걸리|전통|궁중/.test(text)) {
    return 'KOREAN';
  }

  return 'OTHER';
}

export function getCategoryMeta(group: CategoryGroup): CategoryMeta {
  return CATEGORY_META[group] ?? CATEGORY_META.OTHER;
}

export function getMarkerSvgDataUrl(group: CategoryGroup, active = false): string {
  const { color } = getCategoryMeta(group);
  const size = active ? 36 : 26;
  const r = active ? 13 : 9.5;
  const cx = size / 2;
  const strokeWidth = active ? 3 : 2.2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <circle cx="${cx}" cy="${cx}" r="${r}" fill="${color}" stroke="#121214" stroke-width="${strokeWidth}" />
    <circle cx="${cx}" cy="${cx}" r="${active ? 4.5 : 3}" fill="#121214" />
  </svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}
