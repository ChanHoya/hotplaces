# 수도권 맛집 스튜디오 (Metro Food Map)

네이버 지도 공유 리스트(`수도권 맛집`, 434개 장소)를 기반으로 만든 **Meshy.ai 스튜디오 감성의 PC·모바일 반응형 맛집 탐색 웹앱**입니다.

## 주요 기능

- **지도 전체 조망 & 즉시 카테고리 필터링 (기본 워크스페이스)**
  - 좌측 슬림 아이콘 레일(`지도 / 저장 / 코스 / 스탬프`) + 중앙 대형 지도 + 접이식 우측 인스펙터 구조
  - 상단 플로팅 필터바로 `전체 · 음식점(265) · 카페(134) · 여행(23) · 기타(12)`와 권역·시군구를 지도 위에서 즉시 필터링
  - **다크 지도 / 라이트 지도** 원클릭 전환 지원
- **카카오맵 1급 연동 + 프리뷰 폴백**
  - `.env.local`에 `NEXT_PUBLIC_KAKAO_MAP_KEY`를 설정하면 **카카오맵 Web SDK + MarkerClusterer**로 자동 전환됩니다.
  - API 키가 없어도 **Leaflet + Supercluster** 프리뷰 지도로 모든 탐색 기능을 사용할 수 있습니다.
- **선택형 이벤트 모드 (레일에서 필요 시 전환)**
  - **3릴 드라이브 코스 뽑기**: 현재 필터 조건 내에서 `권역 × 메인 스팟 × 근처 연계 스팟` 랜덤 추천
  - **수도권 도장깨기 패스포트**: 방문 체크한 장소와 날짜(`YYYY.MM.DD`) 기반 지역별 정복률 트래킹
- **데이터 보강 · 실시간 네이버 리스트 테마 탭 · 공유**
  - `#바다·섬`, `#북한강·숲`, `#파주·일산`, `#본점`, `#베이커리·카페`, `#나들이`, `#로스터리·스페셜티` 큐레이션 태그 자동 생성
  - **실시간 네이버 공유 리스트 테마 탭 (서버 공유 저장)**: `/api/naver-list` 및 `/api/themes`(Vercel Blob)를 통해 `https://naver.me/FLyxiKTm`(`로스터리샵 리스트(by 조갓삼)` 242곳)뿐 아니라 사용자가 추가한 어떤 `naver.me` / 네이버 지도 공유 링크도 서버에 저장되어 PC·모바일·모든 사용자에게 공유됩니다 (`?share=<shareId>` URL 공유 지원).
  - `npm run enrich:places` (선택, `KAKAO_REST_API_KEY` 필요)로 세부 업종(`subCategory`), 전화번호(`phone`), 카카오 상세 URL 일괄 보강
  - `NAVER_SHARE_IDS` 환경변수로 멀티 네이버 공유 리스트 정적 병합 지원
  - **카카오톡 공유** + 네이버·카카오·티맵 원클릭 길찾기 + 로컬 저장(찜·방문·메모)

## 시작하기

```bash
npm install
npm run dev
```

브라우저에서 `http://localhost:3000`으로 접속합니다.

## 환경 변수 설정 (`.env.local`)

```env
# 카카오 개발자 콘솔 > 앱 > 플랫폼 키 > JavaScript 키
NEXT_PUBLIC_KAKAO_MAP_KEY=발급받은_JavaScript_키

# (선택) 카카오 로컬 API 메타데이터 보강용 REST API 키
KAKAO_REST_API_KEY=발급받은_REST_API_키
```

## 데이터 동기화 & 메타데이터 보강

```bash
# 네이버 공유 리스트에서 공식 한글 업소명·좌표·태그 재수집 (기존 보강 필드 보존)
npm run sync:places

# (선택) 카카오 로컬 API로 세부 업종·전화번호·카카오 상세링크 보강
npm run enrich:places
```

GitHub Actions(`.github/workflows/sync-places.yml`)가 매일 오전 6시(KST)에 자동으로 리스트를 동기화합니다. (`KAKAO_REST_API_KEY` GitHub Secret을 등록하면 보강까지 자동 실행됩니다.)

## Vercel 배포

1. GitHub 저장소에 푸시 후 Vercel에 프로젝트 연결
2. Vercel Environment Variables에 `NEXT_PUBLIC_KAKAO_MAP_KEY` 추가
3. 카카오 개발자 콘솔 → 플랫폼 키 → Web 도메인에 배포된 `https://<your-app>.vercel.app` 추가
