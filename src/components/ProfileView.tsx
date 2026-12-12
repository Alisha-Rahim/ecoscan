"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase-browser";
import { WASTE_CATEGORIES, type WasteCategory } from "@/types";

export interface ScanHistoryEntry {
  id: string;
  createdAt: string;
  items: Array<{
    name: string;
    category: WasteCategory;
  }>;
}

interface ProfileViewProps {
  email: string;
  displayName: string;
  totalPoints: number;
  totalItemsSorted: number;
  estimatedKgDiverted: number;
  categoryCounts: Record<WasteCategory, number>;
  scanHistory: ScanHistoryEntry[];
  loadError?: string | null;
}

export function ProfileView({
  email,
  displayName,
  totalPoints,
  totalItemsSorted,
  estimatedKgDiverted,
  categoryCounts,
  scanHistory,
  loadError,
}: ProfileViewProps) {
  const router = useRouter();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSignOut = async () => {
    setIsSigningOut(true);
    try {
      const supabase = createBrowserSupabaseClient();
      await supabase.auth.signOut();
      router.push("/login");
      router.refresh();
    } finally {
      setIsSigningOut(false);
    }
  };

  const handleDeleteAccount = async () => {
    setIsDeleting(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/account", {
        method: "DELETE",
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(payload.error || "Could not delete your account.");
      }

      const supabase = createBrowserSupabaseClient();
      await supabase.auth.signOut();
      router.push("/login");
      router.refresh();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to delete account.",
      );
      setIsDeleting(false);
    }
  };

  return (
    <section className="flex flex-1 flex-col gap-5 px-5 py-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-green-900">
          Profile
        </h1>
        <p className="mt-1 text-sm text-green-900">
          Your EcoScan account, impact, and scan history.
        </p>
      </div>

      {loadError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {loadError}
        </div>
      )}

      {/* Account & Points Summary */}
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-green-100 bg-green-50/60 p-5">
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-bold text-green-950">
            {displayName}
          </p>
          <p className="truncate text-xs text-green-800/80">{email}</p>
        </div>
        <div className="shrink-0 rounded-xl bg-green-600 px-3.5 py-2 text-center text-white">
          <p className="text-lg font-bold leading-tight">{totalPoints}</p>
          <p className="text-[10px] font-medium uppercase tracking-wide text-green-100">
            Points
          </p>
        </div>
      </div>

      {/* Impact Summary */}
      <div className="flex flex-col gap-3 rounded-2xl border border-green-100 bg-white p-4 shadow-xs">
        <h2 className="text-base font-semibold text-green-900">
          Impact Summary
        </h2>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-green-50 p-3 text-center">
            <p className="text-2xl font-bold text-green-800">
              {totalItemsSorted}
            </p>
            <p className="text-xs font-medium text-green-900/80">
              Items sorted
            </p>
          </div>
          <div className="rounded-xl bg-green-50 p-3 text-center">
            <p className="text-2xl font-bold text-green-800">
              {estimatedKgDiverted.toFixed(2)} kg
            </p>
            <p className="text-xs font-medium text-green-900/80">
              Est. waste diverted
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
          {WASTE_CATEGORIES.map((category) => (
            <div
              key={category}
              className="flex items-center justify-between rounded-lg border border-green-100 bg-green-50/40 px-3 py-1.5"
            >
              <span className="capitalize text-green-900">{category}</span>
              <span className="font-bold text-green-800">
                {categoryCounts[category]}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Scan History */}
      <div className="flex flex-col gap-2.5">
        <h2 className="text-base font-semibold text-green-900">
          Scan History
        </h2>
        {scanHistory.length === 0 ? (
          <div className="rounded-2xl border border-green-100 bg-green-50/50 p-5 text-center text-sm text-green-800/80">
            No scans recorded yet.
          </div>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {scanHistory.map((scan) => (
              <li
                key={scan.id}
                className="flex flex-col gap-1.5 rounded-2xl border border-green-100 bg-white p-4 shadow-xs"
              >
                <p className="text-[11px] font-medium text-green-700">
                  {new Date(scan.createdAt).toLocaleDateString(undefined, {
                    year: "numeric",
                    month: "short",
                    day: "numeric",
                  })}
                </p>
                {scan.items.length === 0 ? (
                  <p className="text-xs text-green-800/75">No waste items</p>
                ) : (
                  <ul className="flex flex-wrap gap-1.5">
                    {scan.items.map((item, idx) => (
                      <li
                        key={`${scan.id}-${idx}`}
                        className="rounded-full border border-green-200 bg-green-50 px-2.5 py-0.5 text-xs text-green-900"
                      >
                        {item.name}{" "}
                        <span className="font-semibold capitalize">
                          ({item.category})
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {errorMessage}
        </div>
      )}

      {/* Account Actions */}
      <div className="flex flex-col gap-3 pt-1">
        <Link
          href="/privacy"
          className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-green-100 bg-green-50/50 px-5 text-xs font-semibold text-green-800 underline underline-offset-2 active:bg-green-100"
        >
          Privacy Policy
        </Link>

        <button
          type="button"
          onClick={handleSignOut}
          disabled={isSigningOut || isDeleting}
          className="flex min-h-[52px] w-full items-center justify-center rounded-xl border border-green-200 bg-white px-5 text-base font-semibold text-green-800 shadow-xs active:bg-green-50 disabled:opacity-60"
        >
          {isSigningOut ? "Signing out..." : "Sign out"}
        </button>

        {!showDeleteConfirm ? (
          <button
            type="button"
            onClick={() => setShowDeleteConfirm(true)}
            disabled={isSigningOut || isDeleting}
            className="flex min-h-[48px] w-full items-center justify-center rounded-xl border border-red-200 bg-white px-5 text-sm font-semibold text-red-700 active:bg-red-50 disabled:opacity-60"
          >
            Delete my account
          </button>
        ) : (
          <div className="flex flex-col gap-3 rounded-2xl border border-red-200 bg-red-50 p-4">
            <p className="text-xs font-medium text-red-900">
              Are you sure? This permanently deletes your profile, scan history,
              and points ledger.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                disabled={isDeleting}
                className="min-h-[44px] rounded-xl border border-red-200 bg-white px-3 text-xs font-semibold text-red-800 active:bg-red-100 disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteAccount}
                disabled={isDeleting}
                className="min-h-[44px] rounded-xl bg-red-600 px-3 text-xs font-semibold text-white active:bg-red-700 disabled:opacity-60"
              >
                {isDeleting ? "Deleting..." : "Confirm Delete"}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
