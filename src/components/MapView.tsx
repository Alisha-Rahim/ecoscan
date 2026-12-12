"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { LocationWithDistance } from "@/components/LocationsMap";
import { SuggestLocationForm } from "@/components/SuggestLocationForm";
import { MATERIAL_RULES_SEED } from "@/data/seed";
import { triggerPointsConfetti } from "@/lib/confetti";
import {
  WASTE_CATEGORIES,
  WasteCategorySchema,
  type WasteCategory,
} from "@/types";

const DEFAULT_COORDS: [number, number] = [20.5937, 78.9629];
const DEFAULT_ZOOM = 5;
const FOCUSED_ZOOM = 12;

interface AreaOption {
  name: string;
  coords: [number, number];
}

const PRESET_AREAS: AreaOption[] = [
  { name: "New Delhi", coords: [28.6139, 77.209] },
  { name: "Mumbai", coords: [19.076, 72.8777] },
  { name: "Bengaluru", coords: [12.9716, 77.5946] },
  { name: "Hyderabad", coords: [17.385, 78.4867] },
  { name: "Chennai", coords: [13.0827, 80.2707] },
  { name: "Kolkata", coords: [22.5726, 88.3639] },
];

const LocationsMap = dynamic(() => import("@/components/LocationsMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[340px] w-full items-center justify-center bg-green-50/60 text-sm font-medium text-green-800">
      Loading map...
    </div>
  ),
});

