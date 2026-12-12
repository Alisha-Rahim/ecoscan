"use client";

import L from "leaflet";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";
import "leaflet/dist/leaflet.css";
import { useEffect } from "react";
import {
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import type { DisposalLocation } from "@/types";

export interface LocationWithDistance extends DisposalLocation {
  distance: number;
}

// Fix default Leaflet marker icon paths in Next.js
delete (L.Icon.Default.prototype as { _getIconUrl?: unknown })._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x.src,
  iconUrl: markerIcon.src,
  shadowUrl: markerShadow.src,
});

interface LocationsMapProps {
  center: [number, number];
  zoom?: number;
  locations: LocationWithDistance[];
  draftPosition?: [number, number] | null;
  onMapClick?: (lat: number, lng: number) => void;
}

function MapRecenter({
  center,
  zoom,
}: {
  center: [number, number];
  zoom: number;
}) {
  const map = useMap();

  useEffect(() => {
    map.setView(center, zoom);
  }, [center, zoom, map]);

  return null;
}

function MapClickHandler({
  onMapClick,
}: {
  onMapClick?: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click(e) {
      onMapClick?.(e.latlng.lat, e.latlng.lng);
    },
  });

  return null;
}

export default function LocationsMap({
  center,
  zoom = 5,
  locations,
  draftPosition,
  onMapClick,
}: LocationsMapProps) {
  return (
    <MapContainer
      center={center}
      zoom={zoom}
      scrollWheelZoom
      className="z-0 h-[340px] w-full md:h-[440px]"
    >
      <MapRecenter center={center} zoom={zoom} />
      <MapClickHandler onMapClick={onMapClick} />
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {draftPosition && (
        <Marker position={draftPosition}>
          <Popup>
            <p className="text-xs font-semibold text-green-900">
              Suggested position
            </p>
          </Popup>
        </Marker>
      )}
      {locations.map((loc) => (
        <Marker key={loc.id} position={[loc.latitude, loc.longitude]}>
          <Popup>
            <div className="min-w-[190px] space-y-1.5 text-xs text-green-950">
              <p className="text-sm font-bold text-green-900">{loc.name}</p>
              <p className="capitalize text-green-700">{loc.type}</p>
              <p>
                <span className="font-semibold">Accepts:</span>{" "}
                {loc.acceptedCategories.join(", ")}
              </p>
              <p>
                <span className="font-semibold">Hours:</span> {loc.openingHours}
              </p>
              <p>
                <span className="font-semibold">Distance:</span> {loc.distance}{" "}
                km
              </p>
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${loc.latitude},${loc.longitude}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-block font-semibold text-green-700 underline"
              >
                Get directions
              </a>
            </div>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
