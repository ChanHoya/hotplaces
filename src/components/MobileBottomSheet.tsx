'use client';

import { ChevronDown, ChevronUp, List } from 'lucide-react';
import { useRef } from 'react';
import { useAppStore } from '@/store/useAppStore';
import { Place, SheetSnap } from '@/types/place';
import PlaceDetail from './PlaceDetail';
import PlaceList, { PlaceWithDistance } from './PlaceList';

interface MobileBottomSheetProps {
  items: PlaceWithDistance[];
  allPlaces: Place[];
  selectedPlace: Place | null;
  mounted: boolean;
  shareThemeId?: string;
  onToast: (message: string) => void;
}

const SNAP_HEIGHT: Record<SheetSnap, string> = {
  peek: '96px',
  half: '46dvh',
  full: '78dvh',
};

export default function MobileBottomSheet({
  items,
  allPlaces,
  selectedPlace,
  mounted,
  shareThemeId,
  onToast,
}: MobileBottomSheetProps) {
  const { sheetSnap, setSheetSnap, selectPlace } = useAppStore();
  const dragStartY = useRef<number | null>(null);

  const cycleSnapUp = () => {
    if (sheetSnap === 'peek') setSheetSnap('half');
    else if (sheetSnap === 'half') setSheetSnap('full');
  };

  const cycleSnapDown = () => {
    if (sheetSnap === 'full') setSheetSnap('half');
    else if (sheetSnap === 'half') setSheetSnap('peek');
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

  return (
    <div
      className="fixed inset-x-0 bottom-12 z-30 flex flex-col rounded-t-2xl border-t border-[#2A2A32] bg-[#16161A] shadow-[0_-10px_30px_rgba(0,0,0,0.45)] transition-[height] duration-300 ease-out lg:hidden"
      style={{ height: SNAP_HEIGHT[sheetSnap] }}
    >
      {/* Drag handle */}
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="touch-none flex shrink-0 flex-col items-center rounded-t-2xl border-b border-[#25252B] bg-[#18181D] px-4 pb-2.5 pt-2"
      >
        <div className="h-1 w-10 rounded-full bg-[#3A3A44]" />
        <div className="mt-2 flex w-full items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#F4F4F5]">
            <List className="h-3.5 w-3.5 text-[#C5F955]" />
            {selectedPlace ? (
              <span className="max-w-[200px] truncate">{selectedPlace.name}</span>
            ) : (
              <span>검색 결과 {items.length}곳</span>
            )}
          </div>

          <div className="flex items-center gap-1">
            {sheetSnap !== 'peek' && (
              <button
                type="button"
                onClick={cycleSnapDown}
                className="rounded-md border border-[#2D2D35] bg-[#121215] px-2 py-1 text-[11px] font-medium text-[#A1A1AA]"
                aria-label="시트 내리기"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            )}
            {sheetSnap !== 'full' && (
              <button
                type="button"
                onClick={cycleSnapUp}
                className="rounded-md border border-[#2D2D35] bg-[#121215] px-2 py-1 text-[11px] font-medium text-[#A1A1AA]"
                aria-label="시트 올리기"
              >
                <ChevronUp className="h-3.5 w-3.5" />
              </button>
            )}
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
            onClose={() => selectPlace(null)}
            onToast={onToast}
          />
        ) : (
          <div className="p-3 pb-8">
            <PlaceList items={items} mounted={mounted} />
          </div>
        )}
      </div>
    </div>
  );
}
