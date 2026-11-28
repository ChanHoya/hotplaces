'use client';

import {
  Award,
  Bookmark,
  Dices,
  ExternalLink,
  FolderPlus,
  Loader2,
  Map as MapIcon,
  Moon,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Sun,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  classifyFoodCuisine,
  classifyTravelSubCategory,
  getAuditKey,
  getTravelSubCategoryLabel,
  resolvePlaceAudit,
} from '@/lib/categories';
import { getDistanceKm, getNearbyCompanionPlaces, isWithinBounds } from '@/lib/geo';
import { buildUnifiedDataset, getDatasetViewport } from '@/lib/naver-parser';
import {
  BUILTIN_THEMES,
  CATCHTABLE_THEME_ID,
  CollectionFilter,
  DEFAULT_THEME_ID,
  TRAVEL_THEME_ID,
  UNIFIED_THEME_ID,
  useAppStore,
} from '@/store/useAppStore';
import {
  AuditRecord,
  CategoryGroup,
  CourseRoute,
  FoodCuisine,
  Place,
  PlacesDataset,
  StudioMode,
  ThemeTabEntry,
  TravelSubCategory,
} from '@/types/place';
import AddThemeModal from './AddThemeModal';
import CatchtableImportModal from './CatchtableImportModal';
import EventAuditPanel from './EventAuditPanel';
import EventCoursePanel from './EventCoursePanel';
import EventStampPanel from './EventStampPanel';
import FilterBar from './FilterBar';
import MapContainer from './map/MapContainer';
import MobileBottomSheet from './MobileBottomSheet';
import PlaceDetail from './PlaceDetail';
import PlaceList, { PlaceWithDistance } from './PlaceList';

interface FoodMapAppProps {
  dataset: PlacesDataset;
  catchtableDataset: PlacesDataset;
  travelDataset: PlacesDataset;
}

const VALID_CAT_GROUPS = new Set<CategoryGroup>(['FOOD', 'CAFE', 'TRAVEL', 'OTHER']);
const VALID_CUISINES = new Set<FoodCuisine>(['KOREAN', 'CHINESE', 'JAPANESE', 'OTHER']);
const VALID_TRAVEL_SUBS = new Set<TravelSubCategory>([
  'DRIVE_COAST',
  'NATURE',
  'PARK_GARDEN',
  'CULTURE',
  'THEME_ACTIVITY',
  'CAMPING',
  'KIDS',
  'NIGHT_OTHER',
]);
const emptySubscribe = () => () => {};

function pickCourseCandidate(
  candidates: Place[],
  allPlaces: Place[],
  excludeId?: string
): Place | null {
  if (candidates.length === 0) return null;
  const pool =
    candidates.length > 1 && excludeId
      ? candidates.filter((p) => p.id !== excludeId)
      : candidates;
  const withCompanion = pool.filter(
    (p) => getNearbyCompanionPlaces(p, allPlaces, 15, 1).length > 0
  );
  const source = withCompanion.length > 0 ? withCompanion : pool;
  return source[Math.floor(Math.random() * source.length)] ?? null;
}

