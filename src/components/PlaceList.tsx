'use client';

import { RotateCcw, SearchX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { resolvePlaceAudit } from '@/lib/categories';
import { useAppStore } from '@/store/useAppStore';
import { AuditRecord, Place } from '@/types/place';
import PlaceCard from './PlaceCard';

export interface PlaceWithDistance {
  place: Place;
  distanceKm: number | null;
}

interface PlaceListProps {
  items: PlaceWithDistance[];
  mounted: boolean;
  auditRecords?: Record<string, AuditRecord>;
}

const PAGE_SIZE = 50;

export default function PlaceList({ items, mounted, auditRecords }: PlaceListProps) {
  const {
    selectedPlaceId,
    favorites,
    visited,
    memos,
    selectPlace,
    setHoveredPlaceId,
    resetFilters,
  } = useAppStore();

  const [pagination, setPagination] = useState({ total: items.length, count: PAGE_SIZE });
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const visibleCount = pagination.total === items.length ? pagination.count : PAGE_SIZE;

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || visibleCount >= items.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setPagination((prev) => {
            const base = prev.total === items.length ? prev.count : PAGE_SIZE;
            return { total: items.length, count: Math.min(base + PAGE_SIZE, items.length) };
          });
        }
      },
      { rootMargin: '160px' }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [visibleCount, items.length]);

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[#27272F] bg-[#1C1C22] text-[#A1A1AA]">
          <SearchX className="h-6 w-6" />
        </div>
        <p className="mt-3 text-sm font-semibold text-[#F4F4F5]">조건에 맞는 장소가 없습니다</p>
        <p className="mt-1 text-xs text-[#A1A1AA]">
          검색어나 지역·카테고리·지도 영역 필터를 완화해 보세요.
        </p>
        <button
          type="button"
          onClick={resetFilters}
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-[#2D2D35] bg-[#1E1E24] px-3.5 py-2 text-xs font-semibold text-[#F4F4F5] hover:border-[#C5F955] hover:text-[#C5F955]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          모든 필터 초기화
        </button>
      </div>
    );
  }

  const visibleItems = items.slice(0, visibleCount);

  return (
    <div className="space-y-2">
      {visibleItems.map(({ place, distanceKm }) => (
        <PlaceCard
          key={place.id}
          place={place}
          distanceKm={distanceKm}
          selected={selectedPlaceId === place.id}
          isFavorite={mounted && favorites.includes(place.id)}
          isVisited={mounted && visited.includes(place.id)}
          hasMemo={mounted && Boolean(memos[place.id])}
          auditRecord={resolvePlaceAudit(place, auditRecords)}
          onSelect={() => selectPlace(place.id, { lat: place.lat, lng: place.lng, zoom: 14 })}
          onHoverChange={(hovering) => setHoveredPlaceId(hovering ? place.id : null)}
        />
      ))}

      {visibleCount < items.length && (
        <div ref={sentinelRef} className="pt-2 text-center">
          <button
            type="button"
            onClick={() =>
              setPagination({
                total: items.length,
                count: Math.min(visibleCount + PAGE_SIZE, items.length),
              })
            }
            className="w-full rounded-lg border border-[#27272F] bg-[#121215] py-2 text-xs font-semibold text-[#A1A1AA] hover:border-[#C5F955] hover:text-white"
          >
            더 보기 ({visibleCount} / {items.length})
          </button>
        </div>
      )}
    </div>
  );
}
