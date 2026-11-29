'use client';

import { useEffect, useRef, useState } from 'react';
import { getCategoryMeta, getMarkerSvgDataUrl } from '@/lib/categories';
import { estimateDriveMinutes, formatDistance } from '@/lib/geo';
import { loadKakaoMapsSdk } from '@/lib/kakao-loader';
import type {
  KakaoCustomOverlay,
  KakaoGlobal,
  KakaoMap,
  KakaoMarker,
  KakaoMarkerClusterer,
  KakaoMarkerImage,
  KakaoPolyline,
} from '@/types/kakao';
import { CategoryGroup, CourseRoute, Place } from '@/types/place';
import { MapViewProps } from './types';

interface KakaoMapViewProps extends MapViewProps {
  appKey: string;
}

const DEFAULT_CENTER = { lat: 37.54, lng: 127.08 };
const DEFAULT_KAKAO_LEVEL = 11;

function webZoomToKakaoLevel(zoom?: number): number {
  if (!zoom) return 4;
  return Math.max(1, Math.min(14, 18 - zoom));
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function createCoursePinElement(
  stepNum: 1 | 2,
  place: Place,
  accentColor: string,
  onClick: () => void
): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.style.cssText =
    'display:inline-flex;align-items:center;gap:6px;padding:4px 10px 4px 5px;border-radius:9999px;background:#141418;color:#F4F4F5;font-size:12px;font-weight:700;white-space:nowrap;border:2px solid ' +
    accentColor +
    ';box-shadow:0 6px 18px rgba(0,0,0,0.55);cursor:pointer;transform:translateY(-14px);';

  const badge = document.createElement('span');
  badge.textContent = String(stepNum);
  badge.style.cssText =
    'display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:9999px;background:' +
    accentColor +
    ';color:#111113;font-size:11px;font-weight:900;';

  const title = document.createElement('span');
  title.textContent = place.name;

  btn.appendChild(badge);
  btn.appendChild(title);
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    onClick();
  });
  return btn;
}

