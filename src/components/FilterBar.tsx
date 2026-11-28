'use client';

import { Bookmark, CheckCircle2, RotateCcw } from 'lucide-react';
import {
  CATEGORY_FILTER_OPTIONS,
  classifyFoodCuisine,
  classifyTravelSubCategory,
  FOOD_CUISINE_OPTIONS,
  getCategoryMeta,
  TRAVEL_SUBCATEGORY_OPTIONS,
} from '@/lib/categories';
import { CollectionFilter, useAppStore } from '@/store/useAppStore';
import { CategoryGroup, FoodCuisine, Place, SortOption, TravelSubCategory } from '@/types/place';

interface FilterBarProps {
  allPlaces: Place[];
  mounted: boolean;
  variant?: 'floating' | 'inspector' | 'mobile';
}

export default function FilterBar({
  allPlaces,
  mounted,
  variant = 'inspector',
}: FilterBarProps) {
  const {
    categoryGroup,
    foodCuisine,
    travelSubCategory,
    sido,
    sigungu,
    collectionFilter,
    sortBy,
    boundsFilter,
    searchQuery,
    userLocation,
    selectedTag,
    selectedSubCategory,
    activeListId,
    catchtableTheme,
    favorites,
    visited,
    setCategoryGroup,
    setFoodCuisine,
    setTravelSubCategory,
    setSido,
    setSigungu,
    setCollectionFilter,
    setSortBy,
    setSelectedTag,
    setSelectedSubCategory,
    setCatchtableTheme,
    resetFilters,
  } = useAppStore();

  const categoryCounts: Record<'ALL' | CategoryGroup, number> = {
    ALL: allPlaces.length,
    FOOD: 0,
    CAFE: 0,
    TRAVEL: 0,
    OTHER: 0,
  };
  const cuisineCounts: Record<'ALL' | FoodCuisine, number> = {
    ALL: 0,
    KOREAN: 0,
    CHINESE: 0,
    JAPANESE: 0,
    OTHER: 0,
  };
  const travelSubCounts: Record<'ALL' | TravelSubCategory, number> = {
    ALL: 0,
    DRIVE_COAST: 0,
    NATURE: 0,
    PARK_GARDEN: 0,
    CULTURE: 0,
    THEME_ACTIVITY: 0,
    CAMPING: 0,
    KIDS: 0,
    NIGHT_OTHER: 0,
  };
  const sidoMap = new Map<string, number>();
  const sigunguMap = new Map<string, number>();
  const tagMap = new Map<string, number>();
  const subCatMap = new Map<string, number>();
  const themeBadgeMap = new Map<string, number>();

  for (const p of allPlaces) {
    categoryCounts[p.categoryGroup] += 1;
    if (p.categoryGroup === 'FOOD') {
      cuisineCounts.ALL += 1;
      const c = classifyFoodCuisine(p);
      if (c) cuisineCounts[c] += 1;
    }
    if (p.categoryGroup === 'TRAVEL') {
      travelSubCounts.ALL += 1;
      const ts = classifyTravelSubCategory(p);
      if (ts) travelSubCounts[ts] += 1;
    }
    sidoMap.set(p.sido, (sidoMap.get(p.sido) || 0) + 1);
    if (sido === 'ALL' || p.sido === sido) {
      sigunguMap.set(p.sigungu, (sigunguMap.get(p.sigungu) || 0) + 1);
    }
    for (const tag of p.curation?.tags || []) {
      tagMap.set(tag, (tagMap.get(tag) || 0) + 1);
    }
    for (const badge of p.themeBadges || []) {
      themeBadgeMap.set(badge, (themeBadgeMap.get(badge) || 0) + 1);
    }
    if (p.subCategory && (categoryGroup === 'ALL' || p.categoryGroup === categoryGroup)) {
      subCatMap.set(p.subCategory, (subCatMap.get(p.subCategory) || 0) + 1);
    }
  }

  const sidoOptions = Array.from(sidoMap.entries()).sort((a, b) => b[1] - a[1]);
  const sigunguOptions = Array.from(sigunguMap.entries()).sort((a, b) => b[1] - a[1]);
  const tagOptions = Array.from(tagMap.entries()).sort((a, b) => b[1] - a[1]);
  const subCatOptions = Array.from(subCatMap.entries()).sort((a, b) => b[1] - a[1]);
  const themeBadgeOptions = Array.from(themeBadgeMap.entries()).sort((a, b) => b[1] - a[1]);

  const hasActiveFilter =
    categoryGroup !== 'ALL' ||
    foodCuisine !== 'ALL' ||
    travelSubCategory !== 'ALL' ||
    sido !== 'ALL' ||
    sigungu !== 'ALL' ||
    collectionFilter !== 'ALL' ||
    boundsFilter !== null ||
    selectedTag !== 'ALL' ||
    selectedSubCategory !== 'ALL' ||
    activeListId !== 'ALL' ||
    catchtableTheme !== 'ALL' ||
    searchQuery.trim() !== '';

  const favCount = mounted ? favorites.length : 0;
  const visitedCount = mounted ? visited.length : 0;

  const renderCatchtableThemeRow = (compact = false) => {
    if (themeBadgeOptions.length === 0) return null;
    return (
      <div
        className={`pointer-events-auto no-scrollbar flex items-center gap-1 overflow-x-auto ${
          compact
            ? 'pb-0.5'
            : 'rounded-xl border border-[#FF5A36]/35 bg-[#18181C]/95 p-1 shadow-xl backdrop-blur'
        }`}
      >
        <button
          type="button"
          onClick={() => setCatchtableTheme('ALL')}
          className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
            catchtableTheme === 'ALL'
              ? 'bg-[#FF5A36] text-white'
              : compact
                ? 'border border-[#27272F] bg-[#121215] text-[#D4D4D8] hover:border-[#FF5A36]/60'
                : 'text-[#D4D4D8] hover:bg-[#25252C] hover:text-white'
          }`}
        >
          <span>캐치테이블 전체</span>
        </button>
        {themeBadgeOptions.map(([badge, count]) => {
          const active = catchtableTheme === badge;
          return (
            <button
              key={badge}
              type="button"
              onClick={() => setCatchtableTheme(active ? 'ALL' : badge)}
              className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                active
                  ? 'bg-[#FF5A36] text-white'
                  : compact
                    ? 'border border-[#27272F] bg-[#121215] text-[#D4D4D8] hover:border-[#FF5A36]/60'
                    : 'text-[#D4D4D8] hover:bg-[#25252C] hover:text-white'
              }`}
            >
              <span>{badge}</span>
              <span className={`font-mono text-[10px] ${active ? 'text-white/85' : 'text-[#A1A1AA]'}`}>
                {count}
              </span>
            </button>
          );
        })}
      </div>
    );
  };

  const showTravelSubRow =
    categoryGroup === 'TRAVEL' ||
    (travelSubCounts.ALL > 0 && travelSubCounts.ALL >= allPlaces.length * 0.5);

  const renderTravelSubRow = (compact = false) => {
    if (!showTravelSubRow || travelSubCounts.ALL === 0) return null;
    return (
      <div
        className={`pointer-events-auto no-scrollbar flex items-center gap-1 overflow-x-auto ${
          compact
            ? 'pb-0.5'
            : 'rounded-xl border border-[#38BDF8]/35 bg-[#18181C]/95 p-1 shadow-xl backdrop-blur'
        }`}
      >
        {TRAVEL_SUBCATEGORY_OPTIONS.map((opt) => {
          const count = travelSubCounts[opt.value];
          if (opt.value !== 'ALL' && count === 0) return null;
          const active = travelSubCategory === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => setTravelSubCategory(opt.value)}
              className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                active
                  ? 'bg-[#38BDF8] text-[#0B1218]'
                  : compact
                    ? 'border border-[#27272F] bg-[#121215] text-[#D4D4D8] hover:border-[#38BDF8]/60'
                    : 'text-[#D4D4D8] hover:bg-[#25252C] hover:text-white'
              }`}
            >
              <span>{opt.label}</span>
              <span className={`font-mono text-[10px] ${active ? 'text-[#0B1218]/80' : 'text-[#A1A1AA]'}`}>
                {count}
              </span>
            </button>
          );
        })}
      </div>
    );
  };

  const renderCuisineRow = (compact = false) => {
    if (categoryGroup !== 'FOOD') return null;
    return (
      <div
        className={`pointer-events-auto no-scrollbar flex items-center gap-1 overflow-x-auto ${
          compact
            ? 'pb-0.5'
            : 'rounded-xl border border-[#2D2D35] bg-[#18181C]/95 p-1 shadow-xl backdrop-blur'
        }`}
      >
        {FOOD_CUISINE_OPTIONS.map((opt) => {
          const active = foodCuisine === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => setFoodCuisine(opt.value)}
              className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                active
                  ? 'bg-[#C5F955] text-[#111113]'
                  : compact
                    ? 'border border-[#27272F] bg-[#121215] text-[#D4D4D8] hover:border-[#C5F955]/60'
                    : 'text-[#D4D4D8] hover:bg-[#25252C] hover:text-white'
              }`}
            >
              <span>{opt.label}</span>
              <span className={`font-mono text-[10px] ${active ? 'text-[#111113]/80' : 'text-[#A1A1AA]'}`}>
                {cuisineCounts[opt.value]}
              </span>
            </button>
          );
        })}
      </div>
    );
  };

  if (variant === 'floating') {
    return (
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Category pills */}
          <div className="pointer-events-auto no-scrollbar flex items-center gap-1 overflow-x-auto rounded-xl border border-[#2D2D35] bg-[#18181C]/95 p-1 shadow-xl backdrop-blur">
            {CATEGORY_FILTER_OPTIONS.map((opt) => {
              const active = categoryGroup === opt.value;
              const dotColor = opt.value !== 'ALL' ? getCategoryMeta(opt.value).color : '#C5F955';
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setCategoryGroup(opt.value)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-[#C5F955] text-[#111113]'
                      : 'text-[#D4D4D8] hover:bg-[#25252C] hover:text-white'
                  }`}
                >
                  {opt.value !== 'ALL' && (
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: active ? '#111113' : dotColor }}
                    />
                  )}
                  <span>{opt.label}</span>
                  <span className={`text-[11px] font-mono-num ${active ? 'text-[#111113]/80' : 'text-[#A1A1AA]'}`}>
                    {categoryCounts[opt.value]}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Region selectors */}
          <div className="pointer-events-auto flex items-center gap-1.5">
            <select
              value={sido}
              onChange={(e) => setSido(e.target.value)}
              aria-label="광역 지역 선택"
              className="h-9 rounded-xl border border-[#2D2D35] bg-[#18181C]/95 px-2.5 text-xs font-semibold text-[#F4F4F5] shadow-xl outline-none backdrop-blur focus:border-[#C5F955]"
            >
              <option value="ALL" className="bg-[#18181C]">권역 전체 ({allPlaces.length})</option>
              {sidoOptions.map(([name, count]) => (
                <option key={name} value={name} className="bg-[#18181C]">
                  {name} ({count})
                </option>
              ))}
            </select>

            <select
              value={sigungu}
              onChange={(e) => setSigungu(e.target.value)}
              aria-label="시군구 선택"
              className="h-9 max-w-[140px] rounded-xl border border-[#2D2D35] bg-[#18181C]/95 px-2.5 text-xs font-semibold text-[#F4F4F5] shadow-xl outline-none backdrop-blur focus:border-[#C5F955]"
            >
              <option value="ALL" className="bg-[#18181C]">시·군·구 전체</option>
              {sigunguOptions.map(([name, count]) => (
                <option key={name} value={name} className="bg-[#18181C]">
                  {name} ({count})
                </option>
              ))}
            </select>

            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetFilters}
                title="필터 초기화"
                className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#2D2D35] bg-[#18181C]/95 px-2.5 text-xs font-semibold text-[#D4D4D8] shadow-xl backdrop-blur hover:border-[#C5F955] hover:text-[#C5F955]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                초기화
              </button>
            )}
          </div>
        </div>

        {themeBadgeOptions.length > 0 && (
          <div className="flex flex-wrap gap-1.5">{renderCatchtableThemeRow(false)}</div>
        )}
        {showTravelSubRow && travelSubCounts.ALL > 0 && (
          <div className="flex flex-wrap gap-1.5">{renderTravelSubRow(false)}</div>
        )}
        {categoryGroup === 'FOOD' && <div className="inline-flex max-w-full">{renderCuisineRow(false)}</div>}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {/* Category chips on mobile drawer */}
      {variant === 'mobile' && (
        <>
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {CATEGORY_FILTER_OPTIONS.map((opt) => {
              const active = categoryGroup === opt.value;
              const dotColor = opt.value !== 'ALL' ? getCategoryMeta(opt.value).color : '#C5F955';
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setCategoryGroup(opt.value)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'border-[#C5F955] bg-[#C5F955] text-[#111113]'
                      : 'border-[#27272F] bg-[#121215] text-[#D4D4D8] hover:border-[#3A3A46]'
                  }`}
                >
                  {opt.value !== 'ALL' && (
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: active ? '#111113' : dotColor }}
                    />
                  )}
                  <span>{opt.label}</span>
                  <span className={`text-[11px] font-mono-num ${active ? 'text-[#111113]/80' : 'text-[#A1A1AA]'}`}>
                    {categoryCounts[opt.value]}
                  </span>
                </button>
              );
            })}
          </div>
          {renderCatchtableThemeRow(true)}
          {renderTravelSubRow(true)}
          {renderCuisineRow(true)}
        </>
      )}

      {/* Theme & Cuisine chips inside desktop inspector */}
      {variant === 'inspector' && (
        <>
          {renderCatchtableThemeRow(true)}
          {renderTravelSubRow(true)}
          {renderCuisineRow(true)}
        </>
      )}

      {/* Curation tag chips */}
      {tagOptions.length > 0 && (
        <div className="no-scrollbar flex items-center gap-1 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setSelectedTag('ALL')}
            className={`shrink-0 rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
              selectedTag === 'ALL'
                ? 'border-[#C5F955]/60 bg-[#C5F955]/15 text-[#C5F955]'
                : 'border-[#26262E] bg-[#121215] text-[#A1A1AA] hover:text-white'
            }`}
          >
            #전체태그
          </button>
          {tagOptions.map(([tag, count]) => {
            const active = selectedTag === tag;
            return (
              <button
                key={tag}
                type="button"
                onClick={() => setSelectedTag(active ? 'ALL' : tag)}
                className={`shrink-0 rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
                  active
                    ? 'border-[#C5F955]/60 bg-[#C5F955]/15 text-[#C5F955]'
                    : 'border-[#26262E] bg-[#121215] text-[#A1A1AA] hover:text-white'
                }`}
              >
                {tag} <span className="opacity-70">{count}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Region (mobile) + SubCategory (if enriched) + Sort + Saved/Visited */}
      <div className="flex flex-wrap items-center gap-1.5">
        {variant === 'mobile' && (
          <>
            <select
              value={sido}
              onChange={(e) => setSido(e.target.value)}
              aria-label="광역 지역 선택"
              className="h-8 rounded-lg border border-[#27272F] bg-[#121215] px-2 text-xs font-medium text-[#F4F4F5] outline-none focus:border-[#C5F955]"
            >
              <option value="ALL">권역 전체 ({allPlaces.length})</option>
              {sidoOptions.map(([name, count]) => (
                <option key={name} value={name}>
                  {name} ({count})
                </option>
              ))}
            </select>

            <select
              value={sigungu}
              onChange={(e) => setSigungu(e.target.value)}
              aria-label="시군구 선택"
              className="h-8 max-w-[130px] rounded-lg border border-[#27272F] bg-[#121215] px-2 text-xs font-medium text-[#F4F4F5] outline-none focus:border-[#C5F955]"
            >
              <option value="ALL">시·군·구 전체</option>
              {sigunguOptions.map(([name, count]) => (
                <option key={name} value={name}>
                  {name} ({count})
                </option>
              ))}
            </select>
          </>
        )}

        {subCatOptions.length > 0 && (
          <select
            value={selectedSubCategory}
            onChange={(e) => setSelectedSubCategory(e.target.value)}
            aria-label="세부 업종 필터"
            className="h-8 max-w-[145px] rounded-lg border border-[#27272F] bg-[#121215] px-2 text-xs font-medium text-[#F4F4F5] outline-none focus:border-[#C5F955]"
          >
            <option value="ALL">세부 업종 전체</option>
            {subCatOptions.map(([sub, count]) => (
              <option key={sub} value={sub}>
                {sub} ({count})
              </option>
            ))}
          </select>
        )}

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortOption)}
          aria-label="정렬 기준"
          className="h-8 rounded-lg border border-[#27272F] bg-[#121215] px-2 text-xs font-medium text-[#F4F4F5] outline-none focus:border-[#C5F955]"
        >
          <option value="latest">최신 등록순</option>
          <option value="distance">{userLocation ? '가까운 거리순' : '거리순 (위치 필요)'}</option>
          <option value="name">이름순</option>
        </select>

        <button
          type="button"
          onClick={() =>
            setCollectionFilter(
              (collectionFilter === 'FAVORITES' ? 'ALL' : 'FAVORITES') as CollectionFilter
            )
          }
          className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium transition ${
            collectionFilter === 'FAVORITES'
              ? 'border-[#FF5CA8]/60 bg-[#FF5CA8]/15 text-[#FF7AB8]'
              : 'border-[#27272F] bg-[#121215] text-[#A1A1AA] hover:text-white'
          }`}
        >
          <Bookmark className="h-3.5 w-3.5" />
          <span>찜 {favCount > 0 ? favCount : ''}</span>
        </button>

        <button
          type="button"
          onClick={() =>
            setCollectionFilter(
              (collectionFilter === 'VISITED' ? 'ALL' : 'VISITED') as CollectionFilter
            )
          }
          className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium transition ${
            collectionFilter === 'VISITED'
              ? 'border-[#C5F955]/60 bg-[#C5F955]/15 text-[#C5F955]'
              : 'border-[#27272F] bg-[#121215] text-[#A1A1AA] hover:text-white'
          }`}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>방문 {visitedCount > 0 ? visitedCount : ''}</span>
        </button>

        {hasActiveFilter && (
          <button
            type="button"
            onClick={resetFilters}
            className="ml-auto inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-[#A1A1AA] hover:bg-[#23232A] hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            초기화
          </button>
        )}
      </div>
    </div>
  );
}
