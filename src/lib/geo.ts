import { MapBounds, Place } from '@/types/place';

const EARTH_RADIUS_KM = 6371;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function getDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

export function formatDistance(km: number): string {
  if (km < 1) {
    return `${Math.round(km * 1000)}m`;
  }
  return `${km.toFixed(1)}km`;
}

export function isWithinBounds(place: Place, bounds: MapBounds): boolean {
  return (
    place.lat <= bounds.north &&
    place.lat >= bounds.south &&
    place.lng <= bounds.east &&
    place.lng >= bounds.west
  );
}

export interface CompanionPlace {
  place: Place;
  distanceKm: number;
}

/**
 * 선택한 장소 반경 내에서 함께 가기 좋은 연계 스팟을 추천합니다.
 * 음식점 선택 시 카페/여행 스팟을 우선하고, 카페/여행 선택 시 음식점·카페를 우선 추천합니다.
 */
export function getNearbyCompanionPlaces(
  target: Place,
  allPlaces: Place[],
  maxKm = 12,
  limit = 5
): CompanionPlace[] {
  const preferredGroup =
    target.categoryGroup === 'FOOD'
      ? ['CAFE', 'TRAVEL']
      : target.categoryGroup === 'TRAVEL'
        ? ['FOOD', 'CAFE']
        : ['FOOD'];

  const candidates = allPlaces
    .filter((p) => p.id !== target.id && p.available)
    .map((place) => ({
      place,
      distanceKm: getDistanceKm(target.lat, target.lng, place.lat, place.lng),
    }))
    .filter((item) => item.distanceKm <= maxKm);

  candidates.sort((a, b) => {
    const aPreferred = preferredGroup.includes(a.place.categoryGroup) ? 0 : 1;
    const bPreferred = preferredGroup.includes(b.place.categoryGroup) ? 0 : 1;
    if (aPreferred !== bPreferred) return aPreferred - bPreferred;
    return a.distanceKm - b.distanceKm;
  });

  return candidates.slice(0, limit);
}

export function estimateDriveMinutes(distanceKm: number): number {
  return Math.max(3, Math.round(((distanceKm * 1.35) / 38) * 60));
}

export function buildTwoPointDirections(
  origin: Place,
  dest: Place
): { kakaoCar: string; naverCar: string } {
  const oName = encodeURIComponent(origin.name);
  const dName = encodeURIComponent(dest.name);
  return {
    kakaoCar: `https://map.kakao.com/link/by/car/${oName},${origin.lat},${origin.lng}/${dName},${dest.lat},${dest.lng}`,
    naverCar: `https://map.naver.com/p/directions/${origin.lng},${origin.lat},${oName},${origin.naverSid},PLACE_POI/${dest.lng},${dest.lat},${dName},${dest.naverSid},PLACE_POI/-/car`,
  };
}
