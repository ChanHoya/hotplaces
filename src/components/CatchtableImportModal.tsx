'use client';

import { FileUp, Loader2, UtensilsCrossed, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PlacesDataset } from '@/types/place';

interface CatchtableImportModalProps {
  open: boolean;
  onClose: () => void;
  onImported: (dataset: PlacesDataset, addedCount: number, failed: string[]) => void;
}

const DEFAULT_BADGE_PRESETS = ['흑백요리사', '미쉐린 스타', '빕 구르망', '블루리본'];

const SAMPLE_PLACEHOLDER = `비아톨레도 파스타바, 서울 용산구, 흑백요리사, 권성준 셰프
밍글스, 서울 강남구, 미쉐린 스타;블루리본, 강민구 셰프
해목, 부산 해운대구, 빕 구르망`;

export default function CatchtableImportModal({
  open,
  onClose,
  onImported,
}: CatchtableImportModalProps) {
  const [selectedBadges, setSelectedBadges] = useState<string[]>(['흑백요리사']);
  const [customBadge, setCustomBadge] = useState('');
  const [textInput, setTextInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [failedList, setFailedList] = useState<string[]>([]);

  const rowLines = useMemo(() => {
    return textInput
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'))
      .filter((l, idx) => {
        if (idx !== 0) return true;
        const firstCol = l.split(/[\t,|]/)[0]?.trim() || '';
        return !/^(상호|상호명|이름|매장명|식당명|name)$/i.test(firstCol.replace(/\s+/g, ''));
      });
  }, [textInput]);

  if (!open) return null;

  const toggleBadge = (badge: string) => {
    setSelectedBadges((prev) =>
      prev.includes(badge) ? prev.filter((b) => b !== badge) : [...prev, badge]
    );
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      setTextInput((prev) => (prev.trim() ? `${prev.trim()}\n${content}` : content));
      setError(null);
    } catch {
      setError('CSV/텍스트 파일을 읽지 못했습니다.');
    }
    e.target.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rowLines.length === 0) {
      setError('등록할 업소 목록을 입력하거나 CSV 파일을 선택해 주세요.');
      return;
    }

    const defaultThemeBadges = Array.from(
      new Set([
        ...selectedBadges,
        ...customBadge
          .split(/[;/,|]/)
          .map((s) => s.trim())
          .filter(Boolean),
      ])
    );

    setLoading(true);
    setError(null);
    setFailedList([]);

    const CHUNK_SIZE = 40;
    let totalAdded = 0;
    const allFailed: string[] = [];
    let latestDataset: PlacesDataset | null = null;

    try {
      for (let i = 0; i < rowLines.length; i += CHUNK_SIZE) {
        const chunk = rowLines.slice(i, i + CHUNK_SIZE);
        setProgressText(
          `카카오맵 위치 변환 중... (${Math.min(i + chunk.length, rowLines.length)} / ${rowLines.length})`
        );

        const res = await fetch('/api/catchtable', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: chunk.join('\n'),
            defaultThemeBadges:
              defaultThemeBadges.length > 0 ? defaultThemeBadges : ['캐치테이블'],
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || '캐치테이블 일괄 등록 중 오류가 발생했습니다.');
        }

        latestDataset = data.dataset as PlacesDataset;
        totalAdded += Number(data.addedCount || 0);
        if (Array.isArray(data.failed)) {
          allFailed.push(...(data.failed as string[]));
        }
      }

      if (latestDataset) {
        onImported(latestDataset, totalAdded, allFailed);
        setTextInput('');
        setFailedList(allFailed);
        if (allFailed.length === 0) {
          onClose();
        }
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '일괄 등록 중 오류가 발생했습니다.');
    } finally {
      setLoading(false);
      setProgressText(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-[#2A2A32] bg-[#16161A] p-5 text-[#F4F4F5] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FF5A36]/20 text-[#FF7A59]">
              <UtensilsCrossed className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">캐치테이블 업소 일괄 등록</h2>
              <p className="text-[11px] text-[#A1A1AA]">
                상호명·지역을 붙여넣으면 자동 지오코딩 후 서버에 저장되어 모든 기기에서 함께 봅니다.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#A1A1AA] hover:bg-[#23232A] hover:text-white"
            aria-label="닫기"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <span className="block text-xs font-semibold text-[#D4D4D8]">
              기본 테마 태그 (행에 테마가 비어있을 때 자동 적용)
            </span>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {DEFAULT_BADGE_PRESETS.map((badge) => {
                const active = selectedBadges.includes(badge);
                return (
                  <button
                    key={badge}
                    type="button"
                    onClick={() => toggleBadge(badge)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                      active
                        ? 'border-[#FF5A36] bg-[#FF5A36] text-white'
                        : 'border-[#2B2B33] bg-[#121215] text-[#D4D4D8] hover:border-[#FF5A36]/60'
                    }`}
                  >
                    {badge}
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              value={customBadge}
              onChange={(e) => setCustomBadge(e.target.value)}
              placeholder="직접 테마명 추가 (예: 인기 파인다이닝, 카페 투어)"
              className="mt-2 h-8 w-full rounded-lg border border-[#2A2A32] bg-[#101013] px-3 text-xs text-white placeholder:text-[#71717A] focus:border-[#FF5A36] focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="catchtable-bulk-text" className="text-xs font-semibold text-[#D4D4D8]">
                CSV / 텍스트 목록 ({rowLines.length}건 감지)
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#2D2D35] bg-[#1E1E24] px-2.5 py-1 text-[11px] font-semibold text-[#F4F4F5] hover:border-[#FF5A36]">
                <FileUp className="h-3.5 w-3.5 text-[#FF7A59]" />
                CSV/TXT 불러오기
                <input
                  type="file"
                  accept=".csv,.txt,.tsv,text/csv,text/plain"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>

            <p className="mt-1 text-[11px] text-[#A1A1AA]">
              형식: <code className="text-[#FF8A65]">상호명, 지역(시/구), 테마(선택), 셰프·메모(선택), 캐치테이블URL(선택)</code>
            </p>

            <textarea
              id="catchtable-bulk-text"
              rows={7}
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder={SAMPLE_PLACEHOLDER}
              className="studio-scroll mt-1.5 w-full rounded-xl border border-[#2A2A32] bg-[#101013] p-3 font-mono text-xs leading-relaxed text-white placeholder:text-[#52525B] focus:border-[#FF5A36] focus:outline-none"
              autoFocus
            />
          </div>

          {progressText && (
            <div className="flex items-center gap-2 rounded-xl border border-[#FF5A36]/40 bg-[#FF5A36]/10 px-3 py-2 text-xs text-[#FF8A65]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>{progressText}</span>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {error}
            </div>
          )}

          {failedList.length > 0 && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
              일부는 등록되었으나 다음 {failedList.length}곳은 위치를 찾지 못했습니다:{' '}
              {failedList.slice(0, 5).join(', ')}
              {failedList.length > 5 ? ` 외 ${failedList.length - 5}곳` : ''}
            </div>
          )}

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-[#2D2D35] bg-[#1E1E24] py-2.5 text-xs font-semibold text-[#D4D4D8] hover:text-white"
            >
              닫기
            </button>
            <button
              type="submit"
              disabled={loading || rowLines.length === 0}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#FF5A36] py-2.5 text-xs font-extrabold text-white hover:opacity-90 disabled:opacity-50"
            >
              {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {loading ? '등록 중...' : `${rowLines.length}곳 일괄 등록 & 지도에 반영`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
