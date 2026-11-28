import { CategoryGroup } from '@/types/place';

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
