'use client';

import {
  Award,
  Bookmark,
  Dices,
  Map as MapIcon,
  Moon,
  PanelRightClose,
  PanelRightOpen,
  Search,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { getDistanceKm, isWithinBounds } from '@/lib/geo';
import { CollectionFilter, useAppStore } from '@/store/useAppStore';
import { CategoryGroup, Place, PlacesDataset, StudioMode } from '@/types/place';
import EventCoursePanel from './EventCoursePanel';
import EventStampPanel from './EventStampPanel';
import FilterBar from './FilterBar';
import MapContainer from './map/MapContainer';
import MobileBottomSheet from './MobileBottomSheet';
import PlaceDetail from './PlaceDetail';
import PlaceList, { PlaceWithDistance } from './PlaceList';

interface FoodMapAppProps {
  dataset: PlacesDataset;
}

const VALID_CAT_GROUPS = new Set<CategoryGroup>(['FOOD', 'CAFE', 'TRAVEL', 'OTHER']);
const emptySubscribe = () => () => {};

export default function FoodMapApp({ dataset }: FoodMapAppProps) {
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
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const {
    searchQuery,
    categoryGroup,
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
    favorites,
    visited,
    setSearchQuery,
    setCategoryGroup,
    setSido,
    setSigungu,
    setCollectionFilter,
    setSortBy,
    setUserLocation,
    setStudioMode,
    setInspectorOpen,
    setMapTheme,
    setActiveListId,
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

  // Initialize filter & selected place from URL query params once
  useEffect(() => {
    if (urlInitializedRef.current) return;
    urlInitializedRef.current = true;

    const q = searchParams.get('q');
    const cat = searchParams.get('cat');
    const qSido = searchParams.get('sido');
    const qSigungu = searchParams.get('sigungu');
    const qPlace = searchParams.get('place');

    if (q) setSearchQuery(q);
    if (cat && VALID_CAT_GROUPS.has(cat as CategoryGroup)) {
      setCategoryGroup(cat as CategoryGroup);
    }
    if (qSido) setSido(qSido);
    if (qSigungu) setSigungu(qSigungu);

    if (qPlace) {
      const target = dataset.places.find((p) => p.naverSid === qPlace || p.id === qPlace);
      if (target) {
        selectPlace(target.id, { lat: target.lat, lng: target.lng, zoom: 14 });
      }
    }
  }, [searchParams, dataset.places, setSearchQuery, setCategoryGroup, setSido, setSigungu, selectPlace]);

  // Sync URL query params cleanly without Next.js navigation reload
  const selectedPlace = useMemo(
    () => dataset.places.find((p) => p.id === selectedPlaceId) ?? null,
    [dataset.places, selectedPlaceId]
  );

  useEffect(() => {
    if (!mounted) return;
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (categoryGroup !== 'ALL') params.set('cat', categoryGroup);
    if (sido !== 'ALL') params.set('sido', sido);
    if (sigungu !== 'ALL') params.set('sigungu', sigungu);
    if (selectedPlace) params.set('place', selectedPlace.naverSid);

    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, '', nextUrl);
  }, [mounted, searchQuery, categoryGroup, sido, sigungu, selectedPlace]);

  // Keyboard shortcuts: '/' focuses search, 'Escape' closes event overlay or detail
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
        if (studioMode === 'event-course' || studioMode === 'event-stamp') {
          setStudioMode('map');
        } else if (mobileFilterOpen) {
          setMobileFilterOpen(false);
        } else if (selectedPlaceId) {
          selectPlace(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [studioMode, mobileFilterOpen, selectedPlaceId, inspectorOpen, setInspectorOpen, setStudioMode, selectPlace]);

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
        showToast('위치 권한이 거부되어 기본 수도권 뷰를 유지합니다.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, [setUserLocation, setSortBy, requestFocus, showToast]);

  // Multi-list options (real listId folders + curated metro collections)
  const listOptions = useMemo(() => {
    const folderMap = new Map<string, { id: string; name: string; count: number }>();
    for (const p of dataset.places) {
      const id = p.listId || dataset.meta.shareId;
      const name = p.listName || dataset.meta.folderName;
      const entry = folderMap.get(id) ?? { id, name, count: 0 };
      entry.count += 1;
      folderMap.set(id, entry);
    }
    const folders = Array.from(folderMap.values());
    const options: Array<{ id: string; label: string }> = [
      { id: 'ALL', label: `전체 리스트 (${dataset.places.length})` },
    ];
    if (folders.length > 1) {
      for (const f of folders) {
        options.push({ id: f.id, label: `${f.name} (${f.count})` });
      }
    } else if (folders.length === 1) {
      options.push({ id: folders[0].id, label: `${folders[0].name} (${folders[0].count})` });
    }
    const gyeonggiCount = dataset.places.filter((p) => p.sido === '경기').length;
    const incheonCount = dataset.places.filter((p) => p.sido === '인천').length;
    options.push({ id: 'virtual:gyeonggi', label: `경기 드라이브 (${gyeonggiCount})` });
    options.push({ id: 'virtual:incheon', label: `인천·바다 (${incheonCount})` });
    return options;
  }, [dataset.places, dataset.meta.shareId, dataset.meta.folderName]);

  // Filtered & sorted places
  const filteredItems: PlaceWithDistance[] = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const favSet = new Set(mounted ? favorites : []);
    const visSet = new Set(mounted ? visited : []);

    const matched: PlaceWithDistance[] = [];

    for (const place of dataset.places) {
      if (activeListId === 'virtual:gyeonggi' && place.sido !== '경기') continue;
      if (activeListId === 'virtual:incheon' && place.sido !== '인천') continue;
      if (
        activeListId !== 'ALL' &&
        !activeListId.startsWith('virtual:') &&
        (place.listId || dataset.meta.shareId) !== activeListId
      ) {
        continue;
      }

      if (categoryGroup !== 'ALL' && place.categoryGroup !== categoryGroup) continue;
      if (sido !== 'ALL' && place.sido !== sido) continue;
      if (sigungu !== 'ALL' && place.sigungu !== sigungu) continue;
      if (selectedTag !== 'ALL' && !(place.curation?.tags || []).includes(selectedTag)) continue;
      if (selectedSubCategory !== 'ALL' && place.subCategory !== selectedSubCategory) continue;
      if (collectionFilter === 'FAVORITES' && !favSet.has(place.id)) continue;
      if (collectionFilter === 'VISITED' && !visSet.has(place.id)) continue;
      if (boundsFilter && !isWithinBounds(place, boundsFilter)) continue;

      if (q) {
        const tagText = (place.curation?.tags || []).join(' ');
        const haystack = `${place.name} ${place.address} ${place.sido} ${place.sigungu} ${place.category} ${place.subCategory || ''} ${tagText}`.toLowerCase();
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

    return matched;
  }, [
    dataset.places,
    dataset.meta.shareId,
    activeListId,
    searchQuery,
    categoryGroup,
    sido,
    sigungu,
    selectedTag,
    selectedSubCategory,
    collectionFilter,
    boundsFilter,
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
    isEvent?: boolean;
  }> = [
    { mode: 'map', label: '지도', icon: MapIcon },
    { mode: 'saved', label: '저장', icon: Bookmark, badge: savedTotal > 0 ? savedTotal : undefined },
    { mode: 'event-course', label: '코스', icon: Dices, isEvent: true },
    { mode: 'event-stamp', label: '스탬프', icon: Award, isEvent: true },
  ];

  const handleRailClick = (mode: StudioMode) => {
    if (mode === studioMode && (mode === 'event-course' || mode === 'event-stamp')) {
      setStudioMode('map');
      return;
    }
    setStudioMode(mode);
    if (mode === 'saved') {
      setInspectorOpen(true);
    }
  };

  const eventOverlay =
    studioMode === 'event-course' ? (
      <EventCoursePanel
        candidates={mapPlaces}
        allPlaces={dataset.places}
        onSelectOnMap={(place) => {
          selectPlace(place.id, { lat: place.lat, lng: place.lng, zoom: 14 });
        }}
        onClose={() => setStudioMode('map')}
      />
    ) : studioMode === 'event-stamp' ? (
      <EventStampPanel
        allPlaces={dataset.places}
        mounted={mounted}
        onClose={() => setStudioMode('map')}
      />
    ) : null;

  const mapTopOverlay = (
    <>
      {/* Desktop Floating Category + Region Filter Bar */}
      <div className="hidden lg:block">
        <FilterBar allPlaces={dataset.places} mounted={mounted} variant="floating" />
      </div>

      {/* Mobile Floating Search & Quick Category Bar */}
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
                placeholder="맛집, 카페, 지역 검색..."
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
              <FilterBar allPlaces={dataset.places} mounted={mounted} variant="mobile" />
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
              수도권 맛집 스튜디오
            </h1>
            <span className="rounded-md border border-[#2D2D35] bg-[#1E1E24] px-2 py-0.5 text-[11px] font-semibold text-[#C5F955] tabular-nums">
              {filteredItems.length} / {dataset.meta.totalCount}
            </span>
          </div>

          <select
            value={activeListId}
            onChange={(e) => setActiveListId(e.target.value)}
            aria-label="리스트 컬렉션 선택"
            className="h-8 rounded-lg border border-[#2B2B33] bg-[#121215] px-2.5 text-xs font-medium text-[#E4E4E7] outline-none focus:border-[#C5F955]"
          >
            {listOptions.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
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
                  className={`flex h-12 w-11 flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-semibold transition ${
                    active
                      ? 'border border-[#C5F955] bg-[#C5F955]/15 text-[#C5F955]'
                      : 'text-[#A1A1AA] hover:bg-[#222229] hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <span className="font-mono text-[10px] text-[#52525B]">434</span>
        </aside>

        {/* Center Map Canvas */}
        <main className="relative min-w-0 flex-1">
          <MapContainer
            places={mapPlaces}
            mapTheme={mapTheme}
            onLocateUser={handleLocateUser}
            locating={locating}
            topOverlay={mapTopOverlay}
            eventOverlay={eventOverlay}
          />
        </main>

        {/* Right Collapsible Inspector Drawer (Desktop) */}
        {inspectorOpen && (
          <aside className="relative z-10 hidden w-[348px] shrink-0 flex-col border-l border-[#25252B] bg-[#16161A] lg:flex xl:w-[376px]">
            <div className="space-y-2.5 border-b border-[#25252B] bg-[#18181D] p-3.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717A]" />
                <input
                  ref={desktopSearchRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="상호명, 지역(파주, 남양주), #태그 검색"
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

              <FilterBar allPlaces={dataset.places} mounted={mounted} variant="inspector" />
            </div>

            <div className="flex items-center justify-between px-3.5 py-2 text-[11px] text-[#A1A1AA]">
              <span>
                검색 결과 <strong className="text-[#C5F955] tabular-nums">{filteredItems.length}</strong>곳
              </span>
              {boundsFilter && <span className="font-semibold text-[#C5F955]">현재 지도 영역 적용 중</span>}
            </div>

            <div className="studio-scroll min-h-0 flex-1 overflow-y-auto px-3.5 pb-5">
              <PlaceList items={filteredItems} mounted={mounted} />
            </div>

            {/* Desktop Detail Overlay */}
            {selectedPlace && (
              <div className="absolute inset-0 z-20 bg-[#16161A]">
                <PlaceDetail
                  place={selectedPlace}
                  allPlaces={dataset.places}
                  mounted={mounted}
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
        allPlaces={dataset.places}
        selectedPlace={selectedPlace}
        mounted={mounted}
        onToast={showToast}
      />

      {/* Mobile Bottom Studio Mode Dock */}
      <nav
        aria-label="모바일 스튜디오 모드 전환"
        className="fixed inset-x-0 bottom-0 z-40 grid h-12 grid-cols-4 border-t border-[#25252B] bg-[#151518] lg:hidden"
      >
        {railItems.map((item) => {
          const Icon = item.icon;
          const active = studioMode === item.mode;
          return (
            <button
              key={item.mode}
              type="button"
              onClick={() => handleRailClick(item.mode)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition ${
                active ? 'text-[#C5F955]' : 'text-[#A1A1AA]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Toast Notification */}
      {toast && (
        <div className="pointer-events-none fixed bottom-28 left-1/2 z-50 -translate-x-1/2 rounded-full border border-[#C5F955]/40 bg-[#18181D] px-4 py-2 text-xs font-semibold text-[#F4F4F5] shadow-2xl lg:bottom-6">
          {toast}
        </div>
      )}
    </div>
  );
}
