'use client';

import { Bookmark, CheckCircle2, MapPin, StickyNote } from 'lucide-react';
import {
  classifyFoodCuisine,
  classifyTravelSubCategory,
  getCategoryMeta,
  getFoodCuisineLabel,
  getTravelSubCategoryLabel,
} from '@/lib/categories';
import { formatDistance } from '@/lib/geo';
import { AuditRecord, Place } from '@/types/place';

interface PlaceCardProps {
  place: Place;
  distanceKm?: number | null;
  selected: boolean;
  isFavorite: boolean;
  isVisited: boolean;
  hasMemo: boolean;
  auditRecord?: AuditRecord | null;
  onSelect: () => void;
  onHoverChange: (hovering: boolean) => void;
}

export default function PlaceCard({
  place,
  distanceKm,
  selected,
  isFavorite,
  isVisited,
  hasMemo,
  auditRecord,
  onSelect,
  onHoverChange,
}: PlaceCardProps) {
  const meta = getCategoryMeta(place.categoryGroup);
  const tags = place.curation?.tags?.slice(0, 2) || [];
  const cuisine = place.categoryGroup === 'FOOD' ? classifyFoodCuisine(place) : null;
  const travelSub = place.categoryGroup === 'TRAVEL' ? classifyTravelSubCategory(place) : null;
  const badgeText = travelSub
    ? getTravelSubCategoryLabel(travelSub)
    : place.subCategory || (cuisine ? `음식점 · ${getFoodCuisineLabel(cuisine)}` : place.category);
  const isClosed = auditRecord?.status === 'CLOSED';

  return (
    <button
      type="button"
      onClick={onSelect}
      onMouseEnter={() => onHoverChange(true)}
      onMouseLeave={() => onHoverChange(false)}
      className={`group w-full rounded-xl border p-3 text-left transition ${
        selected
          ? 'border-[#C5F955] bg-[#222229] shadow-sm'
          : 'border-[#26262E] bg-[#121215] hover:border-[#3A3A46] hover:bg-[#1B1B20]'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold"
              style={{
                backgroundColor: meta.bgTint,
                color: meta.textColor,
                borderColor: meta.borderColor,
              }}
            >
              {badgeText}
            </span>
            {isClosed && (
              <span className="inline-flex items-center rounded-md border border-red-500/40 bg-red-500/15 px-1.5 py-0.5 text-[10px] font-bold text-red-300">
                폐업 의심
              </span>
            )}
            <span className="text-[11px] font-medium text-[#A1A1AA]">
              {place.sido} {place.sigungu}
            </span>
            {typeof distanceKm === 'number' && (
              <span className="text-[11px] font-semibold text-[#C5F955]">
                · {formatDistance(distanceKm)}
              </span>
            )}
          </div>

          <h3
            className={`mt-1.5 truncate text-sm font-bold group-hover:text-[#C5F955] ${
              isClosed ? 'text-[#A1A1AA] line-through' : 'text-[#F4F4F5]'
            }`}
          >
            {place.name}
          </h3>

          <p className="mt-1 flex items-center gap-1 truncate text-[11px] text-[#A1A1AA]">
            <MapPin className="h-3 w-3 shrink-0 text-[#71717A]" />
            <span className="truncate">{place.address || `${place.sido} ${place.sigungu}`}</span>
          </p>

          {place.driveTip && (
            <p className="mt-1 truncate text-[11px] font-medium text-[#60D1FA]">
              {place.driveTip}
            </p>
          )}

          {(place.themeBadges?.length || 0) > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {place.themeBadges!.map((badge) => (
                <span
                  key={badge}
                  className="rounded border border-[#FF5A36]/40 bg-[#FF5A36]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#FF8A65]"
                >
                  {badge}
                </span>
              ))}
              {place.chefName && (
                <span className="rounded bg-[#1E1E24] px-1.5 py-0.5 text-[10px] font-medium text-[#D4D4D8]">
                  {place.chefName}
                </span>
              )}
            </div>
          )}

          {tags.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded bg-[#1E1E24] px-1.5 py-0.5 text-[10px] font-medium text-[#A1A1AA]"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>

        {(isFavorite || isVisited || hasMemo) && (
          <div className="flex shrink-0 items-center gap-1 pt-0.5">
            {isFavorite && (
              <Bookmark className="h-4 w-4 fill-[#FF5CA8] text-[#FF5CA8]" aria-label="찜함" />
            )}
            {isVisited && (
              <CheckCircle2 className="h-4 w-4 text-[#C5F955]" aria-label="방문 완료" />
            )}
            {hasMemo && (
              <StickyNote className="h-3.5 w-3.5 text-[#FBBF24]" aria-label="메모 있음" />
            )}
          </div>
        )}
      </div>
    </button>
  );
}
