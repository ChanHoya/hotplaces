import { Place } from '@/types/place';

const KAKAO_SHARE_SDK_URL = 'https://t1.kakaocdn.net/kakao_js_sdk/2.7.4/kakao.min.js';
let sdkPromise: Promise<boolean> | null = null;

function ensureKakaoShareSdk(appKey: string): Promise<boolean> {
  if (typeof window === 'undefined' || !appKey) {
    return Promise.resolve(false);
  }
  if (window.Kakao) {
    if (!window.Kakao.isInitialized()) {
      window.Kakao.init(appKey);
    }
    return Promise.resolve(true);
  }
  if (sdkPromise) return sdkPromise;

  sdkPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-kakao-share-sdk="true"]');
    const finish = () => {
      if (window.Kakao) {
        try {
          if (!window.Kakao.isInitialized()) {
            window.Kakao.init(appKey);
          }
          resolve(true);
          return;
        } catch {
          resolve(false);
          return;
        }
      }
      resolve(false);
    };

    if (existing) {
      existing.addEventListener('load', finish, { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = KAKAO_SHARE_SDK_URL;
    script.async = true;
    script.dataset.kakaoShareSdk = 'true';
    script.onload = finish;
    script.onerror = () => {
      sdkPromise = null;
      resolve(false);
    };
    document.head.appendChild(script);
  });

  return sdkPromise;
}

export async function shareViaKakao(
  place: Place,
  shareUrl: string
): Promise<{ ok: boolean; reason?: string }> {
  const appKey = process.env.NEXT_PUBLIC_KAKAO_MAP_KEY?.trim() || '';
  if (!appKey) {
    return { ok: false, reason: 'missing_key' };
  }

  const loaded = await ensureKakaoShareSdk(appKey);
  if (!loaded || !window.Kakao?.Share) {
    return { ok: false, reason: 'sdk_unavailable' };
  }

  try {
    const description = [place.subCategory || place.category, place.address || `${place.sido} ${place.sigungu}`]
      .filter(Boolean)
      .join(' · ');

    window.Kakao.Share.sendDefault({
      objectType: 'feed',
      content: {
        title: place.name,
        description,
        imageUrl: `${window.location.origin}/icon.svg`,
        link: {
          mobileWebUrl: shareUrl,
          webUrl: shareUrl,
        },
      },
      buttons: [
        {
          title: '지도에서 위치 보기',
          link: {
            mobileWebUrl: shareUrl,
            webUrl: shareUrl,
          },
        },
      ],
    });
    return { ok: true };
  } catch {
    return { ok: false, reason: 'send_failed' };
  }
}
