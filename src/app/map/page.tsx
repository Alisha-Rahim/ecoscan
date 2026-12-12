import { Suspense } from "react";
import { MapView } from "@/components/MapView";
import { PageSkeleton } from "@/components/PageSkeleton";

export default function MapPage() {
  return (
    <Suspense fallback={<PageSkeleton title="Disposal Map" />}>
      <MapView />
    </Suspense>
  );
}
