'use client';

import { Award, CheckCircle2, X } from 'lucide-react';
import { useMemo } from 'react';
import { useAppStore } from '@/store/useAppStore';
import { Place } from '@/types/place';

interface EventStampPanelProps {
  allPlaces: Place[];
  mounted: boolean;
  onClose: () => void;
}

export default function EventStampPanel({
  allPlaces,
  mounted,
  onClose,
}: EventStampPanelProps) {
  const {
    visited,
    visitedDates,
    setCollectionFilter,
    setStudioMode,
    selectPlace,
  } = useAppStore();

  const visitedSet = useMemo(() => new Set(mounted ? visited : []), [mounted, visited]);
  const totalCount = allPlaces.length;
  const visitedCount = visitedSet.size;
  const pct = totalCount > 0 ? Math.round((visitedCount / totalCount) * 100) : 0;

  const regionStats = useMemo(() => {
    const map = new Map<string, { total: number; done: number }>();
    for (const p of allPlaces) {
      const key = `${p.sido} ${p.sigungu}`;
      const entry = map.get(key) ?? { total: 0, done: 0 };
      entry.total += 1;
      if (visitedSet.has(p.id)) entry.done += 1;
      map.set(key, entry);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1].done - a[1].done || b[1].total - a[1].total)
      .slice(0, 6);
  }, [allPlaces, visitedSet]);

  const recentVisited = useMemo(() => {
    if (!mounted) return [];
    const byId = new Map(allPlaces.map((p) => [p.id, p]));
    return [...visited]
      .reverse()
      .map((id) => byId.get(id))
      .filter((p): p is Place => Boolean(p))
      .slice(0, 4);
  }, [allPlaces, visited, mounted]);

  return (
    <div className="rounded-2xl border border-[#C5F955]/45 bg-[#16161A]/96 p-4 text-[#F4F4F5] shadow-2xl backdrop-blur">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#C5F955]/15 text-[#C5F955]">
            <Award className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-[#F4F4F5]">선택 이벤트 · 수도권 도장깨기 패스포트</h3>
            <p className="text-[11px] text-[#A1A1AA]">
              전체 {totalCount}곳 중 <strong className="text-[#C5F955]">{visitedCount}곳</strong> 정복 ({pct}%)
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 rounded-lg border border-[#2B2B33] bg-[#1E1E24] px-2 py-1 text-[11px] font-medium text-[#A1A1AA] hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
          닫기
        </button>
      </div>

      {/* Overall Progress */}
      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#24242C]">
        <div
          className="h-full rounded-full bg-[#C5F955] transition-all duration-300"
          style={{ width: `${Math.max(visitedCount > 0 ? 4 : 0, pct)}%` }}
        />
      </div>

      {/* Top 6 Region Progress */}
      <div className="mt-3 grid grid-cols-2 gap-1.5">
        {regionStats.map(([label, stat]) => {
          const rPct = stat.total > 0 ? Math.round((stat.done / stat.total) * 100) : 0;
          return (
            <div key={label} className="rounded-lg border border-[#26262E] bg-[#121215] px-2.5 py-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="truncate font-semibold text-[#E4E4E7]">{label}</span>
                <span className="font-mono-num text-[10px] text-[#C5F955]">
                  {stat.done}/{stat.total}
                </span>
              </div>
              <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[#24242C]">
                <div className="h-full bg-[#C5F955]" style={{ width: `${rPct}%` }} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Recent Stamped Places */}
      {recentVisited.length > 0 ? (
        <div className="mt-3 space-y-1">
          <div className="text-[10px] font-semibold text-[#A1A1AA]">최근 방문 스탬프</div>
          <div className="grid grid-cols-2 gap-1.5">
            {recentVisited.map((place) => (
              <button
                key={place.id}
                type="button"
                onClick={() => selectPlace(place.id, { lat: place.lat, lng: place.lng, zoom: 14 })}
                className="flex items-center justify-between gap-1 rounded-lg border border-[#26262E] bg-[#121215] px-2 py-1.5 text-left hover:border-[#C5F955]"
              >
                <span className="truncate text-[11px] font-semibold text-[#F4F4F5]">
                  {place.name}
                </span>
                <span className="shrink-0 text-[10px] text-[#C5F955]">
                  {visitedDates[place.id] || '방문'}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <p className="mt-3 text-[11px] text-[#A1A1AA]">
          아직 찍은 스탬프가 없습니다. 장소 상세에서 &ldquo;방문 체크&rdquo;를 눌러보세요.
        </p>
      )}

      <button
        type="button"
        onClick={() => {
          setCollectionFilter('VISITED');
          setStudioMode('saved');
        }}
        className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#C5F955] py-2 text-xs font-bold text-[#111113] transition hover:opacity-90"
      >
        <CheckCircle2 className="h-3.5 w-3.5" />
        방문한 곳만 지도에 표시
      </button>
    </div>
  );
}
