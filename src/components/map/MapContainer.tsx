'use client';

import dynamic from 'next/dynamic';
import { Compass, Crosshair, Globe, KeyRound, RotateCcw, Search } from 'lucide-react';
import { ReactNode, useState } from 'react';
import { useAppStore } from '@/store/useAppStore';
import { CourseRoute, MapTheme, Place } from '@/types/place';
import KakaoMapView from './KakaoMapView';
import KakaoSetupModal from './KakaoSetupModal';

const PreviewMapView = dynamic(() => import('./PreviewMapView'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-[#101216] text-sm text-[#A1A1AA]">
      지도를 준비하는 중...
    </div>
  ),
});

interface MapContainerProps {
  places: Place[];
  selectedPlace?: Place | null;
  courseRoute?: CourseRoute | null;
  mapTheme: MapTheme;
  onLocateUser: () => void;
  locating: boolean;
  topOverlay?: ReactNode;
  eventOverlay?: ReactNode;
}

const KAKAO_MAP_KEY = process.env.NEXT_PUBLIC_KAKAO_MAP_KEY?.trim() || '';

export default function MapContainer({
  places,
  selectedPlace,
  courseRoute,
  mapTheme,
  onLocateUser,
  locating,
  topOverlay,
  eventOverlay,
}: MapContainerProps) {
  const {
    selectedPlaceId,
    hoveredPlaceId,
    userLocation,
    focusRequest,
    boundsFilter,
    liveBounds,
    selectPlace,
    setLiveBounds,
    setBoundsFilter,
    requestBounds,
  } = useAppStore();

  const [kakaoError, setKakaoError] = useState<string | null>(null);
  const [setupOpen, setSetupOpen] = useState(false);

  const useKakao = Boolean(KAKAO_MAP_KEY) && !kakaoError;

  const handleSelectPlace = (place: Place) => {
    selectPlace(place.id, { lat: place.lat, lng: place.lng, zoom: 14 });
  };

  const handleSearchThisArea = () => {
    if (liveBounds) {
      setBoundsFilter(liveBounds);
    }
  };

  const handleResetMetroView = () => {
    setBoundsFilter(null);
    requestBounds(
      { south: 36.88, north: 38.20, west: 126.30, east: 127.82 },
      { top: 72, right: 28, bottom: 48, left: 28 }
    );
  };

  const handleResetKoreaView = () => {
    setBoundsFilter(null);
    requestBounds(
      { south: 33.12, north: 38.25, west: 124.65, east: 131.92 },
      { top: 44, right: 10, bottom: 20, left: 56 }
    );
  };

  return (
    <div className="relative h-full w-full overflow-hidden">
      {useKakao ? (
        <KakaoMapView
          appKey={KAKAO_MAP_KEY}
          places={places}
          selectedPlaceId={selectedPlaceId}
          selectedPlace={selectedPlace}
          hoveredPlaceId={hoveredPlaceId}
          userLocation={userLocation}
          focusRequest={focusRequest}
          courseRoute={courseRoute}
          mapTheme={mapTheme}
          onSelectPlace={handleSelectPlace}
          onBoundsChange={setLiveBounds}
          onLoadError={(msg) => setKakaoError(msg)}
        />
      ) : (
        <PreviewMapView
          places={places}
          selectedPlaceId={selectedPlaceId}
          selectedPlace={selectedPlace}
          hoveredPlaceId={hoveredPlaceId}
          userLocation={userLocation}
          focusRequest={focusRequest}
          courseRoute={courseRoute}
          mapTheme={mapTheme}
          onSelectPlace={handleSelectPlace}
          onBoundsChange={setLiveBounds}
        />
      )}

      {/* Top Overlay: Floating Category Filter Bar (Desktop) or Mobile Search/Filters */}
      {topOverlay && (
        <div className="pointer-events-none absolute inset-x-0 top-3 z-20 px-3 lg:px-4">
          {topOverlay}
        </div>
      )}

      {/* Optional Event Overlay (Course Picker / Stamp Passport) */}
      {eventOverlay && (
        <div className="pointer-events-none absolute inset-x-3 bottom-28 z-20 flex justify-start lg:inset-x-4 lg:bottom-16">
          <div className="pointer-events-auto w-full max-w-md">{eventOverlay}</div>
        </div>
      )}

      {/* Bottom Left/Center Status & Search This Area Controls */}
      <div className="pointer-events-none absolute bottom-28 left-3 z-20 flex flex-wrap items-center gap-2 lg:bottom-4 lg:left-4">
        <button
          type="button"
          onClick={handleSearchThisArea}
          disabled={!liveBounds}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-xl border border-[#2D2D35] bg-[#18181C]/95 px-3 py-2 text-xs font-semibold text-[#F4F4F5] shadow-lg backdrop-blur transition hover:border-[#C5F955] hover:text-[#C5F955] active:scale-[0.98] disabled:opacity-50"
        >
          <Search className="h-3.5 w-3.5 text-[#C5F955]" />
          현 지도에서 재검색
        </button>

        {boundsFilter && (
          <button
            type="button"
            onClick={() => setBoundsFilter(null)}
            className="pointer-events-auto inline-flex items-center gap-1 rounded-xl border border-[#C5F955] bg-[#C5F955] px-3 py-2 text-xs font-bold text-[#111113] shadow-lg transition hover:opacity-90"
          >
            <RotateCcw className="h-3 w-3" />
            영역 해제
          </button>
        )}

        {!useKakao && (
          <button
            type="button"
            onClick={() => setSetupOpen(true)}
            className="pointer-events-auto inline-flex items-center gap-1.5 rounded-xl border border-[#2D2D35] bg-[#18181C]/95 px-2.5 py-2 text-[11px] font-medium text-[#A1A1AA] shadow-lg transition hover:border-[#C5F955] hover:text-[#F4F4F5]"
          >
            <KeyRound className="h-3.5 w-3.5 text-[#C5F955]" />
            <span>{kakaoError ? '카카오맵 키 오류 · 프리뷰' : '프리뷰 지도 · 키 연결'}</span>
          </button>
        )}
      </div>

      {/* Bottom right: Korea overview + Metro overview + GPS locate */}
      <div className="absolute bottom-28 right-3 z-20 flex flex-col gap-2 lg:bottom-4 lg:right-4">
        <button
          type="button"
          onClick={handleResetKoreaView}
          title="전국 전체 보기 (제주·독도 포함)"
          aria-label="전국 전체 보기 (제주·독도 포함)"
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#2D2D35] bg-[#18181C]/95 text-[#F4F4F5] shadow-lg backdrop-blur transition hover:border-[#38BDF8] hover:text-[#38BDF8] active:scale-95"
        >
          <Globe className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={handleResetMetroView}
          title="수도권 전체 보기"
          aria-label="수도권 전체 보기"
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#2D2D35] bg-[#18181C]/95 text-[#F4F4F5] shadow-lg backdrop-blur transition hover:border-[#C5F955] hover:text-[#C5F955] active:scale-95"
        >
          <Compass className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onLocateUser}
          disabled={locating}
          title="내 위치로 이동"
          aria-label="내 위치로 이동"
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#2D2D35] bg-[#18181C]/95 text-[#F4F4F5] shadow-lg backdrop-blur transition hover:border-[#C5F955] hover:text-[#C5F955] active:scale-95 disabled:opacity-50"
        >
          <Crosshair className={`h-4 w-4 ${locating ? 'animate-pulse text-[#C5F955]' : ''}`} />
        </button>
      </div>

      <KakaoSetupModal
        open={setupOpen}
        onClose={() => setSetupOpen(false)}
        loadError={kakaoError}
      />
    </div>
  );
}
