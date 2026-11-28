import { AuditRecord, CategoryGroup, FoodCuisine, Place } from '@/types/place';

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
