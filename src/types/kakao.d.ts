export interface KakaoLatLng {
  getLat(): number;
  getLng(): number;
}

export interface KakaoLatLngBounds {
  getNorthEast(): KakaoLatLng;
  getSouthWest(): KakaoLatLng;
}

export interface KakaoSize {
  width: number;
  height: number;
}

export interface KakaoPoint {
  x: number;
  y: number;
}

export interface KakaoMarkerImage {
  _brand?: 'KakaoMarkerImage';
}

export interface KakaoMap {
  setCenter(latlng: KakaoLatLng): void;
  panTo(latlng: KakaoLatLng): void;
  panBy?(dx: number, dy: number): void;
  getCenter(): KakaoLatLng;
  setLevel(level: number, options?: { animate?: boolean; anchor?: KakaoLatLng }): void;
  getLevel(): number;
  getBounds(): KakaoLatLngBounds;
  relayout(): void;
  getProjection?(): {
    pointFromCoords(latlng: KakaoLatLng): KakaoPoint;
    coordsFromPoint(point: KakaoPoint): KakaoLatLng;
  };
}

export interface KakaoMarker {
  setMap(map: KakaoMap | null): void;
  setImage(image: KakaoMarkerImage): void;
  setZIndex(zIndex: number): void;
  getPosition(): KakaoLatLng;
}

export interface KakaoCustomOverlay {
  setMap(map: KakaoMap | null): void;
  setPosition(position: KakaoLatLng): void;
  setContent(content: string | HTMLElement): void;
}

export interface KakaoMarkerClusterer {
  addMarkers(markers: KakaoMarker[], nodraw?: boolean): void;
  removeMarkers(markers: KakaoMarker[], nodraw?: boolean): void;
  clear(): void;
  redraw(): void;
}

export interface KakaoMapsNamespace {
  load(callback: () => void): void;
  LatLng: new (lat: number, lng: number) => KakaoLatLng;
  Size: new (width: number, height: number) => KakaoSize;
  Point: new (x: number, y: number) => KakaoPoint;
  MarkerImage: new (
    src: string,
    size: KakaoSize,
    options?: { offset?: KakaoPoint }
  ) => KakaoMarkerImage;
  Map: new (
    container: HTMLElement,
    options: { center: KakaoLatLng; level: number }
  ) => KakaoMap;
  Marker: new (options: {
    position: KakaoLatLng;
    map?: KakaoMap;
    image?: KakaoMarkerImage;
    title?: string;
    zIndex?: number;
  }) => KakaoMarker;
  CustomOverlay: new (options: {
    position: KakaoLatLng;
    content: string | HTMLElement;
    map?: KakaoMap;
    yAnchor?: number;
    xAnchor?: number;
    zIndex?: number;
  }) => KakaoCustomOverlay;
  MarkerClusterer: new (options: {
    map: KakaoMap;
    averageCenter?: boolean;
    minLevel?: number;
    disableClickZoom?: boolean;
    styles?: Array<Record<string, string>>;
  }) => KakaoMarkerClusterer;
  event: {
    addListener(target: unknown, type: string, handler: () => void): void;
    removeListener(target: unknown, type: string, handler: () => void): void;
  };
}

export interface KakaoGlobal {
  maps: KakaoMapsNamespace;
}

export interface KakaoShareSdk {
  init(key: string): void;
  isInitialized(): boolean;
  Share: {
    sendDefault(payload: Record<string, unknown>): void;
  };
}

declare global {
  interface Window {
    kakao?: KakaoGlobal;
    Kakao?: KakaoShareSdk;
  }
}

export {};
