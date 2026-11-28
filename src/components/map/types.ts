import { FocusRequest, UserLocation } from '@/store/useAppStore';
import { MapBounds, MapTheme, Place } from '@/types/place';

export interface MapViewProps {
  places: Place[];
  selectedPlaceId: string | null;
  selectedPlace?: Place | null;
  hoveredPlaceId: string | null;
  userLocation: UserLocation | null;
  focusRequest: FocusRequest | null;
  mapTheme?: MapTheme;
  onSelectPlace: (place: Place) => void;
  onBoundsChange: (bounds: MapBounds) => void;
  onLoadError?: (message: string) => void;
}