export function MapView() {
  const searchParams = useSearchParams();
  const parsedUrlCategory = WasteCategorySchema.safeParse(
    searchParams.get("category"),
  );
  const urlCategory: WasteCategory | "all" = parsedUrlCategory.success
    ? parsedUrlCategory.data
    : "all";
  const scanId = searchParams.get("scanId");

  const [coords, setCoords] = useState<[number, number]>(DEFAULT_COORDS);
  const [mapZoom, setMapZoom] = useState<number>(DEFAULT_ZOOM);
  const [selectedCategory, setSelectedCategory] = useState<
    WasteCategory | "all"
  >(urlCategory);
  const [locations, setLocations] = useState<LocationWithDistance[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLocating, setIsLocating] = useState(false);
  const [showAreaFallback, setShowAreaFallback] = useState(false);
  const [areaInput, setAreaInput] = useState("");
  const [areaError, setAreaError] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showListView, setShowListView] = useState(false);
  const [showSuggestForm, setShowSuggestForm] = useState(false);
  const [draftPosition, setDraftPosition] = useState<[number, number] | null>(
    null,
  );
  const [checkingInId, setCheckingInId] = useState<string | null>(null);
  const [checkinMessage, setCheckinMessage] = useState<string | null>(null);
  const [checkinError, setCheckinError] = useState<string | null>(null);

  const handleCheckIn = async (locationId: string) => {
    if (!scanId) {
      return;
    }

    setCheckingInId(locationId);
    setCheckinMessage(null);
    setCheckinError(null);

    try {
      const response = await fetch("/api/checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scanId,
          locationId,
          latitude: coords[0],
          longitude: coords[1],
        }),
      });

      const payload = (await response.json()) as {
        pointsEarned?: number;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(payload.error || "Could not complete check-in.");
      }

      if (payload.pointsEarned && payload.pointsEarned > 0) {
        triggerPointsConfetti();
      }
      setCheckinMessage(
        `Checked in! Earned +${payload.pointsEarned ?? 0} points.`,
      );
    } catch (err) {
      setCheckinError(
        err instanceof Error ? err.message : "Failed to check in.",
      );
    } finally {
      setCheckingInId(null);
    }
  };

  const activeRule =
    selectedCategory !== "all"
      ? MATERIAL_RULES_SEED.find((rule) => rule.category === selectedCategory)
      : undefined;

  useEffect(() => {
    const controller = new AbortController();

    async function fetchLocations() {
      setIsLoading(true);
      setErrorMessage(null);

      try {
        const params = new URLSearchParams({
          latitude: String(coords[0]),
          longitude: String(coords[1]),
        });
        if (selectedCategory !== "all") {
          params.set("category", selectedCategory);
        }

        const response = await fetch(`/api/locations?${params.toString()}`, {
          signal: controller.signal,
        });

        const payload = (await response.json()) as {
          locations?: LocationWithDistance[];
          error?: string;
        };

        if (!response.ok) {
          throw new Error(
            payload.error || "Could not load disposal locations.",
          );
        }

        const sorted = [...(payload.locations ?? [])].sort(
          (a, b) => a.distance - b.distance,
        );
        setLocations(sorted);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Unable to load disposal locations.",
        );
      } finally {
        setIsLoading(false);
      }
    }

    void fetchLocations();

    return () => {
      controller.abort();
    };
  }, [coords, selectedCategory]);

  const handleFindDisposalPoint = () => {
    setAreaError(null);

    if (!navigator.geolocation) {
      setShowAreaFallback(true);
      setAreaError("Geolocation is unavailable in this browser.");
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        // Keep coordinates in memory only; never persist user location
        setCoords([position.coords.latitude, position.coords.longitude]);
        setMapZoom(FOCUSED_ZOOM);
        setShowAreaFallback(false);
        setIsLocating(false);
      },
      () => {
        setIsLocating(false);
        setShowAreaFallback(true);
        setAreaError(
          "Location permission denied or unavailable. Enter an area name or pick one below.",
        );
      },
      { timeout: 8000 },
    );
  };

  const handleSelectArea = (area: AreaOption) => {
    setAreaError(null);
    setAreaInput(area.name);
    setCoords(area.coords);
    setMapZoom(FOCUSED_ZOOM);
  };

  const handleAreaSearch = async (event: React.FormEvent) => {
    event.preventDefault();
    const query = areaInput.trim();
    if (!query) {
      setAreaError("Please enter an area name or pick one from the list.");
      return;
    }

    const presetMatch = PRESET_AREAS.find((area) =>
      area.name.toLowerCase().includes(query.toLowerCase()),
    );
    if (presetMatch) {
      handleSelectArea(presetMatch);
      return;
    }

    setIsLocating(true);
    setAreaError(null);

    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`,
      );
      if (!response.ok) {
        throw new Error("Could not look up that area.");
      }

      const results = (await response.json()) as Array<{
        lat: string;
        lon: string;
      }>;
      const first = results[0];
      if (!first) {
        setAreaError("Area not found. Try another name or pick from the list.");
        return;
      }

      setCoords([Number(first.lat), Number(first.lon)]);
      setMapZoom(FOCUSED_ZOOM);
    } catch {
      setAreaError("Unable to search that area. Pick an area from the list.");
    } finally {
      setIsLocating(false);
    }
  };

  const isBusy = isLocating || isLoading;

  return (
    <section className="flex flex-1 flex-col gap-4 px-5 py-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-green-900">
          Disposal Map
        </h1>
        <p className="mt-1 text-sm text-green-800/80">
          Find nearby recycling, compost, e-waste, and hazardous drop-off
          points.
        </p>
      </div>

      {/* Item Disposal Tip Banner for active category */}
      {activeRule && (
        <div className="rounded-2xl border border-green-200 bg-green-50 p-4 text-green-950">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-green-700">
              {activeRule.category} Disposal Tip
            </span>
            <span className="rounded-full border border-green-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-green-800">
              Bin: {activeRule.binColor}
            </span>
          </div>
          <p className="mt-1.5 text-sm leading-relaxed text-green-900">
            {activeRule.disposalTip}
          </p>
        </div>
      )}

      {/* Geolocation trigger button (only requests permission when tapped) */}
      <button
        type="button"
        onClick={handleFindDisposalPoint}
        disabled={isLocating}
        className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-green-600 px-5 text-base font-semibold text-white shadow-sm active:bg-green-700 disabled:opacity-60"
      >
        {isLocating && (
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
        )}
        {isLocating ? "Finding your location..." : "Find disposal point"}
      </button>

      {/* Area Fallback when geolocation is denied or unavailable */}
      {showAreaFallback && (
        <div className="flex flex-col gap-3 rounded-2xl border border-green-200 bg-green-50/60 p-4">
          {areaError && (
            <p className="text-xs font-medium text-green-900">{areaError}</p>
          )}

          <form onSubmit={handleAreaSearch} className="flex gap-2">
            <input
              type="text"
              value={areaInput}
              onChange={(e) => setAreaInput(e.target.value)}
              placeholder="Enter an area name..."
              aria-label="Area name"
              className="min-h-[44px] flex-1 rounded-xl border border-green-200 bg-white px-3 text-sm text-green-950 placeholder:text-green-800/50 focus:border-green-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={isLocating}
              className="min-h-[44px] shrink-0 rounded-xl bg-green-600 px-4 text-sm font-semibold text-white active:bg-green-700 disabled:opacity-60"
            >
              Go
            </button>
          </form>

          <div className="flex flex-wrap gap-2">
            {PRESET_AREAS.map((area) => (
              <button
                key={area.name}
                type="button"
                onClick={() => handleSelectArea(area)}
                className="min-h-[44px] rounded-full border border-green-200 bg-white px-3.5 text-xs font-semibold text-green-900 active:bg-green-100"
              >
                {area.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Category Filter Pills */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setSelectedCategory("all")}
          className={`min-h-[44px] shrink-0 rounded-full border px-4 text-xs font-semibold transition-colors ${
            selectedCategory === "all"
              ? "border-green-600 bg-green-600 text-white"
              : "border-green-200 bg-white text-green-900 active:bg-green-50"
          }`}
        >
          All
        </button>
        {WASTE_CATEGORIES.map((category) => (
          <button
            key={category}
            type="button"
            onClick={() => setSelectedCategory(category)}
            className={`min-h-[44px] shrink-0 rounded-full border px-4 text-xs font-semibold capitalize transition-colors ${
              selectedCategory === category
                ? "border-green-600 bg-green-600 text-white"
                : "border-green-200 bg-white text-green-900 active:bg-green-50"
            }`}
          >
            {category}
          </button>
        ))}
      </div>

      {/* Loading Spinner & Skeleton */}
      {isBusy && (
        <div role="status" className="flex flex-col gap-2">
          <div className="flex items-center justify-center gap-2 rounded-xl border border-green-100 bg-green-50 px-4 py-2.5 text-xs font-semibold text-green-900">
            <span
              aria-hidden="true"
              className="h-4 w-4 animate-spin rounded-full border-2 border-green-700 border-t-transparent"
            />
            Loading disposal points...
          </div>
          {locations.length === 0 && (
            <div
              aria-hidden="true"
              className="h-20 w-full animate-pulse rounded-2xl bg-green-50"
            />
          )}
        </div>
      )}

      {/* Map Container */}
      <div className="overflow-hidden rounded-2xl border border-green-200 bg-green-50/40 shadow-xs">
        <LocationsMap
          center={coords}
          zoom={mapZoom}
          locations={locations}
          draftPosition={showSuggestForm ? draftPosition : null}
          onMapClick={
            showSuggestForm
              ? (lat, lng) => setDraftPosition([lat, lng])
              : undefined
          }
        />
      </div>

      {/* List View & Suggest Location Controls Below the Map */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setShowListView((prev) => !prev)}
          className="flex min-h-[48px] w-full items-center justify-center rounded-xl border border-green-200 bg-white px-3 text-xs font-semibold text-green-800 shadow-xs active:bg-green-50"
        >
          {showListView
            ? `Hide List (${locations.length})`
            : `List View (${locations.length})`}
        </button>
        <button
          type="button"
          onClick={() => setShowSuggestForm((prev) => !prev)}
          className="flex min-h-[48px] w-full items-center justify-center rounded-xl border border-green-600 bg-white px-3 text-xs font-semibold text-green-700 shadow-xs active:bg-green-50"
        >
          {showSuggestForm ? "Hide Form" : "Suggest a location"}
        </button>
      </div>

      {showSuggestForm && (
        <SuggestLocationForm
          draftPosition={draftPosition}
          onSetPosition={(pos) => {
            setDraftPosition(pos);
            setCoords(pos);
            setMapZoom(FOCUSED_ZOOM);
          }}
          onClearPosition={() => setDraftPosition(null)}
          onClose={() => {
            setShowSuggestForm(false);
            setDraftPosition(null);
          }}
        />
      )}

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {errorMessage}
        </div>
      )}

      {checkinMessage && (
        <div
          role="status"
          className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-900"
        >
          {checkinMessage}
        </div>
      )}

      {checkinError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {checkinError}
        </div>
      )}

      {/* Distance-sorted List View */}
      {showListView && !isLoading && !errorMessage && (
        <div className="flex flex-col gap-3">
          {locations.length === 0 ? (
            <div className="rounded-2xl border border-green-100 bg-green-50/60 p-5 text-center text-sm font-medium text-green-800">
              No disposal locations found for this filter.
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
              {locations.map((loc) => (
                <li
                  key={loc.id}
                  className="flex flex-col gap-2 rounded-2xl border border-green-100 bg-white p-4 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-base font-semibold text-green-950">
                        {loc.name}
                      </p>
                      <p className="text-xs font-medium capitalize text-green-700">
                        {loc.type}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full border border-green-200 bg-green-50 px-2.5 py-1 text-xs font-bold text-green-800">
                      {loc.distance} km
                    </span>
                  </div>

                  <p className="text-xs text-green-900/80">
                    <span className="font-semibold">Accepts:</span>{" "}
                    {loc.acceptedCategories.join(", ")}
                  </p>
                  <p className="text-xs text-green-900/80">
                    <span className="font-semibold">Hours:</span>{" "}
                    {loc.openingHours}
                  </p>

                  <div className="mt-1 flex flex-col gap-2">
                    {scanId && (
                      <button
                        type="button"
                        disabled={checkingInId === loc.id}
                        onClick={() => handleCheckIn(loc.id)}
                        className="flex min-h-[44px] items-center justify-center rounded-xl border border-green-600 bg-white px-4 text-xs font-semibold text-green-700 active:bg-green-50 disabled:opacity-60"
                      >
                        {checkingInId === loc.id
                          ? "Checking in..."
                          : "Check in here"}
                      </button>
                    )}
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${loc.latitude},${loc.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-h-[44px] items-center justify-center rounded-xl bg-green-600 px-4 text-xs font-semibold text-white active:bg-green-700"
                    >
                      Get directions
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
