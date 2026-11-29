import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  CategoryGroup,
  FoodCuisine,
  MapBounds,
  MapTheme,
  SheetSnap,
  SortOption,
  StudioMode,
  ThemeTabEntry,
  TravelSubCategory,
} from '@/types/place';

export type CollectionFilter = 'ALL' | 'FAVORITES' | 'VISITED';

export const UNIFIED_THEME_ID = '__unified__';
export const CATCHTABLE_THEME_ID = '__catchtable__';
export const TRAVEL_THEME_ID = '__travel__';
export const DEFAULT_THEME_ID = '7dd3ac3f3d284d7cb2557aa3615bdde7';

export const BUILTIN_THEMES: ThemeTabEntry[] = [
  {
    id: UNIFIED_THEME_ID,
    name: '통합 추천 장소',
    memo: '등록된 전체 테마 통합 (중복 자동 제거)',
    isBuiltin: true,
    isStatic: false,
  },
  {
    id: CATCHTABLE_THEME_ID,
    name: '캐치테이블',
    memo: '흑백요리사(시즌 1·2) · 미쉐린 가이드 · 블루리본 전국 큐레이션',
    externalLink: 'https://app.catchtable.co.kr/',
    isBuiltin: true,
    isStatic: false,
    themeCategory: 'food',
  },
  {
    id: TRAVEL_THEME_ID,
    name: '드라이브 · 여행',
    memo: '전국 드라이브코스 · 여행지 큐레이션 + 네이버 여행 리스트 통합',
    isBuiltin: true,
    isStatic: false,
    themeCategory: 'travel',
  },
  {
    id: DEFAULT_THEME_ID,
    name: '수도권 맛집',
    memo: '경기·인천 드라이브 맛집 & 카페 큐레이션',
    isBuiltin: true,
    isStatic: true,
    count: 434,
  },
  {
    id: '3bc0ada1fde949a1a4aeb399333026c6',
    name: '로스터리샵 리스트(by 조갓삼)',
    memo: '스페셜티 원두를 로스팅하여 온오프라인으로 판매하는 카페',
    sourceUrl: 'https://naver.me/FLyxiKTm',
    isBuiltin: true,
    isStatic: false,
    count: 242,
  },
];

export interface BoundsPadding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface FocusRequest {
  lat: number;
  lng: number;
  zoom?: number;
  bounds?: MapBounds;
  boundsPadding?: BoundsPadding;
  offsetForSheet?: boolean;
  nonce: number;
}

export interface UserLocation {
  lat: number;
  lng: number;
}

function formatTodayDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}.${m}.${day}`;
}

interface AppState {
  searchQuery: string;
  categoryGroup: 'ALL' | CategoryGroup;
  foodCuisine: 'ALL' | FoodCuisine;
  travelSubCategory: 'ALL' | TravelSubCategory;
  sido: 'ALL' | string;
  sigungu: 'ALL' | string;
  collectionFilter: CollectionFilter;
  sortBy: SortOption;
  boundsFilter: MapBounds | null;
  liveBounds: MapBounds | null;
  selectedPlaceId: string | null;
  hoveredPlaceId: string | null;
  userLocation: UserLocation | null;
  focusRequest: FocusRequest | null;
  sheetSnap: SheetSnap;

  // Meshy Studio workspace state
  studioMode: StudioMode;
  inspectorOpen: boolean;
  mapTheme: MapTheme;
  selectedTag: 'ALL' | string;
  selectedSubCategory: 'ALL' | string;
  activeListId: 'ALL' | string;
  catchtableTheme: 'ALL' | string;
  hideClosed: boolean;

  // Dynamic theme tabs
  activeThemeId: string;
  customThemes: ThemeTabEntry[];

  // Persisted user collections
  favorites: string[];
  visited: string[];
  visitedDates: Record<string, string>;
  memos: Record<string, string>;

  setSearchQuery: (q: string) => void;
  setCategoryGroup: (cat: 'ALL' | CategoryGroup) => void;
  setFoodCuisine: (cuisine: 'ALL' | FoodCuisine) => void;
  setTravelSubCategory: (sub: 'ALL' | TravelSubCategory) => void;
  setSido: (sido: string) => void;
  setSigungu: (sigungu: string) => void;
  setCollectionFilter: (filter: CollectionFilter) => void;
  setSortBy: (sort: SortOption) => void;
  setBoundsFilter: (bounds: MapBounds | null) => void;
  setLiveBounds: (bounds: MapBounds | null) => void;
  setHoveredPlaceId: (id: string | null) => void;
  setUserLocation: (loc: UserLocation | null) => void;
  setSheetSnap: (snap: SheetSnap) => void;
  setStudioMode: (mode: StudioMode) => void;
  setInspectorOpen: (open: boolean) => void;
  setMapTheme: (theme: MapTheme) => void;
  setSelectedTag: (tag: string) => void;
  setSelectedSubCategory: (sub: string) => void;
  setActiveListId: (listId: string) => void;
  setCatchtableTheme: (theme: string) => void;
  setHideClosed: (hide: boolean) => void;
  setActiveThemeId: (id: string) => void;
  addCustomTheme: (theme: ThemeTabEntry, activate?: boolean) => void;
  removeCustomTheme: (id: string) => void;
  requestFocus: (lat: number, lng: number, zoom?: number) => void;
  requestBounds: (bounds: MapBounds, boundsPadding?: BoundsPadding) => void;
  selectPlace: (id: string | null, focusCoords?: { lat: number; lng: number; zoom?: number }) => void;
  resetFilters: () => void;

  toggleFavorite: (id: string) => void;
  toggleVisited: (id: string) => void;
  setMemo: (id: string, memo: string) => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      searchQuery: '',
      categoryGroup: 'ALL',
      foodCuisine: 'ALL',
      travelSubCategory: 'ALL',
      sido: 'ALL',
      sigungu: 'ALL',
      collectionFilter: 'ALL',
      sortBy: 'latest',
      boundsFilter: null,
      liveBounds: null,
      selectedPlaceId: null,
      hoveredPlaceId: null,
      userLocation: null,
      focusRequest: null,
      sheetSnap: 'closed',

      studioMode: 'map',
      inspectorOpen: true,
      mapTheme: 'dark',
      selectedTag: 'ALL',
      selectedSubCategory: 'ALL',
      activeListId: 'ALL',
      catchtableTheme: 'ALL',
      hideClosed: true,

      activeThemeId: DEFAULT_THEME_ID,
      customThemes: [],

      favorites: [],
      visited: [],
      visitedDates: {},
      memos: {},

      setSearchQuery: (searchQuery) => set({ searchQuery }),
      setCategoryGroup: (categoryGroup) =>
        set((state) => ({
          categoryGroup,
          foodCuisine: categoryGroup === 'FOOD' ? state.foodCuisine : 'ALL',
          travelSubCategory:
            categoryGroup === 'TRAVEL' || categoryGroup === 'ALL'
              ? state.travelSubCategory
              : 'ALL',
          selectedSubCategory: 'ALL',
          selectedPlaceId: null,
          hoveredPlaceId: null,
        })),
      setFoodCuisine: (foodCuisine) =>
        set({ foodCuisine, selectedPlaceId: null, hoveredPlaceId: null }),
      setTravelSubCategory: (travelSubCategory) =>
        set({ travelSubCategory, selectedPlaceId: null, hoveredPlaceId: null }),
      setSido: (sido) =>
        set({ sido, sigungu: 'ALL', selectedPlaceId: null, hoveredPlaceId: null }),
      setSigungu: (sigungu) =>
        set({ sigungu, selectedPlaceId: null, hoveredPlaceId: null }),
      setCollectionFilter: (collectionFilter) =>
        set({ collectionFilter, selectedPlaceId: null, hoveredPlaceId: null }),
      setSortBy: (sortBy) => set({ sortBy }),
      setBoundsFilter: (boundsFilter) => set({ boundsFilter }),
      setLiveBounds: (liveBounds) => set({ liveBounds }),
      setHoveredPlaceId: (hoveredPlaceId) => set({ hoveredPlaceId }),
      setUserLocation: (userLocation) => set({ userLocation }),
      setSheetSnap: (sheetSnap) => set({ sheetSnap }),
      setStudioMode: (studioMode) =>
        set((state) => ({
          studioMode,
          selectedPlaceId: studioMode === 'saved' ? null : state.selectedPlaceId,
          hoveredPlaceId: studioMode === 'saved' ? null : state.hoveredPlaceId,
          sheetSnap:
            studioMode === 'saved'
              ? state.sheetSnap === 'closed'
                ? 'half'
                : state.sheetSnap
              : studioMode === 'event-course' ||
                  studioMode === 'event-stamp' ||
                  studioMode === 'event-audit'
                ? 'closed'
                : state.sheetSnap,
          collectionFilter:
            studioMode === 'saved'
              ? state.collectionFilter === 'ALL'
                ? 'FAVORITES'
                : state.collectionFilter
              : studioMode === 'map' && state.collectionFilter !== 'ALL'
                ? 'ALL'
                : state.collectionFilter,
        })),
      setInspectorOpen: (inspectorOpen) => set({ inspectorOpen }),
      setMapTheme: (mapTheme) => set({ mapTheme }),
      setSelectedTag: (selectedTag) =>
        set({ selectedTag, selectedPlaceId: null, hoveredPlaceId: null }),
      setSelectedSubCategory: (selectedSubCategory) =>
        set({ selectedSubCategory, selectedPlaceId: null, hoveredPlaceId: null }),
      setActiveListId: (activeListId) =>
        set({ activeListId, selectedPlaceId: null, hoveredPlaceId: null }),
      setCatchtableTheme: (catchtableTheme) =>
        set({ catchtableTheme, selectedPlaceId: null, hoveredPlaceId: null }),
      setHideClosed: (hideClosed) => set({ hideClosed }),
      setActiveThemeId: (activeThemeId) => set({ activeThemeId }),

      addCustomTheme: (theme, activate = true) =>
        set((state) => {
          const isBuiltin = BUILTIN_THEMES.some((b) => b.id === theme.id);
          if (isBuiltin) {
            return activate ? { activeThemeId: theme.id } : {};
          }
          const exists = state.customThemes.some((t) => t.id === theme.id);
          const nextCustom = exists
            ? state.customThemes.map((t) => (t.id === theme.id ? { ...t, ...theme } : t))
            : [...state.customThemes, theme];
          return {
            customThemes: nextCustom,
            activeThemeId: activate ? theme.id : state.activeThemeId,
          };
        }),

      removeCustomTheme: (id) =>
        set((state) => {
          const nextCustom = state.customThemes.filter((t) => t.id !== id);
          return {
            customThemes: nextCustom,
            activeThemeId: state.activeThemeId === id ? DEFAULT_THEME_ID : state.activeThemeId,
          };
        }),

      requestFocus: (lat, lng, zoom) =>
        set({
          focusRequest: { lat, lng, zoom, nonce: Date.now() + Math.random() },
        }),

      requestBounds: (bounds, boundsPadding) =>
        set({
          focusRequest: {
            lat: (bounds.north + bounds.south) / 2,
            lng: (bounds.east + bounds.west) / 2,
            bounds,
            boundsPadding,
            nonce: Date.now() + Math.random(),
          },
        }),

      selectPlace: (id, focusCoords) =>
        set((state) => ({
          selectedPlaceId: id,
          inspectorOpen: id ? true : state.inspectorOpen,
          sheetSnap: id ? 'half' : state.sheetSnap,
          focusRequest: focusCoords
            ? {
                lat: focusCoords.lat,
                lng: focusCoords.lng,
                zoom: focusCoords.zoom ?? 14,
                offsetForSheet: Boolean(id),
                nonce: Date.now() + Math.random(),
              }
            : state.focusRequest,
        })),

      resetFilters: () =>
        set({
          searchQuery: '',
          categoryGroup: 'ALL',
          foodCuisine: 'ALL',
          travelSubCategory: 'ALL',
          sido: 'ALL',
          sigungu: 'ALL',
          collectionFilter: 'ALL',
          boundsFilter: null,
          selectedTag: 'ALL',
          selectedSubCategory: 'ALL',
          activeListId: 'ALL',
          catchtableTheme: 'ALL',
          selectedPlaceId: null,
          hoveredPlaceId: null,
        }),

      toggleFavorite: (id) =>
        set((state) => ({
          favorites: state.favorites.includes(id)
            ? state.favorites.filter((item) => item !== id)
            : [...state.favorites, id],
        })),

      toggleVisited: (id) =>
        set((state) => {
          const exists = state.visited.includes(id);
          const nextDates = { ...state.visitedDates };
          if (exists) {
            delete nextDates[id];
          } else {
            nextDates[id] = formatTodayDate();
          }
          return {
            visited: exists
              ? state.visited.filter((item) => item !== id)
              : [...state.visited, id],
            visitedDates: nextDates,
          };
        }),

      setMemo: (id, memo) =>
        set((state) => {
          const next = { ...state.memos };
          if (memo.trim() === '') {
            delete next[id];
          } else {
            next[id] = memo;
          }
          return { memos: next };
        }),
    }),
    {
      name: 'metro-food-map-user-v1',
      partialize: (state) => ({
        favorites: state.favorites,
        visited: state.visited,
        visitedDates: state.visitedDates,
        memos: state.memos,
        mapTheme: state.mapTheme,
        customThemes: state.customThemes,
        hideClosed: state.hideClosed,
      }),
    }
  )
);
