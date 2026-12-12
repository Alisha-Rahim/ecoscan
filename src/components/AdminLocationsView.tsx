"use client";

import { useCallback, useEffect, useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase-browser";

interface PendingLocation {
  id: string;
  name: string;
  type: string;
  latitude: number;
  longitude: number;
  accepted_categories: string[];
  opening_hours: string;
  last_verified: string;
  address: string | null;
  note: string | null;
}

interface AdminMetrics {
  todayScans: number;
  totalScans: number;
  estimatedCostPerScanUsd: number;
  totalEstimatedCostUsd: number;
  perUserDailyLimit: number;
  globalDailyLimit: number;
  dailyStats: Array<{
    date: string;
    scans: number;
    estimatedCostUsd: number;
  }>;
}

export function AdminLocationsView() {
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [isSubmittingAuth, setIsSubmittingAuth] = useState(false);

  const [pending, setPending] = useState<PendingLocation[]>([]);
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [isLoadingList, setIsLoadingList] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadPending = useCallback(async (token: string) => {
    setIsLoadingList(true);
    setErrorMessage(null);

    try {
      const [locationsRes, metricsRes] = await Promise.all([
        fetch("/api/admin/locations", {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch("/api/admin/metrics", {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);

      const payload = (await locationsRes.json()) as {
        pending?: PendingLocation[];
        error?: string;
      };

      if (!locationsRes.ok) {
        throw new Error(payload.error || "Could not load pending suggestions.");
      }

      setPending(payload.pending ?? []);

      if (metricsRes.ok) {
        const metricsPayload = (await metricsRes.json()) as AdminMetrics;
        setMetrics(metricsPayload);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to load admin data.",
      );
    } finally {
      setIsLoadingList(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function initSession() {
      try {
        const supabase = createBrowserSupabaseClient();
        const { data } = await supabase.auth.getSession();
        if (!active) {
          return;
        }
        const session = data.session;
        if (session?.access_token) {
          setAccessToken(session.access_token);
          setUserEmail(session.user.email ?? null);
          void loadPending(session.access_token);
        }
      } catch (err) {
        if (active) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : "Supabase client is not configured.",
          );
        }
      } finally {
        if (active) {
          setIsAuthLoading(false);
        }
      }
    }

    void initSession();

    return () => {
      active = false;
    };
  }, [loadPending]);

  const handleSignIn = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setIsSubmittingAuth(true);

    try {
      const supabase = createBrowserSupabaseClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error || !data.session?.access_token) {
        throw new Error(error?.message || "Sign in failed.");
      }

      setAccessToken(data.session.access_token);
      setUserEmail(data.session.user.email ?? null);
      setPassword("");
      await loadPending(data.session.access_token);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Unable to sign in.",
      );
    } finally {
      setIsSubmittingAuth(false);
    }
  };

  const handleSignOut = async () => {
    try {
      const supabase = createBrowserSupabaseClient();
      await supabase.auth.signOut();
    } finally {
      setAccessToken(null);
      setUserEmail(null);
      setPending([]);
      setErrorMessage(null);
    }
  };

  const handleModeration = async (id: string, action: "approve" | "reject") => {
    if (!accessToken) {
      return;
    }

    setBusyId(id);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/admin/locations", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ id, action }),
      });

      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error || "Failed to update suggestion.");
      }

      setPending((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to update suggestion.",
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="flex flex-1 flex-col gap-4 px-5 py-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-green-900">
            Admin Review
          </h1>
          <p className="mt-1 text-sm text-green-800/80">
            Approve or reject suggested disposal locations.
          </p>
        </div>
        {accessToken && (
          <button
            type="button"
            onClick={handleSignOut}
            className="min-h-[44px] shrink-0 rounded-xl border border-green-200 bg-white px-3.5 text-xs font-semibold text-green-900 active:bg-green-50"
          >
            Sign out
          </button>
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

      {isAuthLoading ? (
        <div role="status" className="flex flex-col gap-3">
          <div className="h-24 w-full animate-pulse rounded-2xl bg-green-50" />
          <div className="h-24 w-full animate-pulse rounded-2xl bg-green-50" />
        </div>
      ) : !accessToken ? (
        <form
          onSubmit={handleSignIn}
          className="flex flex-col gap-3 rounded-2xl border border-green-200 bg-green-50/50 p-5"
        >
          <p className="text-xs font-medium text-green-900">
            Sign in with your admin Supabase account (`ADMIN_EMAIL`).
          </p>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Admin email"
            aria-label="Admin email"
            className="min-h-[48px] rounded-xl border border-green-200 bg-white px-3 text-sm text-green-950 focus:border-green-600 focus:outline-none"
          />
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            aria-label="Password"
            className="min-h-[48px] rounded-xl border border-green-200 bg-white px-3 text-sm text-green-950 focus:border-green-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={isSubmittingAuth}
            className="flex min-h-[48px] items-center justify-center rounded-xl bg-green-600 px-4 text-sm font-semibold text-white active:bg-green-700 disabled:opacity-60"
          >
            {isSubmittingAuth ? "Signing in..." : "Sign in"}
          </button>
        </form>
      ) : (
        <div className="flex flex-col gap-3">
          {userEmail && (
            <p className="text-xs text-green-800/80">
              Signed in as <span className="font-semibold">{userEmail}</span>
            </p>
          )}

          {metrics && (
            <div className="flex flex-col gap-3 rounded-2xl border border-green-100 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-green-900">
                  Scans &amp; Estimated API Cost
                </h2>
                <span className="text-[11px] font-medium text-green-800">
                  ${metrics.estimatedCostPerScanUsd.toFixed(4)}/scan
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-green-50 p-3 text-center">
                  <p className="text-2xl font-bold text-green-800">
                    {metrics.todayScans}
                  </p>
                  <p className="text-xs font-medium text-green-900">
                    Scans today (limit {metrics.globalDailyLimit})
                  </p>
                </div>
                <div className="rounded-xl bg-green-50 p-3 text-center">
                  <p className="text-2xl font-bold text-green-800">
                    ${metrics.totalEstimatedCostUsd.toFixed(4)}
                  </p>
                  <p className="text-xs font-medium text-green-900">
                    14-day est. cost ({metrics.totalScans} scans)
                  </p>
                </div>
              </div>

              {metrics.dailyStats.length === 0 ? (
                <p className="text-center text-xs text-green-900">
                  No scans recorded in the last 14 days.
                </p>
              ) : (
                <ul className="flex flex-col gap-1.5 text-xs">
                  {metrics.dailyStats.map((day) => (
                    <li
                      key={day.date}
                      className="flex items-center justify-between rounded-lg border border-green-100 bg-green-50/40 px-3 py-1.5"
                    >
                      <span className="font-medium text-green-950">
                        {day.date}
                      </span>
                      <span className="text-green-900">
                        <span className="font-bold">{day.scans}</span> scans ·{" "}
                        <span className="font-semibold">
                          ${day.estimatedCostUsd.toFixed(4)}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <h2 className="text-base font-semibold text-green-900">
            Pending Location Suggestions
          </h2>

          {isLoadingList ? (
            <div role="status" className="flex flex-col gap-3">
              <div className="h-28 w-full animate-pulse rounded-2xl bg-green-50" />
              <div className="h-28 w-full animate-pulse rounded-2xl bg-green-50" />
            </div>
          ) : pending.length === 0 ? (
            <div className="rounded-2xl border border-green-100 bg-green-50/60 p-6 text-center text-sm font-medium text-green-800">
              No pending location suggestions.
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
              {pending.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-col gap-2 rounded-2xl border border-green-100 bg-white p-4 shadow-xs"
                >
                  <div>
                    <p className="text-base font-semibold text-green-950">
                      {item.name}
                    </p>
                    <p className="text-xs font-medium capitalize text-green-700">
                      {item.type}
                    </p>
                  </div>

                  <p className="text-xs text-green-900/80">
                    <span className="font-semibold">Categories:</span>{" "}
                    {item.accepted_categories.join(", ")}
                  </p>
                  {item.address && (
                    <p className="text-xs text-green-900/80">
                      <span className="font-semibold">Address:</span>{" "}
                      {item.address}
                    </p>
                  )}
                  <p className="text-xs text-green-900/80">
                    <span className="font-semibold">Coordinates:</span>{" "}
                    {item.latitude.toFixed(5)}, {item.longitude.toFixed(5)}
                  </p>
                  {item.note && (
                    <p className="rounded-xl bg-green-50/70 px-3 py-2 text-xs text-green-900">
                      {item.note}
                    </p>
                  )}

                  <div className="mt-1 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleModeration(item.id, "reject")}
                      className="flex min-h-[44px] items-center justify-center rounded-xl border border-red-200 bg-white px-3 text-xs font-semibold text-red-700 active:bg-red-50 disabled:opacity-50"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleModeration(item.id, "approve")}
                      className="flex min-h-[44px] items-center justify-center rounded-xl bg-green-600 px-3 text-xs font-semibold text-white active:bg-green-700 disabled:opacity-50"
                    >
                      Approve
                    </button>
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
