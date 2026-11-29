'use client';

import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import Supercluster from 'supercluster';
import { getCategoryMeta } from '@/lib/categories';
import { estimateDriveMinutes, formatDistance } from '@/lib/geo';
import { CategoryGroup, CourseRoute, Place } from '@/types/place';
import { MapViewProps } from './types';

interface PointProps {
  placeId: string;
  categoryGroup: CategoryGroup;
  name: string;
}

const DEFAULT_CENTER: [number, number] = [37.54, 127.08];
const DEFAULT_ZOOM = 8;

const TILE_URLS = {
  dark: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
  light: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
};

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export default function PreviewMapView({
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
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const clusterLayerRef = useRef<L.LayerGroup | null>(null);
  const courseLayerRef = useRef<L.LayerGroup | null>(null);
  const userLayerRef = useRef<L.LayerGroup | null>(null);
  const placesByIdRef = useRef<Map<string, Place>>(new Map());
  const onSelectRef = useRef(onSelectPlace);
  const onBoundsRef = useRef(onBoundsChange);
  const selectedIdRef = useRef(selectedPlaceId);
  const selectedPlaceRef = useRef(selectedPlace ?? null);
  const hoveredIdRef = useRef(hoveredPlaceId);
  const courseRouteRef = useRef<CourseRoute | null | undefined>(courseRoute);
  const initialMapThemeRef = useRef(mapTheme);

  useEffect(() => {
    onSelectRef.current = onSelectPlace;
    onBoundsRef.current = onBoundsChange;
    selectedIdRef.current = selectedPlaceId;
    selectedPlaceRef.current = selectedPlace ?? null;
    hoveredIdRef.current = hoveredPlaceId;
    courseRouteRef.current = courseRoute;
  }, [onSelectPlace, onBoundsChange, selectedPlaceId, selectedPlace, hoveredPlaceId, courseRoute]);

  useEffect(() => {
    const mapById = new Map<string, Place>();
    for (const p of places) mapById.set(p.id, p);
    placesByIdRef.current = mapById;
  }, [places]);

  const supercluster = useMemo(() => {
    const index = new Supercluster<PointProps>({
      radius: 52,
      maxZoom: 15,
      minPoints: 2,
    });

    const features: Parameters<typeof index.load>[0] = places.map((place) => ({
      type: 'Feature',
      properties: {
        placeId: place.id,
        categoryGroup: place.categoryGroup,
        name: place.name,
      },
      geometry: {
        type: 'Point',
        coordinates: [place.lng, place.lat],
      },
    }));

    index.load(features);
    return index;
  }, [places]);

  const renderClusters = useCallback(() => {
    const map = mapRef.current;
    const layer = clusterLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    const bounds = map.getBounds();
    const zoom = Math.round(map.getZoom());
    const bbox: [number, number, number, number] = [
      bounds.getWest(),
      bounds.getSouth(),
      bounds.getEast(),
      bounds.getNorth(),
    ];

    const clusters = supercluster.getClusters(bbox, zoom);
    const activeId = selectedIdRef.current;
    const hoverId = hoveredIdRef.current;

    for (const feature of clusters) {
      const [lng, lat] = feature.geometry.coordinates;
      const props = feature.properties;

      if ('cluster' in props && props.cluster) {
        const count = props.point_count;
        const isLarge = count >= 50;
        const size = isLarge ? 42 : count >= 15 ? 36 : 30;
        const bg = isLarge ? '#C5F955' : '#18181C';
        const fg = isLarge ? '#111113' : '#C5F955';
        const border = isLarge ? '#111113' : '#C5F955';
        const icon = L.divIcon({
          html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${bg};color:${fg};display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:800;border:2px solid ${border};box-shadow:0 4px 12px rgba(0,0,0,0.45);">${count}</div>`,
          className: 'custom-cluster-icon',
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
        });

        const marker = L.marker([lat, lng], { icon });
        marker.on('click', () => {
          const nextZoom = Math.min(supercluster.getClusterExpansionZoom(props.cluster_id), 16);
          map.flyTo([lat, lng], nextZoom, { duration: 0.4 });
        });
        layer.addLayer(marker);
      } else {
        const pProps = props as PointProps;
        const place = placesByIdRef.current.get(pProps.placeId);
        if (!place) continue;

        const isSelected = place.id === activeId;
        const isHovered = place.id === hoverId;
        const highlighted = isSelected || isHovered;
        const meta = getCategoryMeta(place.categoryGroup);
        const size = highlighted ? 28 : 20;
        const isCoveredByCourse =
          Boolean(courseRouteRef.current) &&
          (place.id === courseRouteRef.current!.main.id ||
            place.id === courseRouteRef.current!.companion?.id);

        const labelHtml =
          highlighted && !isCoveredByCourse
            ? `<div style="position:absolute;bottom:${size + 6}px;left:50%;transform:translateX(-50%);padding:3px 9px;border-radius:8px;background:#16161A;color:#F4F4F5;font-size:11px;font-weight:700;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,0.45);border:1.5px solid ${meta.color};pointer-events:none;">${escapeHtml(place.name)}</div>`
            : '';

        const icon = L.divIcon({
          html: `<div style="position:relative;width:${size}px;height:${size}px;">
            ${labelHtml}
            <div style="width:${size}px;height:${size}px;border-radius:9999px;background:${meta.color};border:${highlighted ? 3 : 2}px solid #121214;box-shadow:0 2px 8px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;">
              <div style="width:${highlighted ? 7 : 5}px;height:${highlighted ? 7 : 5}px;border-radius:9999px;background:#121214;"></div>
            </div>
          </div>`,
          className: 'custom-place-pin',
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
        });

        const marker = L.marker([lat, lng], {
          icon,
          zIndexOffset: isSelected ? 1000 : isHovered ? 500 : 0,
        });
        marker.on('click', () => {
          onSelectRef.current(place);
        });
        layer.addLayer(marker);
      }
    }

    if (activeId) {
      const selected = selectedPlaceRef.current ?? placesByIdRef.current.get(activeId);
      if (selected) {
        const meta = getCategoryMeta(selected.categoryGroup);
        const size = 30;
        const isCoveredByCourse =
          Boolean(courseRouteRef.current) &&
          (selected.id === courseRouteRef.current!.main.id ||
            selected.id === courseRouteRef.current!.companion?.id);
        const labelHtml = isCoveredByCourse
          ? ''
          : `<div style="position:absolute;bottom:${size + 6}px;left:50%;transform:translateX(-50%);padding:3px 10px;border-radius:8px;background:#16161A;color:#F4F4F5;font-size:12px;font-weight:700;white-space:nowrap;box-shadow:0 6px 16px rgba(0,0,0,0.5);border:1.5px solid ${meta.color};pointer-events:none;">${escapeHtml(selected.name)}</div>`;
        const icon = L.divIcon({
          html: `<div style="position:relative;width:${size}px;height:${size}px;">
            ${labelHtml}
            <div style="width:${size}px;height:${size}px;border-radius:9999px;background:${meta.color};border:3px solid #121214;box-shadow:0 3px 12px rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;">
              <div style="width:8px;height:8px;border-radius:9999px;background:#121214;"></div>
            </div>
          </div>`,
          className: 'custom-place-pin-selected',
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
        });
        const selectedMarker = L.marker([selected.lat, selected.lng], {
          icon,
          zIndexOffset: 1200,
        });
        selectedMarker.on('click', () => {
          onSelectRef.current(selected);
        });
        layer.addLayer(selectedMarker);
      }
    }
  }, [supercluster]);

  const renderClustersRef = useRef(renderClusters);

  useEffect(() => {
    renderClustersRef.current = renderClusters;
  }, [renderClusters]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      zoomControl: false,
    });

    const tileLayer = L.tileLayer(TILE_URLS[initialMapThemeRef.current], {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      maxZoom: 19,
    }).addTo(map);
    tileLayerRef.current = tileLayer;

    L.control.zoom({ position: 'bottomleft' }).addTo(map);

    const clusterLayer = L.layerGroup().addTo(map);
    const courseLayer = L.layerGroup().addTo(map);
    const userLayer = L.layerGroup().addTo(map);

    mapRef.current = map;
    clusterLayerRef.current = clusterLayer;
    courseLayerRef.current = courseLayer;
    userLayerRef.current = userLayer;

    const handleMoveEnd = () => {
      const b = map.getBounds();
      onBoundsRef.current({
        north: b.getNorth(),
        south: b.getSouth(),
        east: b.getEast(),
        west: b.getWest(),
      });
      renderClustersRef.current();
    };

    map.on('moveend', handleMoveEnd);
    map.on('zoomend', () => renderClustersRef.current());
    handleMoveEnd();

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      clusterLayerRef.current = null;
      courseLayerRef.current = null;
      userLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (tileLayerRef.current) {
      tileLayerRef.current.setUrl(TILE_URLS[mapTheme]);
    }
  }, [mapTheme]);

  useEffect(() => {
    renderClusters();
  }, [renderClusters, selectedPlaceId, selectedPlace, hoveredPlaceId, courseRoute]);

  useEffect(() => {
    const courseLayer = courseLayerRef.current;
    if (!courseLayer) return;
    courseLayer.clearLayers();
    if (!courseRoute) return;

    const { main, companion, distanceKm } = courseRoute;

    const makeCourseIcon = (step: 1 | 2, name: string, color: string) =>
      L.divIcon({
        html: `<div style="display:inline-flex;align-items:center;gap:6px;padding:4px 10px 4px 5px;border-radius:9999px;background:#141418;color:#F4F4F5;font-size:12px;font-weight:700;white-space:nowrap;border:2px solid ${color};box-shadow:0 6px 18px rgba(0,0,0,0.55);transform:translate(-50%,-115%);"><span style="display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:9999px;background:${color};color:#111113;font-size:11px;font-weight:900;">${step}</span><span>${escapeHtml(name)}</span></div>`,
        className: 'custom-place-pin-selected',
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

    if (companion) {
      L.polyline(
        [
          [main.lat, main.lng],
          [companion.lat, companion.lng],
        ],
        { color: '#C5F955', weight: 10, opacity: 0.24 }
      ).addTo(courseLayer);

      L.polyline(
        [
          [main.lat, main.lng],
          [companion.lat, companion.lng],
        ],
        { color: '#C5F955', weight: 4, opacity: 0.95, dashArray: '8 8' }
      ).addTo(courseLayer);

      const m2 = L.marker([companion.lat, companion.lng], {
        icon: makeCourseIcon(2, companion.name, '#FF5CA8'),
        zIndexOffset: 1600,
      });
      m2.on('click', () => onSelectRef.current(companion));
      m2.addTo(courseLayer);

      if (typeof distanceKm === 'number') {
        const estMin = estimateDriveMinutes(distanceKm);
        const midIcon = L.divIcon({
          html: `<div style="padding:3px 9px;border-radius:9999px;background:#141418;color:#C5F955;font-size:11px;font-weight:800;white-space:nowrap;border:1.5px solid #C5F955;box-shadow:0 4px 12px rgba(0,0,0,0.5);transform:translate(-50%,-50%);">1 → 2 · ${escapeHtml(formatDistance(distanceKm))} · 약 ${estMin}분</div>`,
          className: 'custom-place-pin-selected',
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        });
        L.marker([(main.lat + companion.lat) / 2, (main.lng + companion.lng) / 2], {
          icon: midIcon,
          interactive: false,
          zIndexOffset: 1500,
        }).addTo(courseLayer);
      }
    }

    const m1 = L.marker([main.lat, main.lng], {
      icon: makeCourseIcon(1, main.name, '#C5F955'),
      zIndexOffset: 1600,
    });
    m1.on('click', () => onSelectRef.current(main));
    m1.addTo(courseLayer);
  }, [courseRoute]);

  useEffect(() => {
    const map = mapRef.current;
    const currentRoute = courseRouteRef.current;
    if (!map || !currentRoute || !courseRoute?.fitNonce) return;

    const fitCourse = () => {
      map.invalidateSize();
      if (currentRoute.companion) {
        const bounds = L.latLngBounds(
          [currentRoute.main.lat, currentRoute.main.lng],
          [currentRoute.companion.lat, currentRoute.companion.lng]
        );
        const isMobile = typeof window !== 'undefined' && window.innerWidth < 1024;
        map.fitBounds(bounds, {
          paddingTopLeft: [64, 96],
          paddingBottomRight: [64, isMobile ? 290 : 260],
          animate: false,
        });
      } else {
        map.setView([currentRoute.main.lat, currentRoute.main.lng], 14, { animate: false });
      }
    };

    fitCourse();
    const rafId = window.requestAnimationFrame(fitCourse);
    return () => window.cancelAnimationFrame(rafId);
  }, [courseRoute?.fitNonce]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusRequest) return;
    const applyFocus = () => {
      map.invalidateSize();
      if (focusRequest.bounds) {
        const b = focusRequest.bounds;
        const isMobile = typeof window !== 'undefined' && window.innerWidth < 1024;
        const pad = focusRequest.boundsPadding ?? {
          top: 64,
          right: 32,
          bottom: isMobile ? 110 : 40,
          left: 32,
        };
        map.fitBounds(
          [
            [b.south, b.west],
            [b.north, b.east],
          ],
          {
            paddingTopLeft: [pad.left, pad.top],
            paddingBottomRight: [pad.right, pad.bottom],
            animate: false,
          }
        );
        return;
      }
      const targetZoom = focusRequest.zoom ?? Math.max(map.getZoom(), 14);
      map.setView([focusRequest.lat, focusRequest.lng], targetZoom, { animate: false });
      if (
        focusRequest.offsetForSheet &&
        typeof window !== 'undefined' &&
        window.innerWidth < 1024 &&
        containerRef.current
      ) {
        const offsetPx = Math.round(containerRef.current.clientHeight * 0.18);
        map.panBy([0, offsetPx], { animate: false });
      }
    };
    applyFocus();
    const rafId = window.requestAnimationFrame(applyFocus);
    return () => window.cancelAnimationFrame(rafId);
  }, [focusRequest]);

  useEffect(() => {
    const userLayer = userLayerRef.current;
    if (!userLayer) return;
    userLayer.clearLayers();
    if (!userLocation) return;

    const icon = L.divIcon({
      html: '<div style="width:16px;height:16px;border-radius:9999px;background:#38BDF8;border:3px solid #121214;box-shadow:0 0 0 5px rgba(56,189,248,0.28);"></div>',
      className: 'user-location-pin',
      iconSize: [16, 16],
      iconAnchor: [8, 8],
    });
    L.marker([userLocation.lat, userLocation.lng], { icon, zIndexOffset: 2000 }).addTo(userLayer);
  }, [userLocation]);

  return (
    <div
      ref={containerRef}
      className={`h-full w-full ${mapTheme === 'dark' ? 'bg-[#101216]' : 'bg-[#EAECEF]'}`}
    />
  );
}
