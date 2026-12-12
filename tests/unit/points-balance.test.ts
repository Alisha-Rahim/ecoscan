import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mockRpc = vi.fn();
const mockFrom = vi.fn();

vi.mock("@/lib/supabase-server", () => ({
  createServerSupabaseClient: () => ({
    rpc: mockRpc,
    from: mockFrom,
  }),
}));

import { addPoints, getUserPointsBalance } from "@/lib/points";

describe("points balance calculation and ledger helper", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns balance from the get_user_points_balance RPC", async () => {
    mockRpc.mockResolvedValue({ data: 140, error: null });

    const balance = await getUserPointsBalance("user-1");

    expect(balance).toBe(140);
    expect(mockRpc).toHaveBeenCalledWith("get_user_points_balance", {
      p_user_id: "user-1",
    });
  });

  it("falls back to the user_points_balance view when RPC fails", async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: "no rpc" } });

    const maybeSingle = vi.fn().mockResolvedValue({
      data: { balance: 85 },
      error: null,
    });
    const eq = vi.fn().mockReturnValue({ maybeSingle });
    const select = vi.fn().mockReturnValue({ eq });
    mockFrom.mockReturnValue({ select });

    const balance = await getUserPointsBalance("user-2");

    expect(balance).toBe(85);
    expect(mockFrom).toHaveBeenCalledWith("user_points_balance");
  });

  it("returns 0 when a user has no ledger entries in the view", async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: "no rpc" } });

    const maybeSingle = vi.fn().mockResolvedValue({
      data: null,
      error: null,
    });
    const eq = vi.fn().mockReturnValue({ maybeSingle });
    const select = vi.fn().mockReturnValue({ eq });
    mockFrom.mockReturnValue({ select });

    const balance = await getUserPointsBalance("user-empty");
    expect(balance).toBe(0);
  });

  it("validates inputs in addPoints and inserts into points_ledger", async () => {
    await expect(addPoints("", 10, "Scan")).rejects.toThrow("userId");
    await expect(addPoints("user-1", 10.5, "Scan")).rejects.toThrow("integer");
    await expect(addPoints("user-1", 10, "  ")).rejects.toThrow("reason");

    const single = vi.fn().mockResolvedValue({
      data: {
        id: "entry-1",
        user_id: "user-1",
        points: -50,
        reason: "Redeemed: Tote",
        created_at: "2026-12-12T10:00:00Z",
      },
      error: null,
    });
    const select = vi.fn().mockReturnValue({ single });
    const insert = vi.fn().mockReturnValue({ select });
    mockFrom.mockReturnValue({ insert });

    const entry = await addPoints("user-1", -50, "Redeemed: Tote");
    expect(entry.points).toBe(-50);
    expect(entry.reason).toBe("Redeemed: Tote");
  });
});
