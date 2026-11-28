'use client';

import { Dices, Maximize2, MapPin, Navigation, RefreshCw, Sparkles, X } from 'lucide-react';
import { getCategoryMeta } from '@/lib/categories';
import { buildTwoPointDirections, estimateDriveMinutes, formatDistance } from '@/lib/geo';
import { CourseRoute, Place } from '@/types/place';

interface EventCoursePanelProps {
  courseRoute: CourseRoute | null;
  candidateCount: number;
  onReroll: () => void;
  onFitCourse: () => void;
  onSelectOnMap: (place: Place) => void;
  onClose: () => void;
}

export default function EventCoursePanel({
  courseRoute,
  candidateCount,
  onReroll,
  onFitCourse,
  onSelectOnMap,
  onClose,
}: EventCoursePanelProps) {
  const picked = courseRoute?.main ?? null;
  const companion = courseRoute?.companion ?? null;
  const distanceKm = courseRoute?.distanceKm;
  const meta = picked ? getCategoryMeta(picked.categoryGroup) : null;
  const estMin = typeof distanceKm === 'number' ? estimateDriveMinutes(distanceKm) : null;
  const routeLinks = picked && companion ? buildTwoPointDirections(picked, companion) : null;

  return (
    <div className="rounded-2xl border border-[#C5F955]/45 bg-[#16161A]/96 p-4 text-[#F4F4F5] shadow-2xl backdrop-blur">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#C5F955]/15 text-[#C5F955]">
            <Dices className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-[#F4F4F5]">선택 이벤트 · 3릴 드라이브 코스 뽑기</h3>
            <p className="text-[11px] text-[#A1A1AA]">
              현재 필터({candidateCount}곳) 기준 무작위 추천
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {picked && (
            <button
              type="button"
              onClick={onFitCourse}
              className="inline-flex items-center gap-1 rounded-lg border border-[#2B2B33] bg-[#1E1E24] px-2 py-1 text-[11px] font-semibold text-[#C5F955] hover:border-[#C5F955]"
              title="메인·연계 스팟을 지도 한눈에 맞추기"
            >
              <Maximize2 className="h-3 w-3" />
              한눈에
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-lg border border-[#2B2B33] bg-[#1E1E24] px-2 py-1 text-[11px] font-medium text-[#A1A1AA] hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
            닫기
          </button>
        </div>
      </div>

      {!picked || !meta ? (
        <div className="mt-3 rounded-xl border border-[#26262E] bg-[#121215] p-4 text-center text-xs text-[#A1A1AA]">
          현재 필터 조건에 해당하는 장소가 없습니다. 필터를 완화해 주세요.
        </div>
      ) : (
        <div key={courseRoute?.fitNonce} className="mt-3 space-y-2.5">
          {/* 3-Reel Summary Strip */}
          <div className="grid grid-cols-3 gap-1.5 text-[11px]">
            <div className="rounded-lg border border-[#26262E] bg-[#121215] px-2.5 py-2">
              <div className="text-[10px] text-[#A1A1AA]">권역</div>
              <div className="mt-0.5 truncate font-bold text-[#F4F4F5]">
                {picked.sido} {picked.sigungu}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onSelectOnMap(picked)}
              className="cursor-pointer rounded-lg border border-[#C5F955]/45 bg-[#C5F955]/10 px-2.5 py-2 text-left transition hover:border-[#C5F955] hover:bg-[#C5F955]/20"
              title={`${picked.name} 위치로 이동`}
            >
              <div className="text-[10px] font-bold text-[#C5F955]">1 · 메인 스팟</div>
              <div className="mt-0.5 truncate font-bold text-white">{picked.name}</div>
            </button>

            <button
              type="button"
              disabled={!companion}
              onClick={() => companion && onSelectOnMap(companion)}
              className={`rounded-lg border px-2.5 py-2 text-left transition ${
                companion
                  ? 'cursor-pointer border-[#FF5CA8]/45 bg-[#FF5CA8]/10 hover:border-[#FF5CA8] hover:bg-[#FF5CA8]/20'
                  : 'border-[#26262E] bg-[#121215] opacity-70'
              }`}
              title={companion ? `${companion.name} 위치로 이동` : undefined}
            >
              <div className="text-[10px] font-bold text-[#FF7AB8]">2 · 연계 스팟</div>
              <div className="mt-0.5 truncate font-bold text-[#F4F4F5]">
                {companion ? companion.name : '단독 코스'}
              </div>
            </button>
          </div>

          <div className="rounded-xl border border-[#26262E] bg-[#121215] p-3">
            <button
              type="button"
              onClick={() => onSelectOnMap(picked)}
              className="group w-full cursor-pointer text-left"
            >
              <div className="flex items-center gap-1.5">
                <span
                  className="rounded-md border px-1.5 py-0.5 text-[10px] font-bold"
                  style={{
                    backgroundColor: meta.bgTint,
                    color: meta.textColor,
                    borderColor: meta.borderColor,
                  }}
                >
                  {picked.subCategory || picked.category}
                </span>
                <span className="truncate text-xs font-bold text-white group-hover:text-[#C5F955]">
                  {picked.name}
                </span>
              </div>
              <p className="mt-1 flex items-center gap-1 text-[11px] text-[#A1A1AA]">
                <MapPin className="h-3 w-3 shrink-0" />
                <span className="truncate">{picked.address}</span>
              </p>
            </button>

            {companion && typeof distanceKm === 'number' && (
              <div className="mt-2 space-y-1.5">
                <button
                  type="button"
                  onClick={() => onSelectOnMap(companion)}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-[#2A2A34] bg-[#18181D] px-2.5 py-1.5 text-left text-[11px] text-[#FF7AB8] transition hover:border-[#FF5CA8]"
                >
                  <span className="flex min-w-0 items-center gap-1">
                    <Sparkles className="h-3 w-3 shrink-0" />
                    <span className="truncate">
                      직선 {formatDistance(distanceKm)} · 차로 약 {estMin}분 → {companion.name}
                    </span>
                  </span>
                  <span className="shrink-0 text-[10px] font-bold text-[#FF7AB8]">상세 →</span>
                </button>

                {routeLinks && (
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#A1A1AA]">
                      <Navigation className="h-3 w-3 text-[#C5F955]" />
                      1→2 경로:
                    </span>
                    <a
                      href={routeLinks.kakaoCar}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-md border border-[#2D2D36] bg-[#18181D] px-2 py-1 font-semibold text-[#FBBF24] hover:border-[#FBBF24]"
                    >
                      카카오 길찾기
                    </a>
                    <a
                      href={routeLinks.naverCar}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-md border border-[#2D2D36] bg-[#18181D] px-2 py-1 font-semibold text-[#C5F955] hover:border-[#C5F955]"
                    >
                      네이버 길찾기
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onReroll}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#2D2D36] bg-[#1E1E24] py-2 text-xs font-semibold text-[#F4F4F5] transition hover:border-[#C5F955]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              다시 돌리기
            </button>
            <button
              type="button"
              onClick={() => onSelectOnMap(picked)}
              className="inline-flex flex-1 items-center justify-center rounded-xl bg-[#C5F955] py-2 text-xs font-bold text-[#111113] transition hover:opacity-90"
            >
              {companion ? '메인 보기' : '지도에서 보기'}
            </button>
            {companion && (
              <button
                type="button"
                onClick={() => onSelectOnMap(companion)}
                className="inline-flex flex-1 items-center justify-center rounded-xl border border-[#FF5CA8]/50 bg-[#FF5CA8]/15 py-2 text-xs font-bold text-[#FF7AB8] transition hover:bg-[#FF5CA8]/25"
              >
                연계 스팟 보기
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
