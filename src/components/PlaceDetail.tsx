'use client';

import {
  ArrowLeft,
  Bookmark,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  Share2,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  classifyFoodCuisine,
  classifyTravelSubCategory,
  getCategoryMeta,
  getFoodCuisineLabel,
  getTravelSubCategoryLabel,
  resolvePlaceAudit,
} from '@/lib/categories';
import { formatDistance, getDistanceKm, getNearbyCompanionPlaces } from '@/lib/geo';
import { shareViaKakao } from '@/lib/kakao-share';
import { useAppStore } from '@/store/useAppStore';
import { AuditRecord, Place } from '@/types/place';

interface PlaceDetailProps {
  place: Place;
  allPlaces: Place[];
  mounted: boolean;
  shareThemeId?: string;
  auditRecords?: Record<string, AuditRecord>;
  onManualAudit?: (place: Place, status: 'OPEN' | 'CLOSED') => Promise<void>;
  onClose: () => void;
  onToast: (message: string) => void;
}

export default function PlaceDetail({
  place,
  allPlaces,
  mounted,
  shareThemeId,
  auditRecords,
  onManualAudit,
  onClose,
  onToast,
}: PlaceDetailProps) {
  const {
    userLocation,
    favorites,
    visited,
    visitedDates,
    memos,
    toggleFavorite,
    toggleVisited,
    setMemo,
    selectPlace,
  } = useAppStore();

  const [copiedAddr, setCopiedAddr] = useState(false);
  const [auditingManual, setAuditingManual] = useState(false);

  const meta = getCategoryMeta(place.categoryGroup);
  const cuisine = place.categoryGroup === 'FOOD' ? classifyFoodCuisine(place) : null;
  const travelSub = place.categoryGroup === 'TRAVEL' ? classifyTravelSubCategory(place) : null;
  const categoryLabel = travelSub
    ? `여행 · ${getTravelSubCategoryLabel(travelSub)}`
    : place.subCategory || (cuisine ? `음식점 · ${getFoodCuisineLabel(cuisine)}` : place.category);
  const auditRecord = resolvePlaceAudit(place, auditRecords);
  const isClosed = auditRecord?.status === 'CLOSED';
  const sourceThemes = place.sourceThemes || [];
  const isFavorite = mounted && favorites.includes(place.id);
  const isVisited = mounted && visited.includes(place.id);
  const visitedDate = mounted ? visitedDates[place.id] : undefined;
  const currentMemo = mounted ? memos[place.id] || '' : '';
  const tags = place.curation?.tags || [];

  const distanceKm = userLocation
    ? getDistanceKm(userLocation.lat, userLocation.lng, place.lat, place.lng)
    : null;

  const companions = useMemo(
    () => getNearbyCompanionPlaces(place, allPlaces, 12, 5),
    [place, allPlaces]
  );

  const handleCopyAddress = async () => {
    try {
      await navigator.clipboard.writeText(place.address);
      setCopiedAddr(true);
      onToast('주소가 클립보드에 복사되었습니다.');
      setTimeout(() => setCopiedAddr(false), 1800);
    } catch {
      onToast('주소 복사에 실패했습니다.');
    }
  };

  const buildShareUrl = () => {
    const params = new URLSearchParams();
    if (shareThemeId) params.set('share', shareThemeId);
    params.set('place', place.naverSid);
    return `${window.location.origin}/?${params.toString()}`;
  };

  const handleCopyLink = async () => {
    const shareUrl = buildShareUrl();
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${place.name} - 수도권 맛집 스튜디오`,
          text: `${place.name} (${place.sido} ${place.sigungu})`,
          url: shareUrl,
        });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      onToast('장소 공유 링크가 복사되었습니다.');
    } catch {
      onToast('링크 복사에 실패했습니다.');
    }
  };

  const handleKakaoShare = async () => {
    const shareUrl = buildShareUrl();
    const res = await shareViaKakao(place, shareUrl);
    if (!res.ok) {
      try {
        await navigator.clipboard.writeText(shareUrl);
        onToast('카카오톡 공유를 열 수 없어 링크를 복사했습니다.');
      } catch {
        onToast('카카오톡 공유에 실패했습니다. 링크 복사를 이용해 주세요.');
      }
    }
  };

  const handleTmapClick = () => {
    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    if (!isMobile) {
      onToast('티맵 길찾기는 모바일 앱 환경에서 실행됩니다. PC에서는 네이버·카카오맵을 이용해 주세요.');
      return;
    }
    window.location.href = place.links.tmapUrl;
  };

  return (
    <div className="flex h-full flex-col bg-[#16161A] text-[#F4F4F5]">
      {/* Sticky header */}
      <div className="flex items-center justify-between border-b border-[#25252B] bg-[#18181D] px-4 py-2.5">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-[#A1A1AA] hover:bg-[#23232A] hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          목록으로
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleKakaoShare}
            className="inline-flex items-center gap-1 rounded-lg border border-[#2D2D35] bg-[#1E1E24] px-2.5 py-1.5 text-[11px] font-semibold text-[#FBBF24] hover:border-[#FBBF24]"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            카톡 공유
          </button>
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1 rounded-lg border border-[#2D2D35] bg-[#1E1E24] px-2.5 py-1.5 text-[11px] font-medium text-[#D4D4D8] hover:border-[#C5F955] hover:text-white"
          >
            <Share2 className="h-3.5 w-3.5" />
            링크
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#A1A1AA] hover:bg-[#23232A] hover:text-white"
            aria-label="상세 닫기"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Scrollable body */}
      <div className="studio-scroll flex-1 space-y-3.5 overflow-y-auto p-4 pb-24 lg:pb-6">
        {/* Title & metadata */}
        <section className="rounded-xl border border-[#26262E] bg-[#121215] p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold"
              style={{
                backgroundColor: meta.bgTint,
                color: meta.textColor,
                borderColor: meta.borderColor,
              }}
            >
              {categoryLabel}
            </span>
            {isClosed && (
              <span className="inline-flex items-center rounded-md border border-red-500/40 bg-red-500/15 px-2 py-0.5 text-[11px] font-bold text-red-300">
                폐업·미존재 의심
              </span>
            )}
            <span className="text-xs font-medium text-[#A1A1AA]">
              {place.sido} · {place.sigungu}
            </span>
            {distanceKm !== null && (
              <span className="text-xs font-semibold text-[#C5F955]">
                · 내 위치에서 {formatDistance(distanceKm)}
              </span>
            )}
          </div>

          <h2 className={`mt-2 text-lg font-bold leading-snug ${isClosed ? 'text-[#A1A1AA] line-through' : 'text-white'}`}>
            {place.name}
          </h2>

          {((place.themeBadges?.length || 0) > 0 || place.chefName) && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {place.themeBadges?.map((badge) => (
                <span
                  key={badge}
                  className="rounded-md border border-[#FF5A36]/45 bg-[#FF5A36]/15 px-2 py-0.5 text-[11px] font-bold text-[#FF8A65]"
                >
                  {badge}
                </span>
              ))}
              {place.chefName && (
                <span className="text-xs font-semibold text-[#E4E4E7]">
                  · {place.chefName}
                </span>
              )}
            </div>
          )}

          {sourceThemes.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1">
              <span className="text-[10px] font-semibold text-[#71717A]">수록 테마:</span>
              {sourceThemes.map((tName) => (
                <span
                  key={tName}
                  className="rounded-md border border-[#C5F955]/30 bg-[#C5F955]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#C5F955]"
                >
                  {tName}
                </span>
              ))}
            </div>
          )}

          {place.driveTip && (
            <div className="mt-2 rounded-lg border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-2.5 py-1.5 text-[11px] font-medium text-[#7DD3FC]">
              {place.driveTip}
            </div>
          )}

          {tags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-md border border-[#2A2A32] bg-[#1A1A20] px-2 py-0.5 text-[11px] font-medium text-[#D4D4D8]"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}

          {(auditRecord || onManualAudit) && (
            <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-[#24242C] bg-[#18181D] px-2.5 py-2 text-[11px]">
              <span className={isClosed ? 'text-red-300' : 'text-[#A1A1AA]'}>
                {auditRecord ? auditRecord.reason : '영업 상태 미점검'}
              </span>
              {onManualAudit && (
                <button
                  type="button"
                  disabled={auditingManual}
                  onClick={async () => {
                    setAuditingManual(true);
                    try {
                      await onManualAudit(place, isClosed ? 'OPEN' : 'CLOSED');
                    } finally {
                      setAuditingManual(false);
                    }
                  }}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-bold transition ${
                    isClosed
                      ? 'border-[#C5F955]/45 bg-[#C5F955]/15 text-[#C5F955] hover:bg-[#C5F955]/25'
                      : 'border-[#2D2D35] bg-[#121215] text-[#FBBF24] hover:border-[#FBBF24]'
                  }`}
                >
                  <ShieldAlert className="h-3 w-3" />
                  {isClosed ? '정상 복구' : '폐업 신고'}
                </button>
              )}
            </div>
          )}

          <div className="mt-3 flex items-start justify-between gap-2 rounded-lg border border-[#24242C] bg-[#18181D] p-2.5">
            <div className="flex items-start gap-1.5 text-xs text-[#D4D4D8]">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#A1A1AA]" />
              <span className="leading-relaxed">
                {place.address || `${place.sido} ${place.sigungu}`}
              </span>
            </div>
            {place.address && (
              <button
                type="button"
                onClick={handleCopyAddress}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#2D2D35] bg-[#121215] px-2 py-1 text-[11px] font-semibold text-[#D4D4D8] hover:border-[#C5F955] hover:text-white"
              >
                {copiedAddr ? (
                  <Check className="h-3 w-3 text-[#C5F955]" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                {copiedAddr ? '복사됨' : '복사'}
              </button>
            )}
          </div>

          {place.phone && (
            <a
              href={`tel:${place.phone}`}
              className="mt-2 inline-flex w-full items-center justify-between rounded-lg border border-[#24242C] bg-[#18181D] px-3 py-2 text-xs font-semibold text-[#E4E4E7] hover:border-[#C5F955]"
            >
              <span className="inline-flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 text-[#C5F955]" />
                {place.phone}
              </span>
              <span className="text-[11px] text-[#A1A1AA]">전화 걸기</span>
            </a>
          )}

          {/* Primary CTAs */}
          <div className="mt-3 grid grid-cols-2 gap-2">
            {place.links.catchtableUrl && (
              <a
                href={place.links.catchtableUrl}
                target="_blank"
                rel="noreferrer"
                className="col-span-2 inline-flex items-center justify-center gap-2 rounded-xl bg-[#FF5A36] px-4 py-2.5 text-xs font-extrabold text-white transition hover:opacity-90"
              >
                <span>캐치테이블 예약 · 웨이팅 보기</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}

            <a
              href={place.links.naverPlace}
              target="_blank"
              rel="noreferrer"
              className="col-span-2 inline-flex items-center justify-center gap-2 rounded-xl bg-[#C5F955] px-4 py-2.5 text-xs font-extrabold text-[#111113] transition hover:opacity-90"
            >
              <span>
                {place.naverSid
                  ? '네이버 플레이스 (사진 · 영업시간 · 리뷰)'
                  : '네이버 지도 검색 (리뷰 · 영업시간)'}
              </span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>

            {place.links.kakaoPlaceUrl && (
              <a
                href={place.links.kakaoPlaceUrl}
                target="_blank"
                rel="noreferrer"
                className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#2D2D35] bg-[#1A1A20] px-3 py-2 text-xs font-semibold text-[#F4F4F5] hover:border-[#C5F955]"
              >
                <span>카카오맵 장소 상세</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}

            <button
              type="button"
              onClick={() => toggleFavorite(place.id)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                isFavorite
                  ? 'border-[#FF5CA8]/60 bg-[#FF5CA8]/15 text-[#FF7AB8]'
                  : 'border-[#27272F] bg-[#18181D] text-[#D4D4D8] hover:border-[#3A3A46]'
              }`}
            >
              <Bookmark className={`h-4 w-4 ${isFavorite ? 'fill-[#FF5CA8]' : ''}`} />
              {isFavorite ? '찜한 장소' : '찜하기'}
            </button>

            <button
              type="button"
              onClick={() => toggleVisited(place.id)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                isVisited
                  ? 'border-[#C5F955]/60 bg-[#C5F955]/15 text-[#C5F955]'
                  : 'border-[#27272F] bg-[#18181D] text-[#D4D4D8] hover:border-[#3A3A46]'
              }`}
            >
              <CheckCircle2 className="h-4 w-4" />
              {isVisited ? (visitedDate ? `방문 · ${visitedDate}` : '방문 스탬프') : '방문 체크'}
            </button>
          </div>
        </section>

        {/* Navigation links */}
        <section className="rounded-xl border border-[#26262E] bg-[#121215] p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#F4F4F5]">
            <Navigation className="h-3.5 w-3.5 text-[#C5F955]" />
            <span>빠른 길찾기 연결</span>
          </div>
          <div className="mt-2.5 grid grid-cols-3 gap-2">
            <a
              href={place.links.naverDirections}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-center rounded-lg border border-[#2A2A32] bg-[#18181D] py-2 text-xs font-semibold text-[#E4E4E7] hover:border-[#C5F955] hover:text-[#C5F955]"
            >
              네이버지도
            </a>
            <a
              href={place.links.kakaoDirections}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-center rounded-lg border border-[#2A2A32] bg-[#18181D] py-2 text-xs font-semibold text-[#E4E4E7] hover:border-[#FBBF24] hover:text-[#FBBF24]"
            >
              카카오맵
            </a>
            <button
              type="button"
              onClick={handleTmapClick}
              className="flex items-center justify-center rounded-lg border border-[#2A2A32] bg-[#18181D] py-2 text-xs font-semibold text-[#E4E4E7] hover:border-[#38BDF8] hover:text-[#38BDF8]"
            >
              티맵 (앱)
            </button>
          </div>
        </section>

        {/* Personal memo */}
        <section className="rounded-xl border border-[#26262E] bg-[#121215] p-3.5">
          <div className="flex items-center justify-between">
            <label htmlFor="place-memo" className="text-xs font-bold text-[#F4F4F5]">
              나만의 메모 (이 기기에 저장)
            </label>
            <span className="text-[11px] text-[#A1A1AA]">자동 저장</span>
          </div>
          <textarea
            id="place-memo"
            rows={2}
            value={currentMemo}
            onChange={(e) => setMemo(place.id, e.target.value)}
            placeholder="주차 팁, 추천 메뉴, 같이 가고 싶은 사람 등을 적어보세요."
            className="mt-2 w-full resize-none rounded-lg border border-[#282830] bg-[#18181D] p-2.5 text-xs text-[#F4F4F5] placeholder:text-[#71717A] focus:border-[#C5F955] focus:outline-none"
          />
        </section>

        {/* Nearby companion spots */}
        <section className="rounded-xl border border-[#26262E] bg-[#121215] p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#F4F4F5]">
            <Sparkles className="h-3.5 w-3.5 text-[#FF7AB8]" />
            <span>
              {place.categoryGroup === 'FOOD'
                ? '식사 후 함께 가기 좋은 근처 카페 · 나들이'
                : place.categoryGroup === 'TRAVEL'
                  ? '근처 함께 들르기 좋은 추천 맛집 · 카페'
                  : '근처 함께 들르기 좋은 추천 장소'}
            </span>
          </div>

          {companions.length === 0 ? (
            <p className="mt-2 text-xs text-[#A1A1AA]">
              반경 12km 이내에 등록된 연계 장소가 없습니다.
            </p>
          ) : (
            <div className="mt-2.5 space-y-2">
              {companions.map(({ place: comp, distanceKm: d }) => {
                const cMeta = getCategoryMeta(comp.categoryGroup);
                return (
                  <button
                    key={comp.id}
                    type="button"
                    onClick={() => selectPlace(comp.id, { lat: comp.lat, lng: comp.lng, zoom: 14 })}
                    className="flex w-full items-center justify-between gap-2 rounded-lg border border-[#26262E] bg-[#18181D] px-3 py-2 text-left transition hover:border-[#C5F955]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-bold"
                          style={{ backgroundColor: cMeta.bgTint, color: cMeta.textColor }}
                        >
                          {comp.category}
                        </span>
                        <span className="truncate text-xs font-bold text-[#F4F4F5]">
                          {comp.name}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-[#A1A1AA]">
                        {comp.sido} {comp.sigungu}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-semibold text-[#C5F955]">
                      {formatDistance(d)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
