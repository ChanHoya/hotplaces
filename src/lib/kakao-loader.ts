import type { KakaoGlobal } from '@/types/kakao';

let loadingPromise: Promise<KakaoGlobal> | null = null;
let loadedKey: string | null = null;

export function loadKakaoMapsSdk(appKey: string): Promise<KakaoGlobal> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Kakao Maps SDK can only be loaded in the browser'));
  }

  if (window.kakao?.maps?.Map && loadedKey === appKey) {
    return Promise.resolve(window.kakao);
  }

  if (loadingPromise && loadedKey === appKey) {
    return loadingPromise;
  }

  loadedKey = appKey;
  loadingPromise = new Promise<KakaoGlobal>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[data-kakao-maps-sdk="true"]'
    );

    const handleLoad = () => {
      if (!window.kakao?.maps) {
        loadingPromise = null;
        reject(new Error('Kakao Maps namespace unavailable after script load'));
        return;
      }
      window.kakao.maps.load(() => {
        if (window.kakao?.maps?.Map) {
          resolve(window.kakao);
        } else {
          loadingPromise = null;
          reject(new Error('Kakao Maps initialization failed'));
        }
      });
    };

    if (existingScript) {
      if (window.kakao?.maps) {
        handleLoad();
      } else {
        existingScript.addEventListener('load', handleLoad, { once: true });
        existingScript.addEventListener(
          'error',
          () => {
            loadingPromise = null;
            reject(new Error('Failed to load Kakao Maps script'));
          },
          { once: true }
        );
      }
      return;
    }

    const script = document.createElement('script');
    script.dataset.kakaoMapsSdk = 'true';
    script.async = true;
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(
      appKey
    )}&autoload=false&libraries=clusterer`;
    script.onload = handleLoad;
    script.onerror = () => {
      loadingPromise = null;
      reject(new Error('Failed to load Kakao Maps SDK (check API key and registered Web domain)'));
    };
    document.head.appendChild(script);
  });

  return loadingPromise;
}
