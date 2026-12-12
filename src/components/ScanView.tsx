"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { triggerPointsConfetti } from "@/lib/confetti";
import { LOW_CONFIDENCE_THRESHOLD } from "@/lib/helpers";
import {
  WASTE_CATEGORIES,
  type EnrichedDetectedItem,
  type EnrichedScanResult,
  type MaterialRule,
  type WasteCategory,
} from "@/types";

const MAX_IMAGE_WIDTH = 1024;
const JPEG_QUALITY = 0.8;

const CATEGORY_BADGE_STYLES: Record<EnrichedDetectedItem["category"], string> =
  {
    plastic: "bg-blue-50 text-blue-700 border-blue-200",
    paper: "bg-amber-50 text-amber-800 border-amber-200",
    metal: "bg-slate-100 text-slate-700 border-slate-200",
    glass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    biodegradable: "bg-green-50 text-green-700 border-green-200",
    electronic: "bg-purple-50 text-purple-700 border-purple-200",
    hazardous: "bg-red-50 text-red-700 border-red-200",
  };

function canvasToJpegBlob(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Could not encode image as JPEG."));
          return;
        }
        resolve(blob);
      },
      "image/jpeg",
      quality,
    );
  });
}

async function resizeImageSourceToJpeg(
  source: File | HTMLVideoElement,
): Promise<{ blob: Blob; previewUrl: string }> {
  let sourceWidth: number;
  let sourceHeight: number;
  let drawable: CanvasImageSource;
  let cleanupUrl: string | null = null;

  if (source instanceof HTMLVideoElement) {
    sourceWidth = source.videoWidth;
    sourceHeight = source.videoHeight;
    drawable = source;
  } else {
    const objectUrl = URL.createObjectURL(source);
    cleanupUrl = objectUrl;
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Could not read selected image."));
      img.src = objectUrl;
    });
    sourceWidth = img.naturalWidth;
    sourceHeight = img.naturalHeight;
    drawable = img;
  }

  try {
    if (!sourceWidth || !sourceHeight) {
      throw new Error("Image has invalid dimensions.");
    }

    const scale =
      sourceWidth > MAX_IMAGE_WIDTH ? MAX_IMAGE_WIDTH / sourceWidth : 1;
    const targetWidth = Math.round(sourceWidth * scale);
    const targetHeight = Math.round(sourceHeight * scale);

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas 2D context is not available.");
    }

    ctx.drawImage(drawable, 0, 0, targetWidth, targetHeight);
    const blob = await canvasToJpegBlob(canvas, JPEG_QUALITY);
    const previewUrl = URL.createObjectURL(blob);

    return { blob, previewUrl };
  } finally {
    if (cleanupUrl) {
      URL.revokeObjectURL(cleanupUrl);
    }
  }
}

