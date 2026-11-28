'use client';

import { CheckCircle2, ExternalLink, Loader2, Play, RotateCcw, ShieldAlert, Square, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { getAuditKey, resolvePlaceAudit } from '@/lib/categories';
import { useAppStore } from '@/store/useAppStore';
import { AuditRecord, Place } from '@/types/place';

interface EventAuditPanelProps {
  allPlaces: Place[];
  auditRecords: Record<string, AuditRecord>;
  onAuditRecordsUpdate: (nextRecords: Record<string, AuditRecord>) => void;
  onManualAudit: (place: Place, status: 'OPEN' | 'CLOSED') => Promise<void>;
  onSelectOnMap: (place: Place) => void;
  onClose: () => void;
}

const BATCH_SIZE = 15;

export default function EventAuditPanel({
  allPlaces,
  auditRecords,
  onAuditRecordsUpdate,
  onManualAudit,
  onSelectOnMap,
  onClose,
}: EventAuditPanelProps) {
  const { hideClosed, setHideClosed } = useAppStore();
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const summary = useMemo(() => {
    let openCount = 0;
    let closedCount = 0;
    let suspectCount = 0;
    let uncheckedCount = 0;
    const closedList: Array<{ place: Place; record: AuditRecord }> = [];
    const uncheckedList: Place[] = [];

    for (const place of allPlaces) {
      const rec = resolvePlaceAudit(place, auditRecords);
      if (!rec) {
        uncheckedCount += 1;
        uncheckedList.push(place);
      } else if (rec.status === 'CLOSED') {
        closedCount += 1;
        closedList.push({ place, record: rec });
      } else if (rec.status === 'SUSPECT') {
        suspectCount += 1;
        uncheckedList.push(place);
      } else {
        openCount += 1;
      }
    }

    return {
      openCount,
      closedCount,
      suspectCount,
      uncheckedCount,
      closedList,
      uncheckedList,
    };
  }, [allPlaces, auditRecords]);

  const runBatchAudit = async (recheckAll = false) => {
    const targets = recheckAll ? allPlaces : summary.uncheckedList;
    if (targets.length === 0) return;

    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    setErrorMsg(null);
    setProgress({ done: 0, total: targets.length });

    try {
      for (let i = 0; i < targets.length; i += BATCH_SIZE) {
        if (controller.signal.aborted) break;
        const slice = targets.slice(i, i + BATCH_SIZE);
        const res = await fetch('/api/audit-places', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            places: slice.map((p) => ({
              auditKey: getAuditKey(p),
              naverSid: p.naverSid,
              name: p.name,
              lat: p.lat,
              lng: p.lng,
              available: p.available,
              mismatchDetails: p.mismatchDetails,
            })),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || '일괄 점검 중 오류가 발생했습니다.');
        }
        if (data?.records) {
          onAuditRecordsUpdate(data.records as Record<string, AuditRecord>);
        }
        setProgress({ done: Math.min(i + slice.length, targets.length), total: targets.length });
      }
    } catch (err: unknown) {
      if ((err as Error)?.name !== 'AbortError') {
        setErrorMsg(err instanceof Error ? err.message : '점검 중 오류가 발생했습니다.');
      }
    } finally {
      setRunning(false);
      abortRef.current = null;
    }
  };

  const stopAudit = () => {
    abortRef.current?.abort();
    setRunning(false);
  };

  const pct = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <div className="rounded-2xl border border-[#FBBF24]/45 bg-[#16161A]/96 p-4 text-[#F4F4F5] shadow-2xl backdrop-blur">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FBBF24]/15 text-[#FBBF24]">
            <ShieldAlert className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-[#F4F4F5]">일괄 폐업 · 미등록 점검</h3>
            <p className="text-[11px] text-[#A1A1AA]">
              점검 결과는 서버에 저장되어 모든 기기에 공유됩니다.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            if (running) stopAudit();
            onClose();
          }}
          className="inline-flex items-center gap-1 rounded-lg border border-[#2B2B33] bg-[#1E1E24] px-2 py-1 text-[11px] font-medium text-[#A1A1AA] hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
          닫기
        </button>
      </div>

      {/* Summary Counts */}
      <div className="mt-3 grid grid-cols-3 gap-1.5 text-center text-[11px]">
        <div className="rounded-lg border border-[#26262E] bg-[#121215] px-2 py-2">
          <div className="text-[10px] text-[#A1A1AA]">정상 확인</div>
          <div className="mt-0.5 font-mono text-xs font-bold text-[#C5F955]">
            {summary.openCount}
          </div>
        </div>
        <div className="rounded-lg border border-red-500/35 bg-red-500/10 px-2 py-2">
          <div className="text-[10px] text-red-300">폐업·미존재</div>
          <div className="mt-0.5 font-mono text-xs font-bold text-red-300">
            {summary.closedCount}
          </div>
        </div>
        <div className="rounded-lg border border-[#26262E] bg-[#121215] px-2 py-2">
          <div className="text-[10px] text-[#A1A1AA]">미점검</div>
          <div className="mt-0.5 font-mono text-xs font-bold text-[#F4F4F5]">
            {summary.uncheckedCount + summary.suspectCount}
          </div>
        </div>
      </div>

      {/* Hide closed toggle */}
      <div className="mt-2.5 flex items-center justify-between rounded-xl border border-[#26262E] bg-[#121215] px-3 py-2 text-xs">
        <span className="font-medium text-[#D4D4D8]">폐업·미존재 의심 장소 숨기기</span>
        <button
          type="button"
          onClick={() => setHideClosed(!hideClosed)}
          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold transition ${
            hideClosed
              ? 'bg-[#C5F955] text-[#111113]'
              : 'border border-[#3A3A44] bg-[#1E1E24] text-[#A1A1AA]'
          }`}
        >
          {hideClosed ? '숨김 ON' : '표시 중'}
        </button>
      </div>

      {/* Progress Bar */}
      {running && (
        <div className="mt-2.5 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#C5F955]">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Loader2 className="h-3 w-3 animate-spin" />
              네이버 플레이스 실시간 점검 중...
            </span>
            <span className="font-mono">
              {progress.done} / {progress.total} ({pct}%)
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#24242C]">
            <div className="h-full bg-[#C5F955] transition-all duration-200" style={{ width: `${pct}%` }} />
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="mt-2 rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-300">
          {errorMsg}
        </div>
      )}

      {/* Batch Action Buttons */}
      <div className="mt-2.5 flex gap-2">
        {running ? (
          <button
            type="button"
            onClick={stopAudit}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-500/45 bg-red-500/15 py-2 text-xs font-bold text-red-300 hover:bg-red-500/25"
          >
            <Square className="h-3.5 w-3.5 fill-current" />
            점검 중지
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={summary.uncheckedCount + summary.suspectCount === 0}
              onClick={() => void runBatchAudit(false)}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#C5F955] py-2 text-xs font-extrabold text-[#111113] transition hover:opacity-90 disabled:opacity-45"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              미점검 일괄 점검 ({summary.uncheckedCount + summary.suspectCount})
            </button>
            <button
              type="button"
              onClick={() => void runBatchAudit(true)}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#2D2D36] bg-[#1E1E24] px-3 py-2 text-xs font-semibold text-[#D4D4D8] hover:border-[#C5F955]"
              title="전체 장소 처음부터 다시 점검"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              전체 재점검
            </button>
          </>
        )}
      </div>

      {/* Closed Places List */}
      {summary.closedList.length > 0 && (
        <div className="mt-3 space-y-1.5">
          <div className="text-[11px] font-bold text-red-300">
            폐업·미존재 의심 목록 ({summary.closedList.length}곳)
          </div>
          <div className="studio-scroll max-h-36 space-y-1 overflow-y-auto pr-1">
            {summary.closedList.map(({ place, record }) => (
              <div
                key={place.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-red-500/25 bg-[#121215] px-2.5 py-1.5 text-[11px]"
              >
                <button
                  type="button"
                  onClick={() => onSelectOnMap(place)}
                  className="min-w-0 flex-1 text-left hover:text-[#C5F955]"
                >
                  <div className="truncate font-bold text-[#F4F4F5]">{place.name}</div>
                  <div className="truncate text-[10px] text-red-300/90">
                    {record.reason || '폐업/미존재'}
                  </div>
                </button>
                <div className="flex shrink-0 items-center gap-1">
                  <a
                    href={place.links.naverPlace}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded border border-[#2D2D35] bg-[#1E1E24] p-1 text-[#A1A1AA] hover:text-white"
                    title="네이버 플레이스에서 확인"
                  >
                    <ExternalLink className="h-3 w-3" />
                  </a>
                  <button
                    type="button"
                    onClick={() => void onManualAudit(place, 'OPEN')}
                    className="inline-flex items-center gap-0.5 rounded border border-[#C5F955]/40 bg-[#C5F955]/10 px-1.5 py-1 text-[10px] font-bold text-[#C5F955] hover:bg-[#C5F955]/20"
                    title="정상 영업 장소로 복구"
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    복구
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
