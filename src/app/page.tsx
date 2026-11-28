import { Suspense } from 'react';
import FoodMapApp from '@/components/FoodMapApp';
import rawDataset from '@/data/places.json';
import { PlacesDataset } from '@/types/place';

const dataset = rawDataset as PlacesDataset;

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-[100dvh] items-center justify-center bg-[#121214] text-sm font-medium text-[#A1A1AA]">
          수도권 맛집 스튜디오를 불러오는 중입니다...
        </div>
      }
    >
      <FoodMapApp dataset={dataset} />
    </Suspense>
  );
}
