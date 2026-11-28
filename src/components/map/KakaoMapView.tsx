'use client';

import { useEffect, useRef, useState } from 'react';
import { getCategoryMeta, getMarkerSvgDataUrl } from '@/lib/categories';
import { loadKakaoMapsSdk } from '@/lib/kakao-loader';
import type {
  KakaoCustomOverlay,
  KakaoGlobal,
  KakaoMap,
  KakaoMarker,
  KakaoMarkerClusterer,
  KakaoMarkerImage,
} from '@/types/kakao';
import { CategoryGroup, Place } from '@/types/place';
import { MapViewProps } from './types';

interface KakaoMapViewProps extends MapViewProps {
  appKey: string;
}

const DEFAULT_CENTER = { lat: 37.56, lng: 127.04 };
const DEFAULT_KAKAO_LEVEL = 10;

function webZoomToKakaoLevel(zoom?: number): number {
  if (!zoom) return 4;
  return Math.max(1, Math.min(12, 18 - zoom));
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export default function KakaoMapView({
  appKey,
  places,
  selectedPlaceId,
  selectedPlace,
  hoveredPlaceId,
  userLocation,
  focusRequest,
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
  const selectedMarkerRef = useRef<KakaoMarker | null>(null);
  const labelOverlayRef = useRef<KakaoCustomOverlay | null>(null);
  const userOverlayRef = useRef<KakaoCustomOverlay | null>(null);
  const onSelectRef = useRef(onSelectPlace);
  const onBoundsRef = useRef(onBoundsChange);
  const onLoadErrorRef = useRef(onLoadError);
  const [sdkReady, setSdkReady] = useState(false);

  useEffect(() => {
    onSelectRef.current = onSelectPlace;
    onBoundsRef.current = onBoundsChange;
    onLoadErrorRef.current = onLoadError;
  }, [onSelectPlace, onBoundsChange, onLoadError]);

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
      mapRef.current = null;
      clustererRef.current = null;
      selectedMarkerRef.current = null;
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

    markersByIdRef.current.forEach(({ marker, place }, id) => {
      const isHighlighted = id === selectedPlaceId || id === hoveredPlaceId;
      const sizePx = isHighlighted ? 36 : 26;
      marker.setImage(
        new kakao.maps.MarkerImage(
          getMarkerSvgDataUrl(place.categoryGroup, isHighlighted),
          new kakao.maps.Size(sizePx, sizePx),
          { offset: new kakao.maps.Point(sizePx / 2, sizePx / 2) }
        )
      );
      marker.setZIndex(id === selectedPlaceId ? 20 : id === hoveredPlaceId ? 10 : 1);
    });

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

    if (labelPlace) {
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
  }, [sdkReady, selectedPlaceId, selectedPlace, hoveredPlaceId, places]);

  // Handle focus / centering cleanly across layout changes & mobile sheet offset
  useEffect(() => {
    const kakao = kakaoRef.current;
    const map = mapRef.current;
    if (!sdkReady || !kakao || !map || !focusRequest) return;

    const applyFocus = () => {
      map.relayout();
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
