import { describe, expect, it } from "vitest";
import { haversineDistanceKm } from "@/lib/helpers";

describe("haversineDistanceKm", () => {
  it("returns 0 for identical coordinates", () => {
    expect(haversineDistanceKm(28.6139, 77.209, 28.6139, 77.209)).toBe(0);
  });

  it("computes the approximate distance between New Delhi and Mumbai", () => {
    const distance = haversineDistanceKm(28.6139, 77.209, 19.076, 72.8777);
    expect(distance).toBeGreaterThan(1130);
    expect(distance).toBeLessThan(1170);
  });

  it("distinguishes points inside and outside a 100m check-in radius", () => {
    const baseLat = 28.6315;
    const baseLng = 77.2167;

    // ~55m north
    const nearMeters =
      haversineDistanceKm(baseLat, baseLng, baseLat + 0.0005, baseLng) * 1000;
    expect(nearMeters).toBeLessThan(100);

    // ~220m north
    const farMeters =
      haversineDistanceKm(baseLat, baseLng, baseLat + 0.002, baseLng) * 1000;
    expect(farMeters).toBeGreaterThan(100);
  });
});
