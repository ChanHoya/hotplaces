'use client';

import { Dices, MapPin, RefreshCw, Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import { getCategoryMeta } from '@/lib/categories';
import { formatDistance, getNearbyCompanionPlaces } from '@/lib/geo';
import { Place } from '@/types/place';

interface EventCoursePanelProps {
  candidates: Place[];
  allPlaces: Place[];
  onSelectOnMap: (place: Place) => void;
  onClose: () => void;
}

function pickRandomIndex(length: number): number {
  if (length <= 0) return -1;
  return Math.floor(Math.random() * length);
}

export default function EventCoursePanel({
  candidates,
  allPlaces,
  onSelectOnMap,
  onClose,
}: EventCoursePanelProps) {
  const [pickedIndex, setPickedIndex] = useState<number>(() =>
    pickRandomIndex(candidates.length)
  );
  const [spinNonce, setSpinNonce] = useState(0);

  const picked =
    pickedIndex >= 0 && pickedIndex < candidates.length
      ? candidates[pickedIndex]
      : candidates[0] ?? null;

  const reroll = () => {
    setSpinNonce((n) => n + 1);
    if (candidates.length <= 1) {
      setPickedIndex(0);
      return;
    }
    let next = pickRandomIndex(candidates.length);
    if (next === pickedIndex) {
      next = (next + 1) % candidates.length;
    }
    setPickedIndex(next);
  };

  const companion = picked ? getNearbyCompanionPlaces(picked, allPlaces, 15, 1)[0] : undefined;
  const meta = picked ? getCategoryMeta(picked.categoryGroup) : null;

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
              현재 필터({candidates.length}곳) 기준 무작위 추천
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

      {!picked || !meta ? (
        <div className="mt-3 rounded-xl border border-[#26262E] bg-[#121215] p-4 text-center text-xs text-[#A1A1AA]">
          현재 필터 조건에 해당하는 장소가 없습니다. 필터를 완화해 주세요.
        </div>
      ) : (
        <div key={spinNonce} className="mt-3 space-y-2.5">
          {/* 3-Reel Summary Strip */}
          <div className="grid grid-cols-3 gap-1.5 text-[11px]">
            <div className="rounded-lg border border-[#26262E] bg-[#121215] px-2.5 py-2">
              <div className="text-[10px] text-[#A1A1AA]">1. 권역</div>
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
              <div className="text-[10px] text-[#C5F955]">2. 메인 스팟</div>
              <div className="mt-0.5 truncate font-bold text-white">{picked.name}</div>
            </button>

            <button
              type="button"
              disabled={!companion}
              onClick={() => companion && onSelectOnMap(companion.place)}
              className={`rounded-lg border px-2.5 py-2 text-left transition ${
                companion
                  ? 'cursor-pointer border-[#FF5CA8]/45 bg-[#FF5CA8]/10 hover:border-[#FF5CA8] hover:bg-[#FF5CA8]/20'
                  : 'border-[#26262E] bg-[#121215] opacity-70'
              }`}
              title={companion ? `${companion.place.name} 위치로 이동` : undefined}
            >
              <div className="text-[10px] text-[#FF7AB8]">3. 연계 스팟</div>
              <div className="mt-0.5 truncate font-bold text-[#F4F4F5]">
                {companion ? companion.place.name : '단독 코스'}
              </div>
            </button>
          </div>

          <div className="rounded-xl border border-[#26262E] bg-[#121215] p-3">
            <button
              type="button"
              onClick={() => onSelectOnMap(picked)}
              className="w-full cursor-pointer text-left group"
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

            {companion && (
              <button
                type="button"
                onClick={() => onSelectOnMap(companion.place)}
                className="mt-2 flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-[#2A2A34] bg-[#18181D] px-2.5 py-1.5 text-left text-[11px] text-[#FF7AB8] transition hover:border-[#FF5CA8]"
              >
                <span className="flex min-w-0 items-center gap-1">
                  <Sparkles className="h-3 w-3 shrink-0" />
                  <span className="truncate">
                    {formatDistance(companion.distanceKm)} 거리: {companion.place.name} ({companion.place.category})
                  </span>
                </span>
                <span className="shrink-0 text-[10px] font-bold text-[#FF7AB8]">지도 보기 →</span>
              </button>
            )}
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={reroll}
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
                onClick={() => onSelectOnMap(companion.place)}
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