export default function KakaoMapView({
  appKey,
  places,
  selectedPlaceId,
  selectedPlace,
  hoveredPlaceId,
  userLocation,
  focusRequest,
  courseRoute,
  mapTheme = 'dark',
  onSelectPlace,
  onBoundsChange,
  onLoadError,
}: KakaoMapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const kakaoRef = useRef<KakaoGlobal | null>(null);
  const mapRef = useRef<KakaoMap | null>(null);
  const clustererRef = useRef<KakaoMarkerClusterer | null>(null);
  const markersByIdRef = useRef<Map<string, { marker: KakaoMarker; place: Place }>>(new Map());
  const prevHighlightedIdsRef = useRef<Set<string>>(new Set());
  const selectedMarkerRef = useRef<KakaoMarker | null>(null);
  const labelOverlayRef = useRef<KakaoCustomOverlay | null>(null);
  const userOverlayRef = useRef<KakaoCustomOverlay | null>(null);
  const coursePolylinesRef = useRef<KakaoPolyline[]>([]);
  const courseOverlaysRef = useRef<KakaoCustomOverlay[]>([]);
  const courseRouteRef = useRef<CourseRoute | null | undefined>(courseRoute);
  const onSelectRef = useRef(onSelectPlace);
  const onBoundsRef = useRef(onBoundsChange);
  const onLoadErrorRef = useRef(onLoadError);
  const [sdkReady, setSdkReady] = useState(false);

  useEffect(() => {
    onSelectRef.current = onSelectPlace;
    onBoundsRef.current = onBoundsChange;
    onLoadErrorRef.current = onLoadError;
    courseRouteRef.current = courseRoute;
  }, [onSelectPlace, onBoundsChange, onLoadError, courseRoute]);

  useEffect(() => {
    let cancelled = false;
    let idleHandler: (() => void) | null = null;
    let resizeObserver: ResizeObserver | null = null;
    const containerEl = containerRef.current;

    loadKakaoMapsSdk(appKey)
      .then((kakao) => {
        if (cancelled || !containerEl) return;
        containerEl.innerHTML = '';
        kakaoRef.current = kakao;

        const map = new kakao.maps.Map(containerEl, {
          center: new kakao.maps.LatLng(DEFAULT_CENTER.lat, DEFAULT_CENTER.lng),
          level: DEFAULT_KAKAO_LEVEL,
        });
        mapRef.current = map;

        const clusterer = new kakao.maps.MarkerClusterer({
          map,
          averageCenter: true,
          minLevel: 7,
          styles: [
            {
              width: '36px',
              height: '36px',
              background: 'rgba(24, 24, 28, 0.94)',
              borderRadius: '9999px',
              color: '#C5F955',
              textAlign: 'center',
              fontWeight: '700',
              lineHeight: '34px',
              fontSize: '12px',
              border: '2px solid #C5F955',
              boxShadow: '0 4px 12px rgba(0,0,0,0.4)',
            },
            {
              width: '44px',
              height: '44px',
              background: '#C5F955',
              borderRadius: '9999px',
              color: '#111113',
              textAlign: 'center',
              fontWeight: '800',
              lineHeight: '42px',
              fontSize: '13px',
              border: '2px solid #111113',
              boxShadow: '0 4px 14px rgba(0,0,0,0.45)',
            },
          ],
        });
        clustererRef.current = clusterer;

        const emitBounds = () => {
          const b = map.getBounds();
          const ne = b.getNorthEast();
          const sw = b.getSouthWest();
          onBoundsRef.current({
            north: ne.getLat(),
            south: sw.getLat(),
            east: ne.getLng(),
            west: sw.getLng(),
          });
        };

        idleHandler = emitBounds;
        kakao.maps.event.addListener(map, 'idle', emitBounds);
        emitBounds();

        resizeObserver = new ResizeObserver(() => {
          const currentMap = mapRef.current;
          if (!currentMap) return;
          const prevCenter = currentMap.getCenter();
          currentMap.relayout();
          if (prevCenter) {
            currentMap.setCenter(prevCenter);
          }
        });
        resizeObserver.observe(containerEl);

        setSdkReady(true);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : '카카오맵 SDK 로드에 실패했습니다.';
        onLoadErrorRef.current?.(message);
      });

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      if (kakaoRef.current && mapRef.current && idleHandler) {
        kakaoRef.current.maps.event.removeListener(mapRef.current, 'idle', idleHandler);
      }
      clustererRef.current?.clear();
      selectedMarkerRef.current?.setMap(null);
      labelOverlayRef.current?.setMap(null);
      userOverlayRef.current?.setMap(null);
      coursePolylinesRef.current.forEach((p) => p.setMap(null));
      courseOverlaysRef.current.forEach((o) => o.setMap(null));
      mapRef.current = null;
      clustererRef.current = null;
      selectedMarkerRef.current = null;
      coursePolylinesRef.current = [];
      courseOverlaysRef.current = [];
      if (containerEl) {
        containerEl.innerHTML = '';
      }
    };
  }, [appKey]);

  // Sync filtered places to markers & clusterer
  useEffect(() => {
    const kakao = kakaoRef.current;
    const clusterer = clustererRef.current;
    if (!sdkReady || !kakao || !clusterer) return;

    clusterer.clear();
    markersByIdRef.current.clear();
    prevHighlightedIdsRef.current.clear();

    const imageCache = new Map<string, KakaoMarkerImage>();

    function createMarkerImage(group: CategoryGroup, active: boolean): KakaoMarkerImage {
      const key = `${group}:${active ? '1' : '0'}`;
      const cached = imageCache.get(key);
      if (cached) return cached;
      const sizePx = active ? 36 : 26;
      const image = new kakao!.maps.MarkerImage(
        getMarkerSvgDataUrl(group, active),
        new kakao!.maps.Size(sizePx, sizePx),
        { offset: new kakao!.maps.Point(sizePx / 2, sizePx / 2) }
      );
      imageCache.set(key, image);
      return image;
    }

    const nextMarkers: KakaoMarker[] = [];

    for (const place of places) {
      const marker = new kakao.maps.Marker({
        position: new kakao.maps.LatLng(place.lat, place.lng),
        image: createMarkerImage(place.categoryGroup, false),
        title: place.name,
        zIndex: 1,
      });

      kakao.maps.event.addListener(marker, 'click', () => {
        onSelectRef.current(place);
      });

      markersByIdRef.current.set(place.id, { marker, place });
      nextMarkers.push(marker);
    }

    clusterer.addMarkers(nextMarkers);
  }, [sdkReady, places]);

  // Always show selected marker & floating name label even if outside active filters or inside a cluster
  useEffect(() => {
    const kakao = kakaoRef.current;
    const map = mapRef.current;
    if (!sdkReady || !kakao || !map) return;

    labelOverlayRef.current?.setMap(null);
    selectedMarkerRef.current?.setMap(null);
    selectedMarkerRef.current = null;

    const nextHighlighted = new Set<string>();
    if (selectedPlaceId) nextHighlighted.add(selectedPlaceId);
    if (hoveredPlaceId) nextHighlighted.add(hoveredPlaceId);

    const affectedIds = new Set<string>([
      ...prevHighlightedIdsRef.current,
      ...nextHighlighted,
    ]);

    affectedIds.forEach((id) => {
      const entry = markersByIdRef.current.get(id);
      if (!entry) return;
      const isHighlighted = nextHighlighted.has(id);
      const sizePx = isHighlighted ? 36 : 26;
      entry.marker.setImage(
        new kakao.maps.MarkerImage(
          getMarkerSvgDataUrl(entry.place.categoryGroup, isHighlighted),
          new kakao.maps.Size(sizePx, sizePx),
          { offset: new kakao.maps.Point(sizePx / 2, sizePx / 2) }
        )
      );
      entry.marker.setZIndex(id === selectedPlaceId ? 20 : id === hoveredPlaceId ? 10 : 1);
    });

    prevHighlightedIdsRef.current = nextHighlighted;

    const activeSelected =
      selectedPlace ??
      (selectedPlaceId ? markersByIdRef.current.get(selectedPlaceId)?.place ?? null : null);

    if (activeSelected) {
      const sizePx = 36;
      const activeMarker = new kakao.maps.Marker({
        map,
        position: new kakao.maps.LatLng(activeSelected.lat, activeSelected.lng),
        image: new kakao.maps.MarkerImage(
          getMarkerSvgDataUrl(activeSelected.categoryGroup, true),
          new kakao.maps.Size(sizePx, sizePx),
          { offset: new kakao.maps.Point(sizePx / 2, sizePx / 2) }
        ),
        title: activeSelected.name,
        zIndex: 25,
      });
      kakao.maps.event.addListener(activeMarker, 'click', () => {
        onSelectRef.current(activeSelected);
      });
      selectedMarkerRef.current = activeMarker;
    }

    const hoveredPlace = hoveredPlaceId
      ? markersByIdRef.current.get(hoveredPlaceId)?.place ?? null
      : null;
    const labelPlace = hoveredPlace ?? activeSelected;
    const isCoveredByCoursePin =
      Boolean(courseRoute && labelPlace) &&
      (labelPlace!.id === courseRoute!.main.id ||
        labelPlace!.id === courseRoute!.companion?.id);

    if (labelPlace && !isCoveredByCoursePin) {
      const meta = getCategoryMeta(labelPlace.categoryGroup);
      const content = `<div style="padding:4px 10px;border-radius:8px;background:#16161A;color:#F4F4F5;font-size:12px;font-weight:700;white-space:nowrap;box-shadow:0 6px 16px rgba(0,0,0,0.45);border:1.5px solid ${meta.color};transform:translateY(-24px);pointer-events:none;">${escapeHtml(labelPlace.name)}</div>`;
      if (!labelOverlayRef.current) {
        labelOverlayRef.current = new kakao.maps.CustomOverlay({
          position: new kakao.maps.LatLng(labelPlace.lat, labelPlace.lng),
          content,
          yAnchor: 1,
          zIndex: 30,
        });
      } else {
        labelOverlayRef.current.setPosition(
          new kakao.maps.LatLng(labelPlace.lat, labelPlace.lng)
        );
        labelOverlayRef.current.setContent(content);
      }
      labelOverlayRef.current.setMap(map);
    }
  }, [sdkReady, selectedPlaceId, selectedPlace, hoveredPlaceId, places, courseRoute]);

  // Render Course Route (1 -> 2 Polyline, Numbered Pins, Midpoint Distance & Drive-Time Badge)
  useEffect(() => {
    const kakao = kakaoRef.current;
    const map = mapRef.current;
    if (!sdkReady || !kakao || !map) return;

    coursePolylinesRef.current.forEach((p) => p.setMap(null));
    courseOverlaysRef.current.forEach((o) => o.setMap(null));
    coursePolylinesRef.current = [];
    courseOverlaysRef.current = [];

    if (!courseRoute) return;

    const { main, companion, distanceKm } = courseRoute;
    const mainPos = new kakao.maps.LatLng(main.lat, main.lng);

    const pin1 = new kakao.maps.CustomOverlay({
      map,
      position: mainPos,
      content: createCoursePinElement(1, main, '#C5F955', () => onSelectRef.current(main)),
      yAnchor: 1,
      zIndex: 35,
    });
    courseOverlaysRef.current.push(pin1);

    if (companion) {
      const compPos = new kakao.maps.LatLng(companion.lat, companion.lng);
      const glowLine = new kakao.maps.Polyline({
        map,
        path: [mainPos, compPos],
        strokeWeight: 10,
        strokeColor: '#C5F955',
        strokeOpacity: 0.24,
        strokeStyle: 'solid',
        zIndex: 22,
      });
      const dashLine = new kakao.maps.Polyline({
        map,
        path: [mainPos, compPos],
        strokeWeight: 4,
        strokeColor: '#C5F955',
        strokeOpacity: 0.95,
        strokeStyle: 'shortdash',
        zIndex: 23,
      });
      coursePolylinesRef.current.push(glowLine, dashLine);

      const pin2 = new kakao.maps.CustomOverlay({
        map,
        position: compPos,
        content: createCoursePinElement(2, companion, '#FF5CA8', () =>
          onSelectRef.current(companion)
        ),
        yAnchor: 1,
        zIndex: 35,
      });
      courseOverlaysRef.current.push(pin2);

      if (typeof distanceKm === 'number') {
        const estMin = estimateDriveMinutes(distanceKm);
        const midLat = (main.lat + companion.lat) / 2;
        const midLng = (main.lng + companion.lng) / 2;
        const badgeHtml = `<div style="padding:3px 9px;border-radius:9999px;background:#141418;color:#C5F955;font-size:11px;font-weight:800;white-space:nowrap;border:1.5px solid #C5F955;box-shadow:0 4px 12px rgba(0,0,0,0.5);pointer-events:none;">1 → 2 · ${escapeHtml(formatDistance(distanceKm))} · 약 ${estMin}분</div>`;
        const midBadge = new kakao.maps.CustomOverlay({
          map,
          position: new kakao.maps.LatLng(midLat, midLng),
          content: badgeHtml,
          xAnchor: 0.5,
          yAnchor: 0.5,
          zIndex: 34,
        });
        courseOverlaysRef.current.push(midBadge);
      }
    }
  }, [sdkReady, courseRoute]);

  // Auto-fit bounds to frame both Course spots cleanly when fitNonce changes
  useEffect(() => {
    const kakao = kakaoRef.current;
    const map = mapRef.current;
    const currentRoute = courseRouteRef.current;
    if (!sdkReady || !kakao || !map || !currentRoute || !courseRoute?.fitNonce) return;

    const fitCourse = () => {
      map.relayout();
      const mainPos = new kakao.maps.LatLng(currentRoute.main.lat, currentRoute.main.lng);
      if (currentRoute.companion) {
        const compPos = new kakao.maps.LatLng(
          currentRoute.companion.lat,
          currentRoute.companion.lng
        );
        const bounds = new kakao.maps.LatLngBounds();
        bounds.extend(mainPos);
        bounds.extend(compPos);
        const isMobile = typeof window !== 'undefined' && window.innerWidth < 1024;
        map.setBounds(bounds, 96, 64, isMobile ? 290 : 260, 64);
      } else {
        map.setLevel(4, { animate: false });
        map.setCenter(mainPos);
      }
    };

    fitCourse();
    const rafId = window.requestAnimationFrame(fitCourse);
    return () => window.cancelAnimationFrame(rafId);
  }, [sdkReady, courseRoute?.fitNonce]);

  // Handle focus / centering cleanly across layout changes & mobile sheet offset
  useEffect(() => {
    const kakao = kakaoRef.current;
    const map = mapRef.current;
    if (!sdkReady || !kakao || !map || !focusRequest) return;

    const applyFocus = () => {
      map.relayout();
      if (focusRequest.bounds) {
        const b = focusRequest.bounds;
        const bounds = new kakao.maps.LatLngBounds();
        bounds.extend(new kakao.maps.LatLng(b.south, b.west));
        bounds.extend(new kakao.maps.LatLng(b.north, b.east));
        const isMobile = typeof window !== 'undefined' && window.innerWidth < 1024;
        const pad = focusRequest.boundsPadding ?? {
          top: 64,
          right: 32,
          bottom: isMobile ? 110 : 40,
          left: 32,
        };
        map.setBounds(bounds, pad.top, pad.right, pad.bottom, pad.left);
        return;
      }
      const targetLatLng = new kakao.maps.LatLng(focusRequest.lat, focusRequest.lng);
      if (focusRequest.zoom) {
        map.setLevel(webZoomToKakaoLevel(focusRequest.zoom), { animate: false });
      }
      map.setCenter(targetLatLng);

      if (
        focusRequest.offsetForSheet &&
        typeof window !== 'undefined' &&
        window.innerWidth < 1024 &&
        containerRef.current
      ) {
        const projection = map.getProjection?.();
        if (projection) {
          const offsetPx = Math.round(containerRef.current.clientHeight * 0.18);
          const pt = projection.pointFromCoords(targetLatLng);
          const shifted = projection.coordsFromPoint(new kakao.maps.Point(pt.x, pt.y + offsetPx));
          map.setCenter(shifted);
        }
      }
    };

    applyFocus();
    const rafId = window.requestAnimationFrame(applyFocus);
    return () => window.cancelAnimationFrame(rafId);
  }, [sdkReady, focusRequest]);

  // Render user GPS location marker
  useEffect(() => {
    const kakao = kakaoRef.current;
    const map = mapRef.current;
    if (!sdkReady || !kakao || !map) return;

    userOverlayRef.current?.setMap(null);
    if (!userLocation) return;

    const dot =
      '<div style="width:16px;height:16px;border-radius:9999px;background:#38BDF8;border:3px solid #121214;box-shadow:0 0 0 4px rgba(56,189,248,0.28);"></div>';
    userOverlayRef.current = new kakao.maps.CustomOverlay({
      position: new kakao.maps.LatLng(userLocation.lat, userLocation.lng),
      content: dot,
      yAnchor: 0.5,
      xAnchor: 0.5,
      zIndex: 40,
    });
    userOverlayRef.current.setMap(map);
  }, [sdkReady, userLocation]);

  return (
    <div
      className={`relative h-full w-full ${
        mapTheme === 'dark' ? 'map-dark-tiles bg-[#101216]' : 'bg-[#EAECEF]'
      }`}
    >
      <div ref={containerRef} className="h-full w-full" />
      {!sdkReady && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#121214]/85 text-sm font-medium text-[#A1A1AA]">
          카카오맵 스튜디오를 불러오는 중입니다...
        </div>
      )}
    </div>
  );
}