export function ScanView() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [imageBlob, setImageBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<EnrichedScanResult | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [savingIndex, setSavingIndex] = useState<number | null>(null);
  const [correctedItems, setCorrectedItems] = useState<Record<number, boolean>>(
    {},
  );
  const [correctionStatus, setCorrectionStatus] = useState<
    Record<number, string>
  >({});

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraOpen(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const setPreparedImage = (blob: Blob, nextPreviewUrl: string) => {
    setImageBlob(blob);
    setPreviewUrl(nextPreviewUrl);
    setScanResult(null);
    setErrorMessage(null);
    setEditingIndex(null);
    setCorrectedItems({});
    setCorrectionStatus({});
  };

  const handleOpenCamera = async () => {
    setErrorMessage(null);
    setScanResult(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMessage("Camera access is not supported in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      streamRef.current = stream;
      setIsCameraOpen(true);

      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch {
      setErrorMessage(
        "Unable to access camera. Please allow camera permissions or upload a photo instead.",
      );
    }
  };

  const handleCapturePhoto = async () => {
    if (!videoRef.current) {
      setErrorMessage("Camera preview is not ready yet.");
      return;
    }

    try {
      const { blob, previewUrl: nextUrl } = await resizeImageSourceToJpeg(
        videoRef.current,
      );
      stopCamera();
      setPreparedImage(blob, nextUrl);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to capture photo.",
      );
    }
  };

  const handleFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }

    stopCamera();
    setErrorMessage(null);

    try {
      const { blob, previewUrl: nextUrl } = await resizeImageSourceToJpeg(file);
      setPreparedImage(blob, nextUrl);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to process selected file.",
      );
    }
  };

  const handleRetake = () => {
    setImageBlob(null);
    setPreviewUrl(null);
    setScanResult(null);
    setErrorMessage(null);
    setEditingIndex(null);
    setCorrectedItems({});
    setCorrectionStatus({});
    void handleOpenCamera();
  };

  const handleClear = () => {
    stopCamera();
    setImageBlob(null);
    setPreviewUrl(null);
    setScanResult(null);
    setErrorMessage(null);
    setEditingIndex(null);
    setCorrectedItems({});
    setCorrectionStatus({});
  };

  const handleScan = async () => {
    if (!imageBlob) {
      setErrorMessage("Please take or upload a photo first.");
      return;
    }

    setIsScanning(true);
    setErrorMessage(null);

    try {
      const formData = new FormData();
      formData.append("image", imageBlob, "scan.jpg");

      const response = await fetch("/api/classify", {
        method: "POST",
        body: formData,
      });

      let payload: (EnrichedScanResult & { error?: string }) | null = null;
      try {
        payload = (await response.json()) as EnrichedScanResult & {
          error?: string;
        };
      } catch {
        throw new Error(
          "Received an invalid response from the server. Please try again.",
        );
      }

      if (!response.ok) {
        throw new Error(
          payload?.error || "Could not classify the image. Please try again.",
        );
      }

      if (!payload || !Array.isArray(payload.items)) {
        throw new Error(
          "Received an unexpected scan result format. Please try again.",
        );
      }

      setScanResult(payload);
      if (payload.pointsEarned && payload.pointsEarned > 0) {
        triggerPointsConfetti();
      }
      setEditingIndex(null);
      setCorrectedItems({});
      setCorrectionStatus({});
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Something went wrong while scanning. Please try again.",
      );
    } finally {
      setIsScanning(false);
    }
  };

  const handleCategoryCorrection = async (
    index: number,
    correctedCategory: WasteCategory,
  ) => {
    if (!scanResult) {
      return;
    }

    const item = scanResult.items[index];
    if (!item) {
      return;
    }

    setSavingIndex(index);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/corrections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          originalCategory: item.category,
          correctedCategory,
          scanId: scanResult.scanId ?? null,
        }),
      });

      const payload = (await response.json()) as {
        rule?: MaterialRule;
        saved?: boolean;
        warning?: string;
        error?: string;
      };

      if (!response.ok || !payload.rule) {
        throw new Error(payload.error || "Could not update category.");
      }

      const updatedRule = payload.rule;

      setScanResult((prev) => {
        if (!prev) {
          return prev;
        }
        const nextItems = prev.items.map((existing, i) =>
          i === index
            ? {
                ...existing,
                category: updatedRule.category,
                recyclable: updatedRule.recyclable,
                biodegradable: updatedRule.biodegradable,
                binColor: updatedRule.binColor,
                disposalTip: updatedRule.disposalTip,
              }
            : existing,
        );
        return { ...prev, items: nextItems };
      });

      setCorrectedItems((prev) => ({ ...prev, [index]: true }));
      setCorrectionStatus((prev) => ({
        ...prev,
        [index]: payload.saved
          ? "Correction saved."
          : "Verdict updated (not saved to database yet).",
      }));
      setEditingIndex(null);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to save correction.",
      );
    } finally {
      setSavingIndex(null);
    }
  };

  return (
    <section className="flex flex-1 flex-col gap-5 px-5 py-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-green-900">
          Scan Waste
        </h1>
        <p className="mt-1 text-sm text-green-800/80">
          Take a photo or upload an image to identify items and their waste
          categories.
        </p>
      </div>

      {/* Hidden device file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Camera / Preview / Empty State */}
      {isCameraOpen ? (
        <div className="flex flex-col gap-3">
          <div className="overflow-hidden rounded-2xl border border-green-200 bg-black">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="aspect-[4/3] w-full object-cover"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={stopCamera}
              className="flex min-h-[52px] items-center justify-center rounded-xl border border-green-200 bg-white px-4 text-sm font-semibold text-green-800 active:bg-green-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleCapturePhoto}
              className="flex min-h-[52px] items-center justify-center rounded-xl bg-green-600 px-4 text-sm font-semibold text-white shadow-sm active:bg-green-700"
            >
              Capture
            </button>
          </div>
        </div>
      ) : previewUrl ? (
        <div className="flex flex-col gap-3">
          <div className="overflow-hidden rounded-2xl border border-green-200 bg-green-50/40">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt="Selected waste preview"
              className="max-h-80 w-full object-contain"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleRetake}
              disabled={isScanning}
              className="flex min-h-[52px] items-center justify-center rounded-xl border border-green-200 bg-white px-4 text-sm font-semibold text-green-800 active:bg-green-50 disabled:opacity-50"
            >
              Retake
            </button>
            <button
              type="button"
              onClick={handleScan}
              disabled={isScanning}
              className="flex min-h-[52px] items-center justify-center rounded-xl bg-green-600 px-4 text-sm font-semibold text-white shadow-sm active:bg-green-700 disabled:opacity-60"
            >
              {isScanning ? "Scanning..." : "Scan"}
            </button>
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isScanning}
            className="flex min-h-[48px] items-center justify-center rounded-xl border border-green-100 bg-green-50/60 px-4 text-sm font-medium text-green-800 active:bg-green-100 disabled:opacity-50"
          >
            Choose Another Image
          </button>
          <button
            type="button"
            onClick={handleClear}
            disabled={isScanning}
            className="inline-flex min-h-[44px] items-center justify-center text-xs font-semibold text-green-800 underline underline-offset-2 disabled:opacity-50"
          >
            Clear photo
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3 rounded-2xl border border-dashed border-green-200 bg-green-50/50 p-6 text-center">
          <p className="text-sm text-green-900">
            Point your camera at waste items or pick a photo from your device.
          </p>
          <div className="mt-1 flex flex-col gap-3">
            <button
              type="button"
              onClick={handleOpenCamera}
              className="flex min-h-[52px] w-full items-center justify-center rounded-xl bg-green-600 px-5 text-base font-semibold text-white shadow-sm active:bg-green-700"
            >
              Use Camera
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex min-h-[52px] w-full items-center justify-center rounded-xl border border-green-200 bg-white px-5 text-base font-semibold text-green-800 active:bg-green-50"
            >
              Upload from Device
            </button>
          </div>
        </div>
      )}

      {/* Loading Indicator & Skeleton */}
      {isScanning && (
        <div role="status" className="flex flex-col gap-3">
          <div className="flex items-center justify-center gap-2 rounded-xl border border-green-100 bg-green-50 px-4 py-3 text-sm font-medium text-green-900">
            <span
              aria-hidden="true"
              className="h-4 w-4 animate-spin rounded-full border-2 border-green-700 border-t-transparent"
            />
            Analyzing photo with AI...
          </div>
          <div
            aria-hidden="true"
            className="h-28 w-full animate-pulse rounded-2xl bg-green-50"
          />
        </div>
      )}

      {/* Friendly Error Message */}
      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {errorMessage}
        </div>
      )}

      {/* Detection Results */}
      {scanResult && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-green-900">
              Detected Items
            </h2>
            {scanResult.items.length > 0 &&
              (scanResult.pointsEarned && scanResult.pointsEarned > 0 ? (
                <span className="rounded-full border border-green-200 bg-green-50 px-3 py-1 text-xs font-semibold text-green-800">
                  +{scanResult.pointsEarned} pts earned
                </span>
              ) : scanResult.isAuthenticated ? (
                <span className="rounded-full border border-green-200 bg-green-50 px-3 py-1 text-xs font-semibold text-green-800">
                  Signed in
                </span>
              ) : (
                <Link
                  href="/login?next=/"
                  className="inline-flex min-h-[44px] items-center px-1 text-xs font-semibold text-green-800 underline underline-offset-2"
                >
                  Sign in to earn points
                </Link>
              ))}
          </div>

          {scanResult.items.length === 0 ? (
            <div className="rounded-2xl border border-green-100 bg-green-50/60 p-5 text-center text-sm font-medium text-green-800">
              No waste detected
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
              {scanResult.items.map((item, index) => {
                const isCorrected = Boolean(correctedItems[index]);
                const isLowConfidence =
                  !isCorrected && item.confidence < LOW_CONFIDENCE_THRESHOLD;
                const isEditing = editingIndex === index;
                const isSaving = savingIndex === index;

                return (
                  <li
                    key={`${item.name}-${index}`}
                    className="flex flex-col gap-3 rounded-2xl border border-green-100 bg-white p-4 shadow-xs"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-base font-semibold text-green-950">
                          {item.name}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          {isLowConfidence ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-yellow-300 bg-yellow-50 px-2.5 py-0.5 text-xs font-semibold text-yellow-900">
                              <svg
                                aria-hidden="true"
                                xmlns="http://www.w3.org/2000/svg"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth={2.5}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                className="h-3.5 w-3.5"
                              >
                                <path d="M12 9v4" />
                                <path d="M12 17h.01" />
                                <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
                              </svg>
                              Not sure
                            </span>
                          ) : (
                            <span
                              className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${
                                CATEGORY_BADGE_STYLES[item.category]
                              }`}
                            >
                              {item.category}
                            </span>
                          )}
                          {isCorrected && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-green-300 bg-green-50 px-2 py-0.5 text-[11px] font-semibold text-green-800">
                              <svg
                                aria-hidden="true"
                                xmlns="http://www.w3.org/2000/svg"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth={2.5}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                className="h-3 w-3"
                              >
                                <path d="M20 6 9 17l-5-5" />
                              </svg>
                              Fixed
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-lg font-bold text-green-800">
                          {Math.round(item.confidence * 100)}%
                        </p>
                        <p className="text-[11px] font-medium text-green-900">
                          confidence
                        </p>
                      </div>
                    </div>

                    {isLowConfidence ? (
                      <p className="rounded-xl border border-yellow-300 bg-yellow-50 px-3 py-2 text-xs leading-relaxed text-yellow-900">
                        Try another angle or better lighting.
                      </p>
                    ) : (
                      <>
                        <div className="flex flex-wrap gap-2 text-xs font-medium">
                          <span className="inline-flex items-center gap-1 rounded-lg border border-green-200 bg-green-50 px-2.5 py-1 text-green-950">
                            <svg
                              aria-hidden="true"
                              xmlns="http://www.w3.org/2000/svg"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth={2}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              className="h-3.5 w-3.5"
                            >
                              <path d="M3 6h18" />
                              <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                              <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                            </svg>
                            Bin: {item.binColor}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 ${
                              item.recyclable
                                ? "border-green-200 bg-green-50 text-green-900"
                                : "border-zinc-300 bg-zinc-50 text-zinc-800"
                            }`}
                          >
                            <svg
                              aria-hidden="true"
                              xmlns="http://www.w3.org/2000/svg"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth={2.5}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              className="h-3.5 w-3.5"
                            >
                              {item.recyclable ? (
                                <path d="M20 6 9 17l-5-5" />
                              ) : (
                                <>
                                  <path d="M18 6 6 18" />
                                  <path d="m6 6 12 12" />
                                </>
                              )}
                            </svg>
                            {item.recyclable ? "Recyclable" : "Not recyclable"}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 ${
                              item.biodegradable
                                ? "border-green-200 bg-green-50 text-green-900"
                                : "border-zinc-300 bg-zinc-50 text-zinc-800"
                            }`}
                          >
                            <svg
                              aria-hidden="true"
                              xmlns="http://www.w3.org/2000/svg"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth={2.5}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              className="h-3.5 w-3.5"
                            >
                              {item.biodegradable ? (
                                <path d="M20 6 9 17l-5-5" />
                              ) : (
                                <>
                                  <path d="M18 6 6 18" />
                                  <path d="m6 6 12 12" />
                                </>
                              )}
                            </svg>
                            {item.biodegradable
                              ? "Biodegradable"
                              : "Not biodegradable"}
                          </span>
                        </div>

                        <p className="rounded-xl bg-green-50 px-3 py-2 text-xs leading-relaxed text-green-950">
                          {item.disposalTip}
                        </p>
                      </>
                    )}

                    <div className="flex flex-col gap-2 border-t border-green-50 pt-2">
                      <Link
                        href={
                          scanResult.scanId
                            ? `/map?category=${encodeURIComponent(item.category)}&scanId=${encodeURIComponent(scanResult.scanId)}`
                            : `/map?category=${encodeURIComponent(item.category)}`
                        }
                        className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-green-600 px-4 text-xs font-semibold text-white shadow-xs active:bg-green-700"
                      >
                        Where do I throw this?
                      </Link>
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setEditingIndex(isEditing ? null : index)
                          }
                          disabled={isSaving}
                          className="min-h-[44px] rounded-lg border border-green-200 bg-white px-3 py-1.5 text-xs font-semibold text-green-800 active:bg-green-50 disabled:opacity-50"
                        >
                          {isEditing ? "Cancel" : "Wrong? Fix it"}
                        </button>
                        {correctionStatus[index] && (
                          <span className="text-[11px] text-green-700">
                            {correctionStatus[index]}
                          </span>
                        )}
                      </div>

                      {isEditing && (
                        <select
                          aria-label={`Correct category for ${item.name}`}
                          defaultValue=""
                          disabled={isSaving}
                          onChange={(e) => {
                            const value = e.target.value as WasteCategory | "";
                            if (value) {
                              void handleCategoryCorrection(index, value);
                            }
                          }}
                          className="min-h-[44px] w-full rounded-xl border border-green-300 bg-white px-3 py-2 text-sm font-medium text-green-950 focus:border-green-600 focus:outline-none"
                        >
                          <option value="" disabled>
                            {isSaving
                              ? "Updating..."
                              : "Select correct category..."}
                          </option>
                          {WASTE_CATEGORIES.map((category) => (
                            <option
                              key={category}
                              value={category}
                              className="capitalize"
                            >
                              {category}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
