import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mockGetAuthenticatedUser = vi.fn();
const mockAddPoints = vi.fn();
const mockCheckUserRateLimit = vi.fn();
const mockGetDailyPointsEarned = vi.fn();
const mockLogAbuseFlag = vi.fn();
const mockFrom = vi.fn();

vi.mock("@/lib/supabase-auth-server", () => ({
  getAuthenticatedUser: () => mockGetAuthenticatedUser(),
}));

vi.mock("@/lib/points", () => ({
  addPoints: (...args: unknown[]) => mockAddPoints(...args),
}));

vi.mock("@/lib/abuse", () => ({
  MAX_DAILY_POINTS: 100,
  checkUserRateLimit: (...args: unknown[]) => mockCheckUserRateLimit(...args),
  getDailyPointsEarned: (...args: unknown[]) => mockGetDailyPointsEarned(...args),
  logAbuseFlag: (...args: unknown[]) => mockLogAbuseFlag(...args),
}));

vi.mock("@/lib/supabase-server", () => ({
  createServerSupabaseClient: () => ({
    from: mockFrom,
  }),
}));

import { POST } from "@/app/api/checkin/route";

const SCAN_ID = "11111111-1111-4111-8111-111111111111";
const LOCATION_ID = "22222222-2222-4222-8222-222222222222";

function makeRequest(body: unknown) {
  return new Request("http://localhost:3000/api/checkin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function setupDbMocks(options: {
  scanUserId?: string;
  scanItems?: Array<{ category: string }>;
  location?: {
    id: string;
    name: string;
    latitude: number;
    longitude: number;
    accepted_categories: string[];
    approved: boolean;
  } | null;
  existingCheckin?: { id: string } | null;
}) {
  mockFrom.mockImplementation((table: string) => {
    if (table === "scans") {
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                id: SCAN_ID,
                user_id: options.scanUserId ?? "user-1",
                result_json: {
                  items: options.scanItems ?? [{ category: "plastic" }],
                },
              },
              error: null,
            }),
          }),
        }),
      };
    }

    if (table === "locations") {
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data:
                options.location === undefined
                  ? {
                      id: LOCATION_ID,
                      name: "Connaught Place Recycling Hub",
                      latitude: 28.6315,
                      longitude: 77.2167,
                      accepted_categories: ["plastic", "paper"],
                      approved: true,
                    }
                  : options.location,
              error: null,
            }),
          }),
        }),
      };
    }

    if (table === "points_ledger") {
      return {
        select: () => ({
          eq: () => ({
            eq: () => ({
              not: () => ({
                maybeSingle: async () => ({
                  data: options.existingCheckin ?? null,
                  error: null,
                }),
              }),
            }),
          }),
        }),
      };
    }

    throw new Error(`Unexpected table ${table}`);
  });
}

describe("POST /api/checkin validation and daily points cap", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetAuthenticatedUser.mockResolvedValue({ id: "user-1" });
    mockCheckUserRateLimit.mockReturnValue({
      allowed: true,
      retryAfterSeconds: 0,
    });
    mockGetDailyPointsEarned.mockResolvedValue(0);
    mockLogAbuseFlag.mockResolvedValue(undefined);
    mockAddPoints.mockResolvedValue({
      id: "ledger-1",
      userId: "user-1",
      points: 10,
      reason: "Disposal check-in",
      createdAt: "2026-12-12T10:00:00Z",
    });
  });

  it("rejects unauthenticated users with 401", async () => {
    mockGetAuthenticatedUser.mockResolvedValue(null);

    const res = await POST(
      makeRequest({
        scanId: SCAN_ID,
        locationId: LOCATION_ID,
        latitude: 28.6315,
        longitude: 77.2167,
      }),
    );

    expect(res.status).toBe(401);
  });

  it("rejects check-ins for scans owned by another user with 403", async () => {
    setupDbMocks({ scanUserId: "other-user" });

    const res = await POST(
      makeRequest({
        scanId: SCAN_ID,
        locationId: LOCATION_ID,
        latitude: 28.6315,
        longitude: 77.2167,
      }),
    );

    expect(res.status).toBe(403);
    expect(mockLogAbuseFlag).toHaveBeenCalled();
  });

  it("rejects check-ins when user is more than 100 meters away", async () => {
    setupDbMocks({});

    const res = await POST(
      makeRequest({
        scanId: SCAN_ID,
        locationId: LOCATION_ID,
        latitude: 28.635,
        longitude: 77.2167,
      }),
    );

    expect(res.status).toBe(400);
    const json = (await res.json()) as { error: string };
    expect(json.error).toContain("100 meters");
  });

  it("rejects check-ins when location does not accept the scanned category", async () => {
    setupDbMocks({ scanItems: [{ category: "hazardous" }] });

    const res = await POST(
      makeRequest({
        scanId: SCAN_ID,
        locationId: LOCATION_ID,
        latitude: 28.6315,
        longitude: 77.2167,
      }),
    );

    expect(res.status).toBe(400);
    const json = (await res.json()) as { error: string };
    expect(json.error).toContain("doesn't accept");
  });

  it("rejects duplicate check-ins for the same scan with 409", async () => {
    setupDbMocks({ existingCheckin: { id: "prev-1" } });

    const res = await POST(
      makeRequest({
        scanId: SCAN_ID,
        locationId: LOCATION_ID,
        latitude: 28.6315,
        longitude: 77.2167,
      }),
    );

    expect(res.status).toBe(409);
  });

  it("blocks check-in when daily 100-point cap is already reached", async () => {
    setupDbMocks({});
    mockGetDailyPointsEarned.mockResolvedValue(100);

    const res = await POST(
      makeRequest({
        scanId: SCAN_ID,
        locationId: LOCATION_ID,
        latitude: 28.6315,
        longitude: 77.2167,
      }),
    );

    expect(res.status).toBe(429);
    expect(mockAddPoints).not.toHaveBeenCalled();
  });

  it("caps awarded points so daily total never exceeds 100", async () => {
    setupDbMocks({
      scanItems: [{ category: "plastic" }, { category: "paper" }],
    });
    mockGetDailyPointsEarned.mockResolvedValue(95);

    const res = await POST(
      makeRequest({
        scanId: SCAN_ID,
        locationId: LOCATION_ID,
        latitude: 28.6315,
        longitude: 77.2167,
      }),
    );

    expect(res.status).toBe(200);
    const json = (await res.json()) as { pointsEarned: number };
    expect(json.pointsEarned).toBe(5);
    expect(mockAddPoints).toHaveBeenCalledWith(
      "user-1",
      5,
      expect.stringContaining("Connaught Place Recycling Hub"),
      SCAN_ID,
      LOCATION_ID,
    );
  });
});
