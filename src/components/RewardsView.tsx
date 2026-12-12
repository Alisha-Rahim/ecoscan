"use client";

import { useState } from "react";

interface LedgerItem {
  id: string;
  points: number;
  reason: string;
  createdAt: string;
}

export interface RewardCatalogItem {
  id: string;
  name: string;
  description: string;
  pointsRequired: number;
}

export interface BadgeStatus {
  id: string;
  label: string;
  description: string;
  unlocked: boolean;
}

interface RewardsViewProps {
  initialBalance: number;
  initialEntries: LedgerItem[];
  rewards: RewardCatalogItem[];
  badges: BadgeStatus[];
  loadError?: string | null;
}

function getLevelInfo(points: number): {
  name: string;
  nextLevelName: string | null;
  pointsToNext: number;
  progressPercent: number;
} {
  if (points < 100) {
    return {
      name: "Seedling",
      nextLevelName: "Sprout",
      pointsToNext: 100 - points,
      progressPercent: Math.max(0, Math.min(100, Math.round((points / 100) * 100))),
    };
  }
  if (points < 300) {
    return {
      name: "Sprout",
      nextLevelName: "Tree",
      pointsToNext: 300 - points,
      progressPercent: Math.round(((points - 100) / 200) * 100),
    };
  }
  if (points < 700) {
    return {
      name: "Tree",
      nextLevelName: "Forest",
      pointsToNext: 700 - points,
      progressPercent: Math.round(((points - 300) / 400) * 100),
    };
  }
  return {
    name: "Forest",
    nextLevelName: null,
    pointsToNext: 0,
    progressPercent: 100,
  };
}

export function RewardsView({
  initialBalance,
  initialEntries,
  rewards,
  badges,
  loadError,
}: RewardsViewProps) {
  const [balance, setBalance] = useState(initialBalance);
  const [entries, setEntries] = useState(initialEntries);
  const [redeemingId, setRedeemingId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const level = getLevelInfo(balance);

  const handleRedeem = async (reward: RewardCatalogItem) => {
    setRedeemingId(reward.id);
    setStatusMessage(null);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/rewards/redeem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rewardId: reward.id }),
      });

      const payload = (await response.json()) as {
        newBalance?: number;
        rewardName?: string;
        entry?: LedgerItem;
        error?: string;
      };

      if (!response.ok || typeof payload.newBalance !== "number") {
        throw new Error(payload.error || "Could not redeem reward.");
      }

      setBalance(payload.newBalance);
      if (payload.entry) {
        setEntries((prev) => [payload.entry!, ...prev]);
      }
      setStatusMessage(`Redeemed "${payload.rewardName ?? reward.name}"!`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to redeem reward.",
      );
    } finally {
      setRedeemingId(null);
    }
  };

  return (
    <section className="flex flex-1 flex-col gap-5 px-5 py-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-green-900">
          Rewards
        </h1>
        <p className="mt-1 text-sm text-green-900">
          Track your level, badges, and redeem EcoScan points.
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

      {/* Points Balance Card */}
      <div className="rounded-2xl border border-green-200 bg-green-600 p-6 text-center text-white shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wider text-green-100">
          Points Balance
        </p>
        <p className="mt-1 text-4xl font-bold">{balance}</p>
      </div>

      {/* Level & Progress Bar */}
      <div className="flex flex-col gap-2 rounded-2xl border border-green-100 bg-green-50/50 p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-green-700">
              Current Level
            </p>
            <p className="text-lg font-bold text-green-950">{level.name}</p>
          </div>
          <span className="text-xs font-semibold text-green-800">
            {level.nextLevelName
              ? `${level.pointsToNext} pts to ${level.nextLevelName}`
              : "Top level reached!"}
          </span>
        </div>
        <div
          role="progressbar"
          aria-valuenow={level.progressPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-3 w-full overflow-hidden rounded-full bg-green-100"
        >
          <div
            className="h-full rounded-full bg-green-600 transition-all"
            style={{ width: `${level.progressPercent}%` }}
          />
        </div>
      </div>

      {/* Badges */}
      <div className="flex flex-col gap-2.5">
        <h2 className="text-base font-semibold text-green-900">Badges</h2>
        <div className="grid grid-cols-2 gap-2.5">
          {badges.map((badge) => (
            <div
              key={badge.id}
              className={`flex min-w-0 flex-col gap-1 rounded-2xl border p-3 ${
                badge.unlocked
                  ? "border-green-200 bg-green-50/70 text-green-950"
                  : "border-zinc-300 bg-zinc-50 text-zinc-700"
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="truncate text-xs font-bold">{badge.label}</span>
                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    badge.unlocked
                      ? "bg-green-700 text-white"
                      : "bg-zinc-200 text-zinc-800"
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
                    className="h-2.5 w-2.5"
                  >
                    {badge.unlocked ? (
                      <path d="M20 6 9 17l-5-5" />
                    ) : (
                      <>
                        <rect width="18" height="11" x="3" y="11" rx="2" />
                        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                      </>
                    )}
                  </svg>
                  {badge.unlocked ? "Earned" : "Locked"}
                </span>
              </div>
              <p className="text-[11px] leading-snug">{badge.description}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Status & Error Alerts */}
      {statusMessage && (
        <div
          role="status"
          className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-900"
        >
          {statusMessage}
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {errorMessage}
        </div>
      )}

      {/* Rewards Catalog */}
      <div className="flex flex-col gap-2.5">
        <h2 className="text-base font-semibold text-green-900">
          Available Rewards
        </h2>
        {rewards.length === 0 ? (
          <div className="rounded-2xl border border-green-100 bg-green-50/50 p-5 text-center text-sm text-green-800/80">
            No rewards available right now.
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {rewards.map((reward) => {
              const canAfford = balance >= reward.pointsRequired;
              const isRedeeming = redeemingId === reward.id;

              return (
                <li
                  key={reward.id}
                  className="flex flex-col gap-3 rounded-2xl border border-green-100 bg-white p-4 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-base font-semibold text-green-950">
                        {reward.name}
                      </p>
                      <p className="mt-0.5 text-xs text-green-800/80">
                        {reward.description}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full border border-green-200 bg-green-50 px-2.5 py-1 text-xs font-bold text-green-800">
                      {reward.pointsRequired} pts
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={!canAfford || isRedeeming}
                    onClick={() => handleRedeem(reward)}
                    className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-green-600 px-4 text-xs font-semibold text-white active:bg-green-700 disabled:bg-zinc-200 disabled:text-zinc-500"
                  >
                    {isRedeeming
                      ? "Redeeming..."
                      : canAfford
                        ? "Redeem"
                        : `Need ${reward.pointsRequired - balance} more pts`}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Recent Activity */}
      <div className="flex flex-col gap-2.5">
        <h2 className="text-base font-semibold text-green-900">
          Recent Activity
        </h2>
        {entries.length === 0 ? (
          <div className="rounded-2xl border border-green-100 bg-green-50/50 p-5 text-center text-sm text-green-800/80">
            No points activity yet. Scan waste on the Scan tab to start earning.
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {entries.map((entry) => (
              <li
                key={entry.id}
                className="flex items-center justify-between rounded-xl border border-green-100 bg-white px-4 py-3 text-sm"
              >
                <span className="font-medium text-green-950">
                  {entry.reason}
                </span>
                <span
                  className={`font-bold ${
                    entry.points >= 0 ? "text-green-700" : "text-red-600"
                  }`}
                >
                  {entry.points >= 0 ? `+${entry.points}` : entry.points}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