export default function FoodMapApp({
  dataset,
  catchtableDataset,
  travelDataset,
}: FoodMapAppProps) {
  const searchParams = useSearchParams();
  const desktopSearchRef = useRef<HTMLInputElement | null>(null);
  const mobileSearchRef = useRef<HTMLInputElement | null>(null);
  const urlInitializedRef = useRef(false);

  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [locating, setLocating] = useState(false);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [addThemeOpen, setAddThemeOpen] = useState(false);
  const [catchtableImportOpen, setCatchtableImportOpen] = useState(false);
  const [loadedDatasets, setLoadedDatasets] = useState<Record<string, PlacesDataset>>(() => ({
    [dataset.meta.shareId]: dataset,
    [CATCHTABLE_THEME_ID]: catchtableDataset,
    [TRAVEL_THEME_ID]: travelDataset,
  }));
  const [serverThemes, setServerThemes] = useState<ThemeTabEntry[]>([]);
  const [auditRecords, setAuditRecords] = useState<Record<string, AuditRecord>>({});
  const [themeLoading, setThemeLoading] = useState(false);
  const [themeError, setThemeError] = useState<string | null>(null);
  const lastThemesSyncRef = useRef<number>(0);
  const [courseState, setCourseState] = useState<{ placeId: string; fitNonce: number } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const {
    searchQuery,
    categoryGroup,
    foodCuisine,
    travelSubCategory,
    sido,
    sigungu,
    collectionFilter,
    sortBy,
    boundsFilter,
    selectedPlaceId,
    userLocation,
    studioMode,
    inspectorOpen,
    mapTheme,
    selectedTag,
    selectedSubCategory,
    activeListId,
    catchtableTheme,
    hideClosed,
    activeThemeId,
    customThemes,
    favorites,
    visited,
    setSearchQuery,
    setCategoryGroup,
    setFoodCuisine,
    setTravelSubCategory,
    setSido,
    setSigungu,
    setCollectionFilter,
    setSortBy,
    setUserLocation,
    setStudioMode,
    setInspectorOpen,
    setSheetSnap,
    setMapTheme,
    setActiveListId,
    setCatchtableTheme,
    setActiveThemeId,
    addCustomTheme,
    removeCustomTheme,
    resetFilters,
    requestFocus,
    selectPlace,
  } = useAppStore();

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const nonUnifiedThemes: ThemeTabEntry[] = useMemo(() => {
    const merged: ThemeTabEntry[] = BUILTIN_THEMES.filter((t) => t.id !== UNIFIED_THEME_ID);
    const seen = new Set(merged.map((t) => t.id));

    for (const t of serverThemes) {
      if (!seen.has(t.id)) {
        seen.add(t.id);
        merged.push(t);
      }
    }
    if (mounted) {
      for (const t of customThemes) {
        if (!seen.has(t.id)) {
          seen.add(t.id);
          merged.push(t);
        }
      }
    }
    return merged;
  }, [mounted, serverThemes, customThemes]);

  const mergedTravelDataset = useMemo(() => {
    const travelExtraEntries = nonUnifiedThemes
      .filter(
        (t) =>
          t.id !== TRAVEL_THEME_ID &&
          t.themeCategory === 'travel' &&
          Boolean(loadedDatasets[t.id])
      )
      .map((t) => ({
        themeName: loadedDatasets[t.id].meta.folderName || t.name,
        dataset: loadedDatasets[t.id],
      }));

    if (travelExtraEntries.length === 0) {
      return loadedDatasets[TRAVEL_THEME_ID] || travelDataset;
    }

    const baseDs = loadedDatasets[TRAVEL_THEME_ID] || travelDataset;
    const built = buildUnifiedDataset([
      { themeName: baseDs.meta.folderName, dataset: baseDs },
      ...travelExtraEntries,
    ]);
    return {
      ...built,
      meta: {
        ...built.meta,
        folderName: '드라이브 · 여행',
        shareId: TRAVEL_THEME_ID,
        memo: `전국 드라이브코스 · 여행지 큐레이션 + 네이버 여행 리스트 ${travelExtraEntries.length}개 통합 (${built.places.length}곳)`,
      },
    };
  }, [nonUnifiedThemes, loadedDatasets, travelDataset]);

  const unifiedDataset = useMemo(() => {
    const entries = nonUnifiedThemes
      .filter((t) => Boolean(loadedDatasets[t.id]))
      .map((t) => ({
        themeName: loadedDatasets[t.id].meta.folderName || t.name,
        dataset: loadedDatasets[t.id],
      }));
    return buildUnifiedDataset(entries.length > 0 ? entries : [{ themeName: dataset.meta.folderName, dataset }]);
  }, [nonUnifiedThemes, loadedDatasets, dataset]);

  const allThemes: ThemeTabEntry[] = useMemo(() => {
    const unifiedMeta = BUILTIN_THEMES[0];
    const mappedNonUnified = nonUnifiedThemes.map((t) => {
      const ds = t.id === TRAVEL_THEME_ID ? mergedTravelDataset : loadedDatasets[t.id];
      return ds
        ? {
            ...t,
            name: t.isBuiltin ? ds.meta.folderName || t.name : t.name,
            memo: ds.meta.memo ?? t.memo,
            externalLink: ds.meta.externalLink ?? t.externalLink,
            count: ds.meta.totalCount,
          }
        : t;
    });

    const loadedAll = nonUnifiedThemes.every((t) => Boolean(loadedDatasets[t.id]));
    const unifiedTab: ThemeTabEntry = {
      ...unifiedMeta,
      memo: loadedAll
        ? unifiedDataset.meta.memo
        : `${nonUnifiedThemes.length}개 전체 테마 통합 (클릭 시 전체 로딩)`,
      count: loadedAll ? unifiedDataset.meta.totalCount : undefined,
    };

    return [unifiedTab, ...mappedNonUnified];
  }, [nonUnifiedThemes, loadedDatasets, mergedTravelDataset, unifiedDataset]);

  // Sync shared server themes and audit records on mount and when tab becomes visible
  useEffect(() => {
    let active = true;
    const syncServerState = () => {
      const now = Date.now();
      if (now - lastThemesSyncRef.current < 15000) return;
      lastThemesSyncRef.current = now;
      fetch('/api/themes', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (active && Array.isArray(data?.themes)) {
            setServerThemes(data.themes as ThemeTabEntry[]);
          }
        })
        .catch(() => {
          // ignore transient network errors
        });

      fetch('/api/audit-places', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (active && data?.records && typeof data.records === 'object') {
            setAuditRecords(data.records as Record<string, AuditRecord>);
          }
        })
        .catch(() => {
          // ignore transient network errors
        });

      fetch('/api/catchtable', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (active && data?.dataset?.meta?.shareId === CATCHTABLE_THEME_ID) {
            setLoadedDatasets((prev) => ({
              ...prev,
              [CATCHTABLE_THEME_ID]: data.dataset as PlacesDataset,
            }));
          }
        })
        .catch(() => {
          // ignore transient network errors
        });
    };

    syncServerState();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncServerState();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const activeDataset =
    activeThemeId === UNIFIED_THEME_ID
      ? unifiedDataset
      : activeThemeId === TRAVEL_THEME_ID
        ? mergedTravelDataset
        : loadedDatasets[activeThemeId] || dataset;
  const activeTheme = allThemes.find((t) => t.id === activeThemeId) || allThemes[1] || allThemes[0];
  const isDefaultTheme = activeThemeId === dataset.meta.shareId;

  const loadUnifiedDatasets = useCallback(
    async (options?: { force?: boolean; selectPlaceSid?: string }) => {
      let latestServerThemes = serverThemes;
      if (options?.force || latestServerThemes.length === 0) {
        try {
          const tRes = await fetch('/api/themes', { cache: 'no-store' });
          if (tRes.ok) {
            const tData = await tRes.json();
            if (Array.isArray(tData?.themes)) {
              latestServerThemes = tData.themes as ThemeTabEntry[];
              setServerThemes(latestServerThemes);
            }
          }
        } catch {
          // ignore
        }
      }

      const mergedList: ThemeTabEntry[] = BUILTIN_THEMES.filter((t) => t.id !== UNIFIED_THEME_ID);
      const seenIds = new Set(mergedList.map((t) => t.id));
      for (const t of [...latestServerThemes, ...customThemes]) {
        if (!seenIds.has(t.id)) {
          seenIds.add(t.id);
          mergedList.push(t);
        }
      }

      const missing = mergedList.filter((t) => options?.force || !loadedDatasets[t.id]);
      if (missing.length > 0) {
        setThemeLoading(true);
        setThemeError(null);
        const results = await Promise.allSettled(
          missing.map(async (t) => {
            if (t.id === TRAVEL_THEME_ID) {
              return loadedDatasets[TRAVEL_THEME_ID] || travelDataset;
            }
            if (t.id === CATCHTABLE_THEME_ID) {
              const res = await fetch('/api/catchtable', { cache: 'no-store' });
              if (!res.ok) throw new Error(`Failed ${t.name}`);
              const data = await res.json();
              return data.dataset as PlacesDataset;
            }
            const input = t.sourceUrl || t.id;
            const res = await fetch(`/api/naver-list?input=${encodeURIComponent(input)}`);
            if (!res.ok) throw new Error(`Failed ${t.name}`);
            return (await res.json()) as PlacesDataset;
          })
        );
        const nextMap: Record<string, PlacesDataset> = { ...loadedDatasets };
        for (const r of results) {
          if (r.status === 'fulfilled') {
            nextMap[r.value.meta.shareId] = r.value;
          }
        }
        setLoadedDatasets(nextMap);
        setThemeLoading(false);

        const entries = mergedList
          .filter((t) => Boolean(nextMap[t.id]))
          .map((t) => ({
            themeName: nextMap[t.id].meta.folderName || t.name,
            dataset: nextMap[t.id],
          }));
        const built = buildUnifiedDataset(entries);
        if (options?.selectPlaceSid) {
          const found = built.places.find(
            (p) => p.naverSid === options.selectPlaceSid || p.id === options.selectPlaceSid
          );
          if (found) {
            selectPlace(found.id, { lat: found.lat, lng: found.lng, zoom: 14 });
            return;
          }
        }
        const vp = getDatasetViewport(built.places);
        requestFocus(vp.lat, vp.lng, vp.zoom);
        return;
      }

      const entries = mergedList
        .filter((t) => Boolean(loadedDatasets[t.id]))
        .map((t) => ({
          themeName: loadedDatasets[t.id].meta.folderName || t.name,
          dataset: loadedDatasets[t.id],
        }));
      const built = buildUnifiedDataset(entries);
      if (options?.selectPlaceSid) {
        const found = built.places.find(
          (p) => p.naverSid === options.selectPlaceSid || p.id === options.selectPlaceSid
        );
        if (found) {
          selectPlace(found.id, { lat: found.lat, lng: found.lng, zoom: 14 });
          return;
        }
      }
      const vp = getDatasetViewport(built.places);
      requestFocus(vp.lat, vp.lng, vp.zoom);
    },
    [serverThemes, customThemes, loadedDatasets, travelDataset, selectPlace, requestFocus]
  );

  const handleManualAudit = useCallback(
    async (place: Place, status: 'OPEN' | 'CLOSED') => {
      try {
        const res = await fetch('/api/audit-places', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            manualOverride: {
              auditKey: getAuditKey(place),
              naverSid: place.naverSid,
              status,
            },
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || '상태 변경에 실패했습니다.');
        }
        if (data?.records) {
          setAuditRecords(data.records as Record<string, AuditRecord>);
        }
        showToast(
          status === 'CLOSED'
            ? `"${place.name}"을(를) 폐업 의심으로 등록했습니다.`
            : `"${place.name}"을(를) 정상 영업 장소로 복구했습니다.`
        );
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : '상태 변경에 실패했습니다.');
      }
    },
    [showToast]
  );

  const loadTravelDatasets = useCallback(
    async (options?: { force?: boolean; selectPlaceId?: string; skipViewport?: boolean }) => {
      const travelSubThemes = nonUnifiedThemes.filter(
        (t) => t.id !== TRAVEL_THEME_ID && t.themeCategory === 'travel'
      );
      const missing = travelSubThemes.filter(
        (t) => options?.force || !loadedDatasets[t.id]
      );

      let nextMap = loadedDatasets;
      if (missing.length > 0) {
        setThemeLoading(true);
        setThemeError(null);
        const results = await Promise.allSettled(
          missing.map(async (t) => {
            const input = t.sourceUrl || t.id;
            const res = await fetch(`/api/naver-list?input=${encodeURIComponent(input)}`);
            if (!res.ok) throw new Error(`Failed ${t.name}`);
            return (await res.json()) as PlacesDataset;
          })
        );
        nextMap = { ...loadedDatasets };
        for (const r of results) {
          if (r.status === 'fulfilled') {
            nextMap[r.value.meta.shareId] = r.value;
          }
        }
        setLoadedDatasets(nextMap);
        setThemeLoading(false);
      }

      const baseDs = nextMap[TRAVEL_THEME_ID] || travelDataset;
      const extra = travelSubThemes
        .filter((t) => Boolean(nextMap[t.id]))
        .map((t) => ({
          themeName: nextMap[t.id].meta.folderName || t.name,
          dataset: nextMap[t.id],
        }));
      const combined =
        extra.length > 0
          ? buildUnifiedDataset([{ themeName: baseDs.meta.folderName, dataset: baseDs }, ...extra])
          : baseDs;

      if (options?.selectPlaceId) {
        const found = combined.places.find(
          (p) => p.id === options.selectPlaceId || p.naverSid === options.selectPlaceId
        );
        if (found) {
          selectPlace(found.id, { lat: found.lat, lng: found.lng, zoom: 14 });
          return;
        }
      }
      if (!options?.skipViewport) {
        const vp = getDatasetViewport(combined.places);
        requestFocus(vp.lat, vp.lng, vp.zoom);
      }
    },
    [nonUnifiedThemes, loadedDatasets, travelDataset, selectPlace, requestFocus]
  );

  const loadCatchtableDataset = useCallback(
    async (options?: { selectPlaceId?: string; skipViewport?: boolean }) => {
      setThemeLoading(true);
      setThemeError(null);
      try {
        const res = await fetch('/api/catchtable', { cache: 'no-store' });
        const data = await res.json();
        if (!res.ok || !data?.dataset) {
          throw new Error(data?.error || '캐치테이블 목록을 불러오지 못했습니다.');
        }
        const loaded = data.dataset as PlacesDataset;
        setLoadedDatasets((prev) => ({
          ...prev,
          [CATCHTABLE_THEME_ID]: loaded,
        }));
        if (options?.selectPlaceId) {
          const found = loaded.places.find(
            (p) => p.id === options.selectPlaceId || p.naverSid === options.selectPlaceId
          );
          if (found) {
            selectPlace(found.id, { lat: found.lat, lng: found.lng, zoom: 14 });
            return;
          }
        }
        if (!options?.skipViewport) {
          const vp = getDatasetViewport(loaded.places);
          requestFocus(vp.lat, vp.lng, vp.zoom);
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : '캐치테이블 목록을 불러오지 못했습니다.';
        setThemeError(msg);
        showToast(msg);
      } finally {
        setThemeLoading(false);
      }
    },
    [requestFocus, selectPlace, showToast]
  );

  const handleCatchtableImported = useCallback(
    (updatedDataset: PlacesDataset, addedCount: number) => {
      setLoadedDatasets((prev) => ({
        ...prev,
        [CATCHTABLE_THEME_ID]: updatedDataset,
      }));
      selectPlace(null);
      resetFilters();
      setActiveThemeId(CATCHTABLE_THEME_ID);
      const vp = getDatasetViewport(updatedDataset.places);
      requestFocus(vp.lat, vp.lng, vp.zoom);
      showToast(`캐치테이블 업소 ${addedCount}곳을 서버에 일괄 등록했습니다.`);
    },
    [requestFocus, resetFilters, selectPlace, setActiveThemeId, showToast]
  );

  const loadThemeDataset = useCallback(
    async (
      themeIdOrUrl: string,
      options?: { force?: boolean; selectPlaceSid?: string; skipViewport?: boolean }
    ) => {
      const existing = loadedDatasets[themeIdOrUrl];
      if (existing && !options?.force) {
        if (!options?.skipViewport) {
          const vp = getDatasetViewport(existing.places);
          requestFocus(vp.lat, vp.lng, vp.zoom);
        }
        if (options?.selectPlaceSid) {
          const found = existing.places.find(
            (p) => p.naverSid === options.selectPlaceSid || p.id === options.selectPlaceSid
          );
          if (found) {
            selectPlace(found.id, { lat: found.lat, lng: found.lng, zoom: 14 });
          }
        }
        return;
      }

      setThemeLoading(true);
      setThemeError(null);
      try {
        const res = await fetch(`/api/naver-list?input=${encodeURIComponent(themeIdOrUrl)}`);
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || '네이버 리스트를 불러오지 못했습니다.');
        }

        const loaded = data as PlacesDataset;
        setLoadedDatasets((prev) => ({
          ...prev,
          [loaded.meta.shareId]: loaded,
        }));

        const isKnown =
          BUILTIN_THEMES.some((t) => t.id === loaded.meta.shareId) ||
          useAppStore.getState().customThemes.some((t) => t.id === loaded.meta.shareId);

        if (!isKnown) {
          addCustomTheme(
            {
              id: loaded.meta.shareId,
              name: loaded.meta.folderName || '공유 리스트',
              memo: loaded.meta.memo,
              sourceUrl: loaded.meta.sourceUrl,
              externalLink: loaded.meta.externalLink,
              isBuiltin: false,
              isStatic: false,
              count: loaded.meta.totalCount,
            },
            true
          );
        } else {
          setActiveThemeId(loaded.meta.shareId);
        }

        if (options?.selectPlaceSid) {
          const found = loaded.places.find(
            (p) => p.naverSid === options.selectPlaceSid || p.id === options.selectPlaceSid
          );
          if (found) {
            selectPlace(found.id, { lat: found.lat, lng: found.lng, zoom: 14 });
            return;
          }
        }

        if (!options?.skipViewport) {
          const vp = getDatasetViewport(loaded.places);
          requestFocus(vp.lat, vp.lng, vp.zoom);
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : '테마 리스트를 불러오지 못했습니다.';
        setThemeError(msg);
        showToast(msg);
      } finally {
        setThemeLoading(false);
      }
    },
    [loadedDatasets, requestFocus, selectPlace, addCustomTheme, setActiveThemeId, showToast]
  );

  const handleSwitchTheme = useCallback(
    (theme: ThemeTabEntry) => {
      if (theme.id === UNIFIED_THEME_ID) {
        if (activeThemeId !== UNIFIED_THEME_ID) {
          selectPlace(null);
          resetFilters();
          setActiveThemeId(UNIFIED_THEME_ID);
          setThemeError(null);
        }
        void loadUnifiedDatasets();
        return;
      }

      if (theme.id === TRAVEL_THEME_ID) {
        if (activeThemeId !== TRAVEL_THEME_ID) {
          selectPlace(null);
          resetFilters();
          setActiveThemeId(TRAVEL_THEME_ID);
          setThemeError(null);
        }
        void loadTravelDatasets();
        return;
      }

      if (theme.id === CATCHTABLE_THEME_ID) {
        if (activeThemeId !== CATCHTABLE_THEME_ID) {
          selectPlace(null);
          resetFilters();
          setActiveThemeId(CATCHTABLE_THEME_ID);
          setThemeError(null);
        }
        const cached = loadedDatasets[CATCHTABLE_THEME_ID];
        if (cached) {
          const vp = getDatasetViewport(cached.places);
          requestFocus(vp.lat, vp.lng, vp.zoom);
        } else {
          void loadCatchtableDataset();
        }
        return;
      }

      if (theme.id === activeThemeId && loadedDatasets[theme.id]) {
        const vp = getDatasetViewport(loadedDatasets[theme.id].places);
        requestFocus(vp.lat, vp.lng, vp.zoom);
        return;
      }
      selectPlace(null);
      resetFilters();
      setActiveThemeId(theme.id);
      setThemeError(null);

      const cached = loadedDatasets[theme.id];
      if (cached) {
        const vp = getDatasetViewport(cached.places);
        requestFocus(vp.lat, vp.lng, vp.zoom);
      } else {
        void loadThemeDataset(theme.sourceUrl || theme.id);
      }
    },
    [
      activeThemeId,
      loadedDatasets,
      requestFocus,
      selectPlace,
      resetFilters,
      setActiveThemeId,
      loadThemeDataset,
      loadUnifiedDatasets,
      loadCatchtableDataset,
      loadTravelDatasets,
    ]
  );

  const handleThemeLoadedFromModal = (
    theme: ThemeTabEntry,
    loaded: PlacesDataset,
    nextServerThemes?: ThemeTabEntry[]
  ) => {
    setLoadedDatasets((prev) => ({
      ...prev,
      [loaded.meta.shareId]: loaded,
    }));
    if (nextServerThemes) {
      setServerThemes(nextServerThemes);
    } else if (!BUILTIN_THEMES.some((t) => t.id === theme.id)) {
      setServerThemes((prev) =>
        prev.some((t) => t.id === theme.id)
          ? prev.map((t) => (t.id === theme.id ? theme : t))
          : [...prev, theme]
      );
    }
    selectPlace(null);
    resetFilters();
    setActiveThemeId(theme.id);
    const vp = getDatasetViewport(loaded.places);
    requestFocus(vp.lat, vp.lng, vp.zoom);
    showToast(`"${theme.name}" (${loaded.meta.totalCount}곳) 테마를 서버에 등록했습니다.`);
  };

  const handleRemoveTheme = useCallback(
    async (themeId: string) => {
      removeCustomTheme(themeId);
      setServerThemes((prev) => prev.filter((t) => t.id !== themeId));
      if (activeThemeId === themeId) {
        selectPlace(null);
        resetFilters();
        setActiveThemeId(DEFAULT_THEME_ID);
        const vp = getDatasetViewport(dataset.places);
        requestFocus(vp.lat, vp.lng, vp.zoom);
      }
      try {
        const res = await fetch(`/api/themes?id=${encodeURIComponent(themeId)}`, {
          method: 'DELETE',
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data?.themes)) {
            setServerThemes(data.themes as ThemeTabEntry[]);
          }
        }
      } catch {
        // ignore network errors
      }
      showToast('테마 탭을 삭제했습니다.');
    },
    [activeThemeId, dataset.places, removeCustomTheme, selectPlace, resetFilters, setActiveThemeId, requestFocus, showToast]
  );

  // Initialize filter, theme (?share=), & selected place (?place=) from URL query params once
  useEffect(() => {
    if (urlInitializedRef.current) return;
    urlInitializedRef.current = true;

    const q = searchParams.get('q');
    const cat = searchParams.get('cat');
    const qCuisine = searchParams.get('cuisine');
    const qTravelType = searchParams.get('travelType');
    const qCtTheme = searchParams.get('ctTheme');
    const qSido = searchParams.get('sido');
    const qSigungu = searchParams.get('sigungu');
    const qPlace = searchParams.get('place');
    const qShare = searchParams.get('share');

    if (q) setSearchQuery(q);
    if (cat && VALID_CAT_GROUPS.has(cat as CategoryGroup)) {
      setCategoryGroup(cat as CategoryGroup);
    }
    if (qCuisine && VALID_CUISINES.has(qCuisine as FoodCuisine)) {
      setFoodCuisine(qCuisine as FoodCuisine);
    }
    if (qTravelType && VALID_TRAVEL_SUBS.has(qTravelType as TravelSubCategory)) {
      setTravelSubCategory(qTravelType as TravelSubCategory);
    }
    if (qCtTheme) setCatchtableTheme(qCtTheme);
    if (qSido) setSido(qSido);
    if (qSigungu) setSigungu(qSigungu);

    if (qShare === TRAVEL_THEME_ID) {
      setActiveThemeId(TRAVEL_THEME_ID);
      void Promise.resolve().then(() =>
        loadTravelDatasets({ selectPlaceId: qPlace || undefined })
      );
      return;
    }

    if (qShare === CATCHTABLE_THEME_ID) {
      setActiveThemeId(CATCHTABLE_THEME_ID);
      void Promise.resolve().then(() =>
        loadCatchtableDataset({ selectPlaceId: qPlace || undefined })
      );
      return;
    }

    if (qShare === UNIFIED_THEME_ID) {
      setActiveThemeId(UNIFIED_THEME_ID);
      void Promise.resolve().then(() =>
        loadUnifiedDatasets({ selectPlaceSid: qPlace || undefined })
      );
      return;
    }

    if (qShare && qShare !== dataset.meta.shareId) {
      setActiveThemeId(qShare);
      fetch(`/api/naver-list?input=${encodeURIComponent(qShare)}`)
        .then(async (res) => {
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data?.error || '네이버 리스트를 불러오지 못했습니다.');
          }
          const loaded = data as PlacesDataset;
          setLoadedDatasets((prev) => ({
            ...prev,
            [loaded.meta.shareId]: loaded,
          }));
          const isKnown =
            BUILTIN_THEMES.some((t) => t.id === loaded.meta.shareId) ||
            useAppStore.getState().customThemes.some((t) => t.id === loaded.meta.shareId);
          if (!isKnown) {
            addCustomTheme(
              {
                id: loaded.meta.shareId,
                name: loaded.meta.folderName || '공유 리스트',
                memo: loaded.meta.memo,
                sourceUrl: loaded.meta.sourceUrl,
                externalLink: loaded.meta.externalLink,
                isBuiltin: false,
                isStatic: false,
                count: loaded.meta.totalCount,
              },
              true
            );
          }
          if (qPlace) {
            const found = loaded.places.find(
              (p) => p.naverSid === qPlace || p.id === qPlace
            );
            if (found) {
              selectPlace(found.id, { lat: found.lat, lng: found.lng, zoom: 14 });
              return;
            }
          }
          const vp = getDatasetViewport(loaded.places);
          requestFocus(vp.lat, vp.lng, vp.zoom);
        })
        .catch((err: unknown) => {
          const msg = err instanceof Error ? err.message : '테마 리스트를 불러오지 못했습니다.';
          setThemeError(msg);
          showToast(msg);
        });
      return;
    }

    if (qPlace) {
      const target = dataset.places.find((p) => p.naverSid === qPlace || p.id === qPlace);
      if (target) {
        selectPlace(target.id, { lat: target.lat, lng: target.lng, zoom: 14 });
      }
    }
  }, [
    searchParams,
    dataset.meta.shareId,
    dataset.places,
    setSearchQuery,
    setCategoryGroup,
    setFoodCuisine,
    setTravelSubCategory,
    setSido,
    setSigungu,
    setCatchtableTheme,
    setActiveThemeId,
    addCustomTheme,
    loadUnifiedDatasets,
    loadCatchtableDataset,
    loadTravelDatasets,
    requestFocus,
    showToast,
    selectPlace,
  ]);

  // Combined pool of all loaded places for cross-theme companion spot lookup (e.g. Travel -> nearby Restaurants/Cafes)
  const companionPool = useMemo(() => {
    const byId = new Map<string, Place>();
    for (const p of activeDataset.places) {
      byId.set(p.id, p);
    }
    for (const ds of Object.values(loadedDatasets)) {
      for (const p of ds.places) {
        if (!byId.has(p.id)) byId.set(p.id, p);
      }
    }
    return Array.from(byId.values());
  }, [activeDataset.places, loadedDatasets]);

  // Selected place inside active dataset (falling back to cross-theme companion pool)
  const selectedPlace = useMemo(
    () =>
      activeDataset.places.find((p) => p.id === selectedPlaceId) ??
      companionPool.find((p) => p.id === selectedPlaceId) ??
      null,
    [activeDataset.places, companionPool, selectedPlaceId]
  );

  // Sync URL query params cleanly without Next.js navigation reload
  useEffect(() => {
    if (!mounted) return;
    const params = new URLSearchParams();
    if (activeThemeId !== dataset.meta.shareId) params.set('share', activeThemeId);
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (categoryGroup !== 'ALL') params.set('cat', categoryGroup);
    if (categoryGroup === 'FOOD' && foodCuisine !== 'ALL') params.set('cuisine', foodCuisine);
    if (travelSubCategory !== 'ALL') params.set('travelType', travelSubCategory);
    if (catchtableTheme !== 'ALL') params.set('ctTheme', catchtableTheme);
    if (sido !== 'ALL') params.set('sido', sido);
    if (sigungu !== 'ALL') params.set('sigungu', sigungu);
    if (selectedPlace) params.set('place', selectedPlace.naverSid || selectedPlace.id);

    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, '', nextUrl);
  }, [
    mounted,
    activeThemeId,
    dataset.meta.shareId,
    searchQuery,
    categoryGroup,
    foodCuisine,
    travelSubCategory,
    catchtableTheme,
    sido,
    sigungu,
    selectedPlace,
  ]);

  // Keyboard shortcuts: '/' focuses search, 'Escape' closes modal/event/detail
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const isInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (e.key === '/' && !isInput) {
        e.preventDefault();
        const isDesktop = window.innerWidth >= 1024;
        if (isDesktop && !inspectorOpen) setInspectorOpen(true);
        setTimeout(() => {
          (isDesktop ? desktopSearchRef.current : mobileSearchRef.current)?.focus();
        }, 0);
      } else if (e.key === 'Escape') {
        if (catchtableImportOpen) setCatchtableImportOpen(false);
        else if (addThemeOpen) setAddThemeOpen(false);
        else if (
          studioMode === 'event-course' ||
          studioMode === 'event-stamp' ||
          studioMode === 'event-audit'
        ) {
          setStudioMode('map');
        } else if (mobileFilterOpen) setMobileFilterOpen(false);
        else if (selectedPlaceId) selectPlace(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [addThemeOpen, catchtableImportOpen, studioMode, mobileFilterOpen, selectedPlaceId, inspectorOpen, setInspectorOpen, setStudioMode, selectPlace]);

  const handleLocateUser = useCallback(() => {
    if (!navigator.geolocation) {
      showToast('이 브라우저에서는 위치 정보 기능을 지원하지 않습니다.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserLocation(loc);
        setSortBy('distance');
        requestFocus(loc.lat, loc.lng, 12);
        setLocating(false);
        showToast('현재 위치를 기준으로 가까운 곳부터 정렬했습니다.');
      },
      () => {
        setLocating(false);
        showToast('위치 권한이 거부되어 기본 뷰를 유지합니다.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, [setUserLocation, setSortBy, requestFocus, showToast]);

  // Sub-collection options inside active dataset
  const listOptions = useMemo(() => {
    const options: Array<{ id: string; label: string }> = [
      { id: 'ALL', label: `${activeDataset.meta.folderName} (${activeDataset.places.length})` },
    ];
    const gyeonggiCount = activeDataset.places.filter((p) => p.sido === '경기').length;
    const seoulCount = activeDataset.places.filter((p) => p.sido === '서울').length;
    const incheonCount = activeDataset.places.filter((p) => p.sido === '인천').length;

    if (seoulCount > 0 && seoulCount < activeDataset.places.length) {
      options.push({ id: 'virtual:seoul', label: `서울 (${seoulCount})` });
    }
    if (gyeonggiCount > 0 && gyeonggiCount < activeDataset.places.length) {
      options.push({ id: 'virtual:gyeonggi', label: `경기 (${gyeonggiCount})` });
    }
    if (incheonCount > 0 && incheonCount < activeDataset.places.length) {
      options.push({ id: 'virtual:incheon', label: `인천 (${incheonCount})` });
    }
    return options;
  }, [activeDataset.meta.folderName, activeDataset.places]);

  const closedInActiveCount = useMemo(() => {
    let count = 0;
    for (const p of activeDataset.places) {
      if (resolvePlaceAudit(p, auditRecords)?.status === 'CLOSED') {
        count += 1;
      }
    }
    return count;
  }, [activeDataset.places, auditRecords]);

  // Filtered & sorted places
  const { filteredItems, hiddenClosedCount } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const favSet = new Set(mounted ? favorites : []);
    const visSet = new Set(mounted ? visited : []);

    const matched: PlaceWithDistance[] = [];
    let hiddenClosed = 0;

    for (const place of activeDataset.places) {
      if (activeListId === 'virtual:gyeonggi' && place.sido !== '경기') continue;
      if (activeListId === 'virtual:incheon' && place.sido !== '인천') continue;
      if (activeListId === 'virtual:seoul' && place.sido !== '서울') continue;

      if (categoryGroup !== 'ALL' && place.categoryGroup !== categoryGroup) continue;
      if (
        categoryGroup === 'FOOD' &&
        foodCuisine !== 'ALL' &&
        classifyFoodCuisine(place) !== foodCuisine
      ) {
        continue;
      }
      if (
        travelSubCategory !== 'ALL' &&
        classifyTravelSubCategory(place) !== travelSubCategory
      ) {
        continue;
      }
      if (sido !== 'ALL' && place.sido !== sido) continue;
      if (sigungu !== 'ALL' && place.sigungu !== sigungu) continue;
      if (selectedTag !== 'ALL' && !(place.curation?.tags || []).includes(selectedTag)) continue;
      if (selectedSubCategory !== 'ALL' && place.subCategory !== selectedSubCategory) continue;
      if (
        catchtableTheme !== 'ALL' &&
        !(place.themeBadges || []).includes(catchtableTheme)
      ) {
        continue;
      }
      if (collectionFilter === 'FAVORITES' && !favSet.has(place.id)) continue;
      if (collectionFilter === 'VISITED' && !visSet.has(place.id)) continue;
      if (boundsFilter && !isWithinBounds(place, boundsFilter)) continue;

      const audit = resolvePlaceAudit(place, auditRecords);
      if (hideClosed && audit?.status === 'CLOSED') {
        hiddenClosed += 1;
        continue;
      }

      if (q) {
        const tagText = (place.curation?.tags || []).join(' ');
        const badgeText = (place.themeBadges || []).join(' ');
        const travelSubText =
          place.categoryGroup === 'TRAVEL'
            ? (() => {
                const ts = classifyTravelSubCategory(place);
                return ts ? getTravelSubCategoryLabel(ts) : '';
              })()
            : '';
        const haystack = `${place.name} ${place.address} ${place.sido} ${place.sigungu} ${place.category} ${place.subCategory || ''} ${travelSubText} ${tagText} ${badgeText} ${place.chefName || ''} ${place.driveTip || ''}`.toLowerCase();
        if (!haystack.includes(q)) continue;
      }

      const distanceKm = userLocation
        ? getDistanceKm(userLocation.lat, userLocation.lng, place.lat, place.lng)
        : null;

      matched.push({ place, distanceKm });
    }

    matched.sort((a, b) => {
      if (sortBy === 'distance') {
        if (a.distanceKm !== null && b.distanceKm !== null) {
          return a.distanceKm - b.distanceKm;
        }
      }
      if (sortBy === 'name') {
        return a.place.name.localeCompare(b.place.name, 'ko');
      }
      return b.place.updatedAt - a.place.updatedAt;
    });

    return { filteredItems: matched, hiddenClosedCount: hiddenClosed };
  }, [
    activeDataset.places,
    activeListId,
    searchQuery,
    categoryGroup,
    foodCuisine,
    travelSubCategory,
    sido,
    sigungu,
    selectedTag,
    selectedSubCategory,
    catchtableTheme,
    collectionFilter,
    boundsFilter,
    auditRecords,
    hideClosed,
    sortBy,
    userLocation,
    favorites,
    visited,
    mounted,
  ]);

  const mapPlaces: Place[] = useMemo(
    () => filteredItems.map((item) => item.place),
    [filteredItems]
  );

  const savedTotal = mounted ? new Set([...favorites, ...visited]).size : 0;

  const railItems: Array<{
    mode: StudioMode;
    label: string;
    icon: typeof MapIcon;
    badge?: number;
  }> = [
    { mode: 'map', label: '지도', icon: MapIcon },
    { mode: 'saved', label: '저장', icon: Bookmark, badge: savedTotal > 0 ? savedTotal : undefined },
    { mode: 'event-course', label: '코스', icon: Dices },
    { mode: 'event-stamp', label: '스탬프', icon: Award },
    {
      mode: 'event-audit',
      label: '점검',
      icon: ShieldAlert,
      badge: closedInActiveCount > 0 ? closedInActiveCount : undefined,
    },
  ];

  const handleRailClick = useCallback(
    (mode: StudioMode) => {
      if (
        mode === studioMode &&
        (mode === 'event-course' || mode === 'event-stamp' || mode === 'event-audit')
      ) {
        setStudioMode('map');
        return;
      }
      setStudioMode(mode);
      if (mode === 'event-course') {
        const picked = pickCourseCandidate(mapPlaces, companionPool, courseState?.placeId);
        if (picked) {
          setCourseState((prev) => ({
            placeId: picked.id,
            fitNonce: (prev?.fitNonce ?? 0) + 1,
          }));
        }
      }
      if (mode === 'saved') {
        setInspectorOpen(true);
      } else if (mode === 'map' && typeof window !== 'undefined' && window.innerWidth < 1024) {
        setSheetSnap('closed');
      }
    },
    [
      studioMode,
      mapPlaces,
      companionPool,
      courseState?.placeId,
      setStudioMode,
      setInspectorOpen,
      setSheetSnap,
    ]
  );

  const activeCourseRoute: CourseRoute | null = useMemo(() => {
    if (studioMode !== 'event-course') return null;
    const main =
      (courseState?.placeId
        ? companionPool.find((p) => p.id === courseState.placeId)
        : null) ?? mapPlaces[0] ?? null;
    if (!main) return null;
    const companionMatch = getNearbyCompanionPlaces(main, companionPool, 15, 1)[0];
    return {
      main,
      companion: companionMatch?.place ?? null,
      distanceKm: companionMatch?.distanceKm,
      fitNonce: courseState?.fitNonce ?? 1,
    };
  }, [studioMode, courseState, companionPool, mapPlaces]);

  const handleRerollCourse = useCallback(() => {
    const picked = pickCourseCandidate(mapPlaces, companionPool, activeCourseRoute?.main.id);
    if (picked) {
      setCourseState((prev) => ({
        placeId: picked.id,
        fitNonce: (prev?.fitNonce ?? 0) + 1,
      }));
    }
  }, [mapPlaces, companionPool, activeCourseRoute]);

  const handleFitCourse = useCallback(() => {
    if (!activeCourseRoute) return;
    setCourseState((prev) => ({
      placeId: activeCourseRoute.main.id,
      fitNonce: (prev?.fitNonce ?? 0) + 1,
    }));
  }, [activeCourseRoute]);

  const eventOverlay =
    studioMode === 'event-course' ? (
      <EventCoursePanel
        courseRoute={activeCourseRoute}
        candidateCount={mapPlaces.length}
        onReroll={handleRerollCourse}
        onFitCourse={handleFitCourse}
        onSelectOnMap={(place) => {
          selectPlace(place.id, { lat: place.lat, lng: place.lng, zoom: 14 });
        }}
        onClose={() => setStudioMode('map')}
      />
    ) : studioMode === 'event-stamp' ? (
      <EventStampPanel
        allPlaces={activeDataset.places}
        mounted={mounted}
        onClose={() => setStudioMode('map')}
      />
    ) : studioMode === 'event-audit' ? (
      <EventAuditPanel
        allPlaces={activeDataset.places}
        auditRecords={auditRecords}
        onAuditRecordsUpdate={setAuditRecords}
        onManualAudit={handleManualAudit}
        onSelectOnMap={(place) => {
          selectPlace(place.id, { lat: place.lat, lng: place.lng, zoom: 14 });
        }}
        onClose={() => setStudioMode('map')}
      />
    ) : null;

  const shareThemeParam = !isDefaultTheme ? activeThemeId : undefined;

  const mapTopOverlay = (
    <>
      <div className="hidden lg:block">
        <FilterBar allPlaces={activeDataset.places} mounted={mounted} variant="floating" />
      </div>

      <div className="lg:hidden">
        <div className="pointer-events-auto rounded-2xl border border-[#2D2D35] bg-[#16161A]/95 p-2.5 shadow-2xl backdrop-blur">
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717A]" />
              <input
                ref={mobileSearchRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="장소명, 지역, #태그 검색..."
                className="h-9 w-full rounded-xl border border-[#2A2A32] bg-[#101013] pl-8 pr-7 text-xs text-[#F4F4F5] placeholder:text-[#71717A] focus:border-[#C5F955] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#A1A1AA]"
                  aria-label="검색어 지우기"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMapTheme(mapTheme === 'dark' ? 'light' : 'dark')}
              className="inline-flex h-9 shrink-0 items-center justify-center rounded-xl border border-[#2A2A32] bg-[#101013] px-2.5 text-[#D4D4D8]"
              title={mapTheme === 'dark' ? '라이트 지도' : '다크 지도'}
              aria-label="지도 테마 전환"
            >
              {mapTheme === 'dark' ? <Sun className="h-4 w-4 text-[#C5F955]" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => setMobileFilterOpen((prev) => !prev)}
              className={`inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border px-2.5 text-xs font-semibold ${
                mobileFilterOpen
                  ? 'border-[#C5F955] bg-[#C5F955] text-[#111113]'
                  : 'border-[#2A2A32] bg-[#101013] text-[#F4F4F5]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              필터
            </button>
          </div>

          {mobileFilterOpen && (
            <div className="mt-2.5 border-t border-[#25252B] pt-2.5">
              <FilterBar allPlaces={activeDataset.places} mounted={mounted} variant="mobile" />
            </div>
          )}
        </div>
      </div>
    </>
  );

  return (
    <div className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-[#121214] text-[#F4F4F5]">
      {/* Desktop Top Studio Bar */}
      <header className="hidden h-12 shrink-0 items-center justify-between border-b border-[#25252B] bg-[#16161A] px-4 lg:flex">
        <div className="flex items-center gap-3">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#C5F955] text-xs font-black text-[#111113]">
            M
          </div>
          <div className="flex items-center gap-2">
            <h1 className="text-sm font-bold tracking-tight text-white">
              맛집·테마 지도 스튜디오
            </h1>
            <span className="rounded-md border border-[#2D2D35] bg-[#1E1E24] px-2 py-0.5 text-[11px] font-semibold text-[#C5F955] tabular-nums">
              {filteredItems.length} / {activeDataset.meta.totalCount}
            </span>
          </div>

          {listOptions.length > 1 && (
            <select
              value={activeListId}
              onChange={(e) => setActiveListId(e.target.value)}
              aria-label="권역 컬렉션 필터"
              className="h-8 rounded-lg border border-[#2B2B33] bg-[#121215] px-2.5 text-xs font-medium text-[#E4E4E7] outline-none focus:border-[#C5F955]"
            >
              {listOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden text-[11px] text-[#71717A] xl:inline">
            단축키 <kbd className="rounded border border-[#2C2C34] bg-[#121215] px-1.5 py-0.5 font-mono text-[#A1A1AA]">/</kbd> 검색
          </span>

          <button
            type="button"
            onClick={() => setMapTheme(mapTheme === 'dark' ? 'light' : 'dark')}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#2B2B33] bg-[#1E1E24] px-2.5 text-xs font-semibold text-[#E4E4E7] transition hover:border-[#C5F955] hover:text-white"
          >
            {mapTheme === 'dark' ? (
              <>
                <Moon className="h-3.5 w-3.5 text-[#C5F955]" />
                <span>다크 지도</span>
              </>
            ) : (
              <>
                <Sun className="h-3.5 w-3.5 text-[#FBBF24]" />
                <span>라이트 지도</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setInspectorOpen(!inspectorOpen)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#2B2B33] bg-[#1E1E24] px-2.5 text-xs font-semibold text-[#E4E4E7] transition hover:border-[#C5F955] hover:text-white"
          >
            {inspectorOpen ? (
              <>
                <PanelRightClose className="h-3.5 w-3.5 text-[#C5F955]" />
                <span>목록 접기</span>
              </>
            ) : (
              <>
                <PanelRightOpen className="h-3.5 w-3.5 text-[#C5F955]" />
                <span>목록 열기</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Theme Tabs Strip (Both Desktop & Mobile) */}
      <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-[#25252B] bg-[#141418] px-3 lg:px-4">
        <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
          {allThemes.map((theme) => {
            const isActive = theme.id === activeThemeId;
            return (
              <div
                key={theme.id}
                className={`inline-flex shrink-0 items-center rounded-lg border text-xs font-semibold transition ${
                  isActive
                    ? 'border-[#C5F955] bg-[#C5F955]/15 text-[#C5F955]'
                    : 'border-[#27272F] bg-[#1A1A20] text-[#D4D4D8] hover:border-[#3A3A46] hover:text-white'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleSwitchTheme(theme)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5"
                >
                  {theme.id === CATCHTABLE_THEME_ID && (
                    <span className="h-2 w-2 shrink-0 rounded-full bg-[#FF5A36]" />
                  )}
                  {(theme.id === TRAVEL_THEME_ID || theme.themeCategory === 'travel') && (
                    <span className="h-2 w-2 shrink-0 rounded-full bg-[#38BDF8]" />
                  )}
                  <span className="max-w-[170px] truncate">{theme.name}</span>
                  {theme.count !== undefined && (
                    <span
                      className={`text-[11px] font-mono tabular-nums ${
                        isActive ? 'text-[#C5F955]/90' : 'text-[#A1A1AA]'
                      }`}
                    >
                      {theme.count}
                    </span>
                  )}
                </button>

                {isActive && !theme.isStatic && (
                  <button
                    type="button"
                    onClick={() =>
                      theme.id === UNIFIED_THEME_ID
                        ? void loadUnifiedDatasets({ force: true })
                        : theme.id === CATCHTABLE_THEME_ID
                          ? void loadCatchtableDataset()
                          : theme.id === TRAVEL_THEME_ID
                            ? void loadTravelDatasets({ force: true })
                            : void loadThemeDataset(theme.sourceUrl || theme.id, { force: true })
                    }
                    disabled={themeLoading}
                    title="리스트 새로고침"
                    aria-label="리스트 새로고침"
                    className="mr-1 rounded p-1 text-[#C5F955] hover:bg-[#C5F955]/20 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3 w-3 ${themeLoading ? 'animate-spin' : ''}`} />
                  </button>
                )}

                {!theme.isBuiltin && (
                  <button
                    type="button"
                    onClick={() => void handleRemoveTheme(theme.id)}
                    title="테마 탭 제거"
                    aria-label={`${theme.name} 탭 제거`}
                    className="mr-1 rounded p-1 text-[#A1A1AA] hover:bg-[#27272F] hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {activeThemeId === CATCHTABLE_THEME_ID && (
            <button
              type="button"
              onClick={() => setCatchtableImportOpen(true)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#FF5A36]/55 bg-[#FF5A36]/15 px-2.5 py-1.5 text-xs font-semibold text-[#FF8A65] transition hover:border-[#FF5A36] hover:bg-[#FF5A36]/25"
            >
              <UtensilsCrossed className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">캐치테이블 일괄 등록</span>
              <span className="sm:hidden">일괄 등록</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setAddThemeOpen(true)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#2D2D35] bg-[#1E1E24] px-2.5 py-1.5 text-xs font-semibold text-[#C5F955] transition hover:border-[#C5F955] hover:bg-[#C5F955]/10"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">네이버 리스트 추가</span>
            <span className="sm:hidden">리스트 추가</span>
          </button>
        </div>
      </div>

      {/* Main Studio Split: Left Icon Rail + Center Map Viewport + Right Collapsible Inspector */}
      <div className="relative flex min-h-0 flex-1">
        {/* Left Slim Icon Rail (Desktop) */}
        <aside className="hidden w-[60px] shrink-0 flex-col items-center justify-between border-r border-[#25252B] bg-[#151518] py-3 lg:flex">
          <div className="flex flex-col items-center gap-2">
            {railItems.slice(0, 2).map((item) => {
              const Icon = item.icon;
              const active = studioMode === item.mode;
              return (
                <button
                  key={item.mode}
                  type="button"
                  onClick={() => handleRailClick(item.mode)}
                  className={`relative flex h-12 w-11 flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-semibold transition ${
                    active
                      ? 'bg-[#C5F955] text-[#111113]'
                      : 'text-[#A1A1AA] hover:bg-[#222229] hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span
                      className={`absolute -right-1 -top-1 rounded-full px-1.5 py-0.2 text-[9px] font-bold ${
                        active ? 'bg-[#111113] text-[#C5F955]' : 'bg-[#FF5CA8] text-white'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}

            <div className="my-1 h-px w-7 bg-[#27272F]" />

            {railItems.slice(2).map((item) => {
              const Icon = item.icon;
              const active = studioMode === item.mode;
              return (
                <button
                  key={item.mode}
                  type="button"
                  onClick={() => handleRailClick(item.mode)}
                  title={`선택 이벤트: ${item.label}`}
                  className={`relative flex h-12 w-11 flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-semibold transition ${
                    active
                      ? 'border border-[#C5F955] bg-[#C5F955]/15 text-[#C5F955]'
                      : 'text-[#A1A1AA] hover:bg-[#222229] hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span
                      className={`absolute -right-1 -top-1 rounded-full px-1.5 py-0.2 text-[9px] font-bold ${
                        item.mode === 'event-audit'
                          ? 'bg-red-500 text-white'
                          : active
                            ? 'bg-[#111113] text-[#C5F955]'
                            : 'bg-[#FF5CA8] text-white'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <span className="font-mono text-[10px] text-[#52525B]">
            {activeDataset.meta.totalCount}
          </span>
        </aside>

        {/* Center Map Canvas */}
        <main className="relative min-w-0 flex-1">
          <MapContainer
            places={mapPlaces}
            selectedPlace={selectedPlace}
            courseRoute={activeCourseRoute}
            mapTheme={mapTheme}
            onLocateUser={handleLocateUser}
            locating={locating}
            topOverlay={mapTopOverlay}
            eventOverlay={eventOverlay}
          />

          {themeLoading && (
            <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-black/55 backdrop-blur-[1px]">
              <div className="flex items-center gap-2.5 rounded-2xl border border-[#C5F955]/45 bg-[#16161A] px-4 py-3 text-xs font-semibold text-white shadow-2xl">
                <Loader2 className="h-4 w-4 animate-spin text-[#C5F955]" />
                <span>네이버 지도 리스트를 실시간으로 불러오는 중...</span>
              </div>
            </div>
          )}

          {themeError && !themeLoading && (
            <div className="pointer-events-auto absolute left-1/2 top-20 z-30 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-red-500/40 bg-[#18181D] px-3.5 py-2 text-xs text-red-300 shadow-xl">
              <span>{themeError}</span>
              <button
                type="button"
                onClick={() =>
                  activeThemeId === UNIFIED_THEME_ID
                    ? void loadUnifiedDatasets({ force: true })
                    : activeThemeId === CATCHTABLE_THEME_ID
                      ? void loadCatchtableDataset()
                      : activeThemeId === TRAVEL_THEME_ID
                        ? void loadTravelDatasets({ force: true })
                        : void loadThemeDataset(activeTheme?.sourceUrl || activeThemeId, { force: true })
                }
                className="rounded bg-red-500/20 px-2 py-0.5 font-semibold text-white hover:bg-red-500/35"
              >
                다시 시도
              </button>
            </div>
          )}
        </main>

        {/* Right Collapsible Inspector Drawer (Desktop) */}
        {inspectorOpen && (
          <aside className="relative z-10 hidden w-[348px] shrink-0 flex-col border-l border-[#25252B] bg-[#16161A] lg:flex xl:w-[376px]">
            <div className="space-y-2.5 border-b border-[#25252B] bg-[#18181D] p-3.5">
              {(activeTheme?.memo || activeTheme?.externalLink) && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#26262E] bg-[#121215] px-3 py-2 text-[11px]">
                  <span className="truncate text-[#D4D4D8]">
                    {activeTheme.memo || activeTheme.name}
                  </span>
                  {activeTheme.externalLink && (
                    <a
                      href={activeTheme.externalLink}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#C5F955] hover:underline"
                    >
                      원본 시트
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              )}

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717A]" />
                <input
                  ref={desktopSearchRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="상호명, 지역, #태그 검색"
                  className="h-9 w-full rounded-xl border border-[#2A2A32] bg-[#101013] pl-9 pr-8 text-xs text-[#F4F4F5] placeholder:text-[#71717A] focus:border-[#C5F955] focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#A1A1AA] hover:text-white"
                    aria-label="검색어 지우기"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {studioMode === 'saved' && (
                <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#26262E] bg-[#121215] p-1">
                  {(['FAVORITES', 'VISITED'] as CollectionFilter[]).map((mode) => {
                    const active = collectionFilter === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setCollectionFilter(mode)}
                        className={`rounded-lg py-1.5 text-xs font-bold transition ${
                          active
                            ? 'bg-[#C5F955] text-[#111113]'
                            : 'text-[#A1A1AA] hover:text-white'
                        }`}
                      >
                        {mode === 'FAVORITES'
                          ? `찜한 곳 (${mounted ? favorites.length : 0})`
                          : `방문한 곳 (${mounted ? visited.length : 0})`}
                      </button>
                    );
                  })}
                </div>
              )}

              <FilterBar allPlaces={activeDataset.places} mounted={mounted} variant="inspector" />
            </div>

            <div className="flex items-center justify-between px-3.5 py-2 text-[11px] text-[#A1A1AA]">
              <span>
                검색 결과 <strong className="text-[#C5F955] tabular-nums">{filteredItems.length}</strong>곳
              </span>
              <div className="flex items-center gap-2">
                {hiddenClosedCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setStudioMode('event-audit')}
                    className="font-semibold text-red-300 hover:underline"
                  >
                    폐업 의심 {hiddenClosedCount}곳 숨김
                  </button>
                )}
                {boundsFilter && <span className="font-semibold text-[#C5F955]">현재 지도 영역</span>}
              </div>
            </div>

            <div className="studio-scroll min-h-0 flex-1 overflow-y-auto px-3.5 pb-5">
              <PlaceList items={filteredItems} mounted={mounted} auditRecords={auditRecords} />
            </div>

            {/* Desktop Detail Overlay */}
            {selectedPlace && (
              <div className="absolute inset-0 z-20 bg-[#16161A]">
                <PlaceDetail
                  place={selectedPlace}
                  allPlaces={companionPool}
                  mounted={mounted}
                  shareThemeId={shareThemeParam}
                  auditRecords={auditRecords}
                  onManualAudit={handleManualAudit}
                  onClose={() => selectPlace(null)}
                  onToast={showToast}
                />
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Mobile Bottom Sheet */}
      <MobileBottomSheet
        items={filteredItems}
        allPlaces={companionPool}
        selectedPlace={selectedPlace}
        mounted={mounted}
        shareThemeId={shareThemeParam}
        auditRecords={auditRecords}
        onManualAudit={handleManualAudit}
        onToast={showToast}
      />

      {/* Mobile Bottom Studio Mode Dock */}
      <nav
        aria-label="모바일 스튜디오 모드 전환"
        className="fixed inset-x-0 bottom-0 z-40 grid h-12 grid-cols-5 border-t border-[#25252B] bg-[#151518] lg:hidden"
      >
        {railItems.map((item) => {
          const Icon = item.icon;
          const active = studioMode === item.mode;
          return (
            <button
              key={item.mode}
              type="button"
              onClick={() => handleRailClick(item.mode)}
              className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition ${
                active ? 'text-[#C5F955]' : 'text-[#A1A1AA]'
              }`}
            >
              <span className="relative inline-flex">
                <Icon className="h-4 w-4" />
                {item.badge !== undefined && (
                  <span
                    className={`absolute -right-2.5 -top-1.5 rounded-full px-1 text-[9px] font-bold leading-tight ${
                      item.mode === 'event-audit'
                        ? 'bg-red-500 text-white'
                        : 'bg-[#FF5CA8] text-white'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Add Live Naver List Theme Modal */}
      <AddThemeModal
        open={addThemeOpen}
        onClose={() => setAddThemeOpen(false)}
        onThemeLoaded={handleThemeLoadedFromModal}
      />

      {/* Bulk CatchTable Import Modal */}
      <CatchtableImportModal
        open={catchtableImportOpen}
        onClose={() => setCatchtableImportOpen(false)}
        onImported={handleCatchtableImported}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="pointer-events-none fixed bottom-28 left-1/2 z-50 -translate-x-1/2 rounded-full border border-[#C5F955]/40 bg-[#18181D] px-4 py-2 text-xs font-semibold text-[#F4F4F5] shadow-2xl lg:bottom-6">
          {toast}
        </div>
      )}
    </div>
  );
}
