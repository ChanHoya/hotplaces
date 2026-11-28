'use client';

import { FolderPlus, Link2, Loader2, X } from 'lucide-react';
import { useState } from 'react';
import { PlacesDataset, ThemeCategory, ThemeTabEntry } from '@/types/place';

interface AddThemeModalProps {
  open: boolean;
  onClose: () => void;
  onThemeLoaded: (
    theme: ThemeTabEntry,
    dataset: PlacesDataset,
    serverThemes?: ThemeTabEntry[]
  ) => void;
}

export default function AddThemeModal({
  open,
  onClose,
  onThemeLoaded,
}: AddThemeModalProps) {
  const [urlInput, setUrlInput] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [themeCategory, setThemeCategory] = useState<'auto' | ThemeCategory>('auto');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setError('네이버 지도 공유 리스트 URL을 입력해 주세요.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/themes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: trimmed,
          customName: customTitle.trim() || undefined,
          ...(themeCategory !== 'auto' ? { themeCategory } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || '네이버 지도 리스트를 서버에 등록하지 못했습니다.');
      }

      const loaded = data.dataset as PlacesDataset;
      const theme = data.theme as ThemeTabEntry;
      const serverThemes = Array.isArray(data.themes)
        ? (data.themes as ThemeTabEntry[])
        : undefined;

      onThemeLoaded(theme, loaded, serverThemes);
      setUrlInput('');
      setCustomTitle('');
      setThemeCategory('auto');
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '리스트를 등록하는 중 오류가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[#2A2A32] bg-[#16161A] p-5 text-[#F4F4F5] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#C5F955]/15 text-[#C5F955]">
              <FolderPlus className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">네이버 지도 리스트 테마 추가</h2>
              <p className="text-[11px] text-[#A1A1AA]">
                추가한 네이버 리스트는 서버에 저장되어 PC·모바일 및 모든 사용자에게 공유됩니다.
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
            <label htmlFor="naver-list-url" className="block text-xs font-semibold text-[#D4D4D8]">
              네이버 지도 공유 URL 또는 폴더 ID
            </label>
            <div className="relative mt-1.5">
              <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717A]" />
              <input
                id="naver-list-url"
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://naver.me/... 또는 map.naver.com/p/favorite/.../folder/..."
                className="h-10 w-full rounded-xl border border-[#2A2A32] bg-[#101013] pl-9 pr-3 text-xs text-white placeholder:text-[#71717A] focus:border-[#C5F955] focus:outline-none"
                autoFocus
              />
            </div>
          </div>

          <div>
            <label htmlFor="naver-list-title" className="block text-xs font-semibold text-[#D4D4D8]">
              탭 이름 (선택 — 비워두면 네이버 폴더명 사용)
            </label>
            <input
              id="naver-list-title"
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="예: 스페셜티 로스터리, 강원도 드라이브코스"
              className="mt-1.5 h-9 w-full rounded-xl border border-[#2A2A32] bg-[#101013] px-3 text-xs text-white placeholder:text-[#71717A] focus:border-[#C5F955] focus:outline-none"
            />
          </div>

          <div>
            <span className="block text-xs font-semibold text-[#D4D4D8]">
              리스트 성격 (여행 선택 시 &apos;드라이브·여행&apos; 탭에도 자동 통합)
            </span>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5">
              {(
                [
                  { value: 'auto', label: '자동 분류' },
                  { value: 'food', label: '맛집 · 카페' },
                  { value: 'travel', label: '드라이브 · 여행' },
                ] as const
              ).map((opt) => {
                const active = themeCategory === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setThemeCategory(opt.value)}
                    className={`rounded-lg border py-1.5 text-[11px] font-semibold transition ${
                      active
                        ? opt.value === 'travel'
                          ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#60D1FA]'
                          : 'border-[#C5F955] bg-[#C5F955]/15 text-[#C5F955]'
                        : 'border-[#2B2B33] bg-[#121215] text-[#A1A1AA] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {error}
            </div>
          )}

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-[#2D2D35] bg-[#1E1E24] py-2.5 text-xs font-semibold text-[#D4D4D8] hover:text-white"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#C5F955] py-2.5 text-xs font-extrabold text-[#111113] hover:opacity-90 disabled:opacity-60"
            >
              {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {loading ? '서버 등록 중...' : '서버에 등록 & 열기'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
