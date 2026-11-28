'use client';

import { Check, Copy, ExternalLink, KeyRound, X } from 'lucide-react';
import { useState } from 'react';

interface KakaoSetupModalProps {
  open: boolean;
  onClose: () => void;
  loadError?: string | null;
}

const ENV_SNIPPET = 'NEXT_PUBLIC_KAKAO_MAP_KEY=여기에_발급받은_JavaScript_키_입력';

export default function KakaoSetupModal({ open, onClose, loadError }: KakaoSetupModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(ENV_SNIPPET);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-[#2A2A32] bg-[#16161A] p-6 text-[#F4F4F5] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#C5F955]/15 text-[#C5F955]">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#F4F4F5]">카카오맵 API 키 연결 가이드</h2>
              <p className="text-xs text-[#A1A1AA]">
                현재는 API 키 없이 동작하는 프리뷰 지도 모드입니다.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#A1A1AA] hover:bg-[#23232A] hover:text-white"
            aria-label="닫기"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {loadError && (
          <div className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
            카카오맵 SDK 로드 오류: {loadError}
          </div>
        )}

        <ol className="mt-4 space-y-3 text-sm text-[#D4D4D8]">
          <li className="rounded-xl border border-[#26262E] bg-[#121215] p-3.5">
            <p className="font-semibold text-[#F4F4F5]">1. 카카오 개발자 콘솔에서 앱 1개 생성</p>
            <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
              무료 쿼터는 <strong className="text-[#F4F4F5]">계정당 첫 활성화 앱</strong>에만
              적용되므로, 개발용과 배포용 앱을 나누지 말고{' '}
              <strong className="text-[#F4F4F5]">하나의 앱</strong>에{' '}
              <code className="rounded bg-[#222229] px-1 py-0.5 text-[#C5F955]">
                http://localhost:3000
              </code>
              과 배포 도메인을 함께 등록하세요.
            </p>
            <a
              href="https://developers.kakao.com/console/app"
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#C5F955] hover:underline"
            >
              카카오 개발자 콘솔 열기
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </li>

          <li className="rounded-xl border border-[#26262E] bg-[#121215] p-3.5">
            <p className="font-semibold text-[#F4F4F5]">2. 카카오맵 제품 활성화 &amp; 플랫폼 등록</p>
            <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
              제품 설정 → <strong className="text-[#F4F4F5]">카카오맵</strong> 사용 상태를 ON으로
              켜고, 플랫폼 → Web 사이트 도메인에 로컬 및 Vercel URL을 추가한 뒤{' '}
              <strong className="text-[#F4F4F5]">JavaScript 키</strong>를 복사합니다.
            </p>
          </li>

          <li className="rounded-xl border border-[#26262E] bg-[#121215] p-3.5">
            <p className="font-semibold text-[#F4F4F5]">
              3. <code className="font-mono">.env.local</code> 파일에 키 추가 후 재시작
            </p>
            <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-[#2A2A32] bg-[#0B0B0D] px-3 py-2 text-xs text-[#F4F4F5]">
              <code className="truncate font-mono">{ENV_SNIPPET}</code>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex shrink-0 items-center gap-1 rounded bg-[#23232A] px-2 py-1 text-[11px] font-medium hover:bg-[#32323C]"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#C5F955]" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? '복사됨' : '복사'}
              </button>
            </div>
            <p className="mt-1.5 text-[11px] text-[#A1A1AA]">
              키를 저장하고 서버를 재시작하면 별도 코드 수정 없이 자동으로 카카오맵 SDK가 전환됩니다.
            </p>
          </li>
        </ol>
      </div>
    </div>
  );
}
