'use client';

import { ChevronDown, ChevronUp, List, X } from 'lucide-react';
import { useRef } from 'react';
import { useAppStore } from '@/store/useAppStore';
import { AuditRecord, Place, SheetSnap } from '@/types/place';
import PlaceDetail from './PlaceDetail';
import PlaceList, { PlaceWithDistance } from './PlaceList';

interface MobileBottomSheetProps {
  items: PlaceWithDistance[];
  allPlaces: Place[];
  selectedPlace: Place | null;
  mounted: boolean;
  shareThemeId?: string;
  auditRecords?: Record<string, AuditRecord>;
  onManualAudit?: (place: Place, status: 'OPEN' | 'CLOSED') => Promise<void>;
  onToast: (message: string) => void;
}

const SNAP_HEIGHT: Record<Exclude<SheetSnap, 'closed'>, string> = {
  half: '48dvh',
  full: '80dvh',
};

export default function MobileBottomSheet({
  items,
  allPlaces,
  selectedPlace,
  mounted,
  shareThemeId,
  auditRecords,
  onManualAudit,
  onToast,
}: MobileBottomSheetProps) {
  const { sheetSnap, setSheetSnap, selectPlace } = useAppStore();
  const dragStartY = useRef<number | null>(null);

  const cycleSnapUp = () => {
    if (sheetSnap === 'closed') setSheetSnap('half');
    else if (sheetSnap === 'half') setSheetSnap('full');
  };

  const cycleSnapDown = () => {
    if (sheetSnap === 'full') setSheetSnap('half');
    else if (sheetSnap === 'half') setSheetSnap('closed');
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    dragStartY.current = e.touches[0]?.clientY ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (dragStartY.current === null) return;
    const endY = e.changedTouches[0]?.clientY ?? dragStartY.current;
    const delta = endY - dragStartY.current;
    dragStartY.current = null;
    if (delta < -35) cycleSnapUp();
    else if (delta > 35) cycleSnapDown();
  };

  if (sheetSnap === 'closed') {
    return (
      <button
        type="button"
        onClick={() => setSheetSnap('half')}
        className="fixed bottom-[58px] left-1/2 z-30 inline-flex max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-2 rounded-full border border-[#2D2D35] bg-[#18181D]/95 px-4 py-2 text-xs font-bold text-[#F4F4F5] shadow-2xl backdrop-blur transition hover:border-[#C5F955] active:scale-[0.98] lg:hidden"
      >
        <List className="h-3.5 w-3.5 shrink-0 text-[#C5F955]" />
        <span className="truncate">
          {selectedPlace
            ? `${selectedPlace.name} · 상세 열기`
            : `목록 열기 · ${items.length}곳`}
        </span>
        <ChevronUp className="h-3.5 w-3.5 shrink-0 text-[#C5F955]" />
      </button>
    );
  }

  return (
    <div
      className="fixed inset-x-0 bottom-12 z-30 flex flex-col rounded-t-2xl border-t border-[#2A2A32] bg-[#16161A] shadow-[0_-10px_30px_rgba(0,0,0,0.45)] transition-[height] duration-300 ease-out lg:hidden"
      style={{ height: SNAP_HEIGHT[sheetSnap] }}
    >
      {/* Drag handle & controls */}
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="touch-none flex shrink-0 flex-col items-center rounded-t-2xl border-b border-[#25252B] bg-[#18181D] px-4 pb-2.5 pt-2"
      >
        <div className="h-1 w-10 rounded-full bg-[#3A3A44]" />
        <div className="mt-2 flex w-full items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5 text-xs font-bold text-[#F4F4F5]">
            <List className="h-3.5 w-3.5 shrink-0 text-[#C5F955]" />
            {selectedPlace ? (
              <span className="truncate">{selectedPlace.name}</span>
            ) : (
              <span>검색 결과 {items.length}곳</span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSheetSnap(sheetSnap === 'half' ? 'full' : 'half')}
              className="inline-flex items-center gap-1 rounded-lg border border-[#2D2D35] bg-[#121215] px-2 py-1 text-[11px] font-semibold text-[#D4D4D8] hover:border-[#C5F955]"
              aria-label={sheetSnap === 'half' ? '목록 전체 펼치기' : '목록 축소'}
            >
              {sheetSnap === 'half' ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  <span>전체</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  <span>축소</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSheetSnap('closed')}
              className="inline-flex items-center gap-1 rounded-lg border border-[#2D2D35] bg-[#121215] px-2.5 py-1 text-[11px] font-semibold text-[#C5F955] hover:border-[#C5F955]"
              aria-label="목록 접기"
            >
              <X className="h-3.5 w-3.5" />
              <span>목록 접기</span>
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="studio-scroll min-h-0 flex-1 overflow-y-auto">
        {selectedPlace ? (
          <PlaceDetail
            place={selectedPlace}
            allPlaces={allPlaces}
            mounted={mounted}
            shareThemeId={shareThemeId}
            auditRecords={auditRecords}
            onManualAudit={onManualAudit}
            onClose={() => selectPlace(null)}
            onToast={onToast}
          />
        ) : (
          <div className="p-3 pb-8">
            <PlaceList items={items} mounted={mounted} auditRecords={auditRecords} />
          </div>
        )}
      </div>
    </div>
  );
}
