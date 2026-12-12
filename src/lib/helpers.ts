import type { WasteCategory } from "@/types";

/**
 * Minimum confidence score (0–1) required to display a confident waste verdict.
 */
export const LOW_CONFIDENCE_THRESHOLD = 0.6;

/**
 * Estimated Gemini API cost in USD per image scan.
 */
export const ESTIMATED_COST_PER_SCAN_USD = 0.0005;

/**
 * Estimated average weight in kilograms per item for each waste category.
 */
export const CATEGORY_AVERAGE_WEIGHT_KG: Record<WasteCategory, number> = {
  plastic: 0.05,
  paper: 0.08,
  metal: 0.04,
  glass: 0.25,
  biodegradable: 0.15,
  electronic: 0.4,
  hazardous: 0.2,
};

const EARTH_RADIUS_KM = 6371;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Calculates the great-circle distance in kilometers between two coordinates
 * using the Haversine formula.
 */
export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}
