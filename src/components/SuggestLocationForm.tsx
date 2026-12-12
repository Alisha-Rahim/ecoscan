"use client";

import { useState } from "react";
import { WASTE_CATEGORIES, type WasteCategory } from "@/types";

const LOCATION_TYPES = [
  "recycling center",
  "compost point",
  "e-waste drop-off",
  "hazardous waste facility",
  "general bin",
] as const;

interface SuggestLocationFormProps {
  draftPosition: [number, number] | null;
  onSetPosition: (position: [number, number]) => void;
  onClearPosition: () => void;
  onClose: () => void;
}

export function SuggestLocationForm({
  draftPosition,
  onSetPosition,
  onClearPosition,
  onClose,
}: SuggestLocationFormProps) {
  const [name, setName] = useState("");
  const [type, setType] = useState<(typeof LOCATION_TYPES)[number]>(
    "recycling center",
  );
  const [acceptedCategories, setAcceptedCategories] = useState<WasteCategory[]>(
    ["plastic"],
  );
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");
  const [isLocating, setIsLocating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleUseCurrentLocation = () => {
    setErrorMessage(null);

    if (!navigator.geolocation) {
      setErrorMessage(
        "Geolocation is not supported in this browser. Tap the map or enter an address instead.",
      );
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        onSetPosition([position.coords.latitude, position.coords.longitude]);
        setIsLocating(false);
      },
      () => {
        setIsLocating(false);
        setErrorMessage(
          "Could not get your location. Allow location permission, tap the map, or enter an address.",
        );
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const toggleCategory = (category: WasteCategory) => {
    setAcceptedCategories((prev) =>
      prev.includes(category)
        ? prev.filter((item) => item !== category)
        : [...prev, category],
    );
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (acceptedCategories.length === 0) {
      setErrorMessage("Select at least one accepted category.");
      return;
    }

    if (!draftPosition && address.trim().length < 3) {
      setErrorMessage(
        "Tap a spot on the map above or enter an address.",
      );
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch("/api/locations/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          type,
          acceptedCategories,
          address: address.trim() || undefined,
          latitude: draftPosition?.[0],
          longitude: draftPosition?.[1],
          note: note.trim() || undefined,
        }),
      });

      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error || "Could not submit suggestion.");
      }

      setSuccessMessage(
        "Suggestion submitted! It will appear on the map once approved by an admin.",
      );
      setName("");
      setAddress("");
      setNote("");
      onClearPosition();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to submit suggestion.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-3 rounded-2xl border border-green-200 bg-green-50/50 p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-bold text-green-900">
          Suggest a Location
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-[44px] items-center justify-center px-3 text-xs font-semibold text-green-800 underline underline-offset-2"
        >
          Close
        </button>
      </div>

      <div className="flex flex-col gap-1">
        <label
          htmlFor="suggest-name"
          className="text-xs font-semibold text-green-900"
        >
          Location name
        </label>
        <input
          id="suggest-name"
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. West Gate Recycling Kiosk"
          className="min-h-[44px] rounded-xl border border-green-200 bg-white px-3 text-sm text-green-950 focus:border-green-600 focus:outline-none"
        />
      </div>

      <div className="flex flex-col gap-1">
        <label
          htmlFor="suggest-type"
          className="text-xs font-semibold text-green-900"
        >
          Type
        </label>
        <select
          id="suggest-type"
          value={type}
          onChange={(e) =>
            setType(e.target.value as (typeof LOCATION_TYPES)[number])
          }
          className="min-h-[44px] rounded-xl border border-green-200 bg-white px-3 text-sm capitalize text-green-950 focus:border-green-600 focus:outline-none"
        >
          {LOCATION_TYPES.map((locType) => (
            <option key={locType} value={locType} className="capitalize">
              {locType}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-green-900">
          Accepted categories
        </span>
        <div className="flex flex-wrap gap-1.5">
          {WASTE_CATEGORIES.map((category) => {
            const selected = acceptedCategories.includes(category);
            return (
              <button
                key={category}
                type="button"
                onClick={() => toggleCategory(category)}
                className={`min-h-[44px] rounded-full border px-3.5 text-xs font-semibold capitalize transition-colors ${
                  selected
                    ? "border-green-600 bg-green-600 text-white"
                    : "border-green-200 bg-white text-green-900"
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="suggest-address"
          className="text-xs font-semibold text-green-900"
        >
          Position (GPS, map tap, or address)
        </label>
        <button
          type="button"
          onClick={handleUseCurrentLocation}
          disabled={isLocating || isSubmitting}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-green-600 bg-white px-3 text-xs font-semibold text-green-700 active:bg-green-50 disabled:opacity-60"
        >
          {isLocating && (
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-green-600 border-t-transparent" />
          )}
          {isLocating ? "Tracking your location..." : "Use my current location"}
        </button>
        <input
          id="suggest-address"
          type="text"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="Or enter street address / landmark"
          className="min-h-[44px] rounded-xl border border-green-200 bg-white px-3 text-sm text-green-950 focus:border-green-600 focus:outline-none"
        />
        {draftPosition ? (
          <div className="flex items-center justify-between text-[11px] text-green-800">
            <span>
              Map pin: {draftPosition[0].toFixed(5)},{" "}
              {draftPosition[1].toFixed(5)}
            </span>
            <button
              type="button"
              onClick={onClearPosition}
              className="inline-flex min-h-[44px] items-center px-2 font-semibold text-green-800 underline"
            >
              Clear pin
            </button>
          </div>
        ) : (
          <p className="text-[11px] text-green-800/75">
            Tip: tap anywhere on the map above to drop a pin.
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <label
          htmlFor="suggest-note"
          className="text-xs font-semibold text-green-900"
        >
          Note (optional)
        </label>
        <textarea
          id="suggest-note"
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Opening hours, entrance details, etc."
          className="rounded-xl border border-green-200 bg-white p-3 text-sm text-green-950 focus:border-green-600 focus:outline-none"
        />
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
        >
          {errorMessage}
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="rounded-xl border border-green-200 bg-white px-3 py-2 text-xs font-medium text-green-800"
        >
          {successMessage}
        </div>
      )}

      <button
        type="submit"
        disabled={isSubmitting}
        className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-green-600 px-4 text-sm font-semibold text-white shadow-xs active:bg-green-700 disabled:opacity-60"
      >
        {isSubmitting ? "Submitting..." : "Submit suggestion"}
      </button>
    </form>
  );
}
