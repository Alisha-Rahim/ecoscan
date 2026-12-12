"use client";

import confetti from "canvas-confetti";

export function triggerPointsConfetti() {
  try {
    void confetti({
      particleCount: 70,
      spread: 65,
      origin: { y: 0.7 },
      colors: ["#16a34a", "#22c55e", "#86efac", "#facc15"],
    });
  } catch {
    // Ignore confetti errors in unsupported environments
  }
}
