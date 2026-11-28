export type CategoryGroup = 'FOOD' | 'CAFE' | 'TRAVEL' | 'OTHER';

export type FoodCuisine = 'KOREAN' | 'CHINESE' | 'JAPANESE' | 'OTHER';

export type TravelSubCategory =
  | 'DRIVE_COAST'
  | 'NATURE'
  | 'PARK_GARDEN'
  | 'CULTURE'
  | 'THEME_ACTIVITY'
  | 'CAMPING'
  | 'KIDS'
  | 'NIGHT_OTHER';

export type ThemeCategory = 'food' | 'travel' | 'mixed';

export type AuditStatus = 'OPEN' | 'CLOSED' | 'SUSPECT';

export interface AuditRecord {
  status: AuditStatus;
  reason: string;
  checkedAt: string;
  manual?: boolean;
}

export type PlaceCategory =
  | '음식점'
  | '카페'
  | '여행'
  | '쇼핑'
  | '생활/문화'
  | 'BAR'
  | '숙박'
  | '교육'
  | string;

export interface PlaceLinks {
  naverPlace: string;
  naverMobile: string;
  kakaoSearch: string;
  kakaoDirections: string;
  naverDirections: string;
  tmapUrl: string;
  kakaoPlaceUrl?: string;
  catchtableUrl?: string;
}

export interface PlaceCuration {
  summary?: string;
  tags?: string[];
  parking?: boolean;
}

export interface Place {
  id: string;
  naverSid: string;
  name: string;
  category: PlaceCategory;
  categoryGroup: CategoryGroup;
  sido: string;
  sigungu: string;
  address: string;
  lat: number;
  lng: number;
  available: boolean;
  registeredAt: number;
  updatedAt: number;
  cidPath: string[];
  rcode: string;
  links: PlaceLinks;
  subCategory?: string;
  phone?: string;
  curation?: PlaceCuration;
  listId?: string;
  listName?: string;
  mismatchDetails?: string[];
  sourceThemes?: string[];
  sourceType?: 'naver' | 'catchtable' | 'travel';
  themeBadges?: string[];
  chefName?: string;
  isCustomCatchtable?: boolean;
  travelSubCategory?: TravelSubCategory;
  driveTip?: string;
}

export interface DatasetMeta {
  folderName: string;
  author: string;
  shareId: string;
  syncedAt: string;
  totalCount: number;
  categoryGroupCounts: Record<CategoryGroup, number>;
  sidoCounts: Record<string, number>;
  memo?: string;
  externalLink?: string;
  sourceUrl?: string;
  duplicateRemovedCount?: number;
}

export interface ThemeTabEntry {
  id: string;
  name: string;
  memo?: string;
  sourceUrl?: string;
  externalLink?: string;
  isBuiltin?: boolean;
  isStatic?: boolean;
  count?: number;
  themeCategory?: ThemeCategory;
}

export interface PlacesDataset {
  meta: DatasetMeta;
  places: Place[];
}

export interface MapBounds {
  north: number;
  south: number;
  east: number;
  west: number;
}

export type SortOption = 'latest' | 'distance' | 'name';

export type SheetSnap = 'closed' | 'half' | 'full';

export type MapTheme = 'dark' | 'light';

export type StudioMode = 'map' | 'saved' | 'event-course' | 'event-stamp' | 'event-audit';

export interface CourseRoute {
  main: Place;
  companion: Place | null;
  distanceKm?: number;
  fitNonce: number;
}
