import { expect, test } from "@playwright/test";

// Valid 1x1 green PNG so browser Image + Canvas resize works cleanly
const TINY_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

const TEST_SCAN_ID = "11111111-1111-4111-8111-111111111111";
const TEST_LOCATION_ID = "22222222-2222-4222-8222-222222222222";

test("user signs in, scans an image, opens map, and checks in at a seeded location", async ({
  page,
}) => {
  // Mock Supabase auth token & user endpoints for deterministic sign-in
  await page.route("**/auth/v1/token*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        access_token: "test-access-token",
        token_type: "bearer",
        expires_in: 3600,
        refresh_token: "test-refresh-token",
        user: {
          id: "00000000-0000-4000-8000-000000000001",
          aud: "authenticated",
          role: "authenticated",
          email: "tester@ecoscan.test",
        },
      }),
    });
  });

  // Mock /api/classify
  await page.route("**/api/classify", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        scanId: TEST_SCAN_ID,
        pointsEarned: 10,
        createdAt: "2026-12-12T10:00:00Z",
        items: [
          {
            name: "Plastic Water Bottle",
            category: "plastic",
            material: "PET plastic",
            confidence: 0.92,
            recyclable: true,
            biodegradable: false,
            binColor: "Blue",
            disposalTip:
              "Rinse containers and remove caps before placing in the blue recycling bin.",
          },
        ],
      }),
    });
  });

  // Mock /api/locations with a seeded Indian disposal location
  await page.route("**/api/locations?*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        locations: [
          {
            id: TEST_LOCATION_ID,
            name: "Connaught Place Recycling Hub",
            type: "recycling center",
            latitude: 28.6315,
            longitude: 77.2167,
            acceptedCategories: ["plastic", "paper", "metal", "glass"],
            openingHours: "Mon-Sat 08:00-19:00",
            lastVerified: "2026-12-01T00:00:00Z",
            distance: 0.05,
          },
        ],
      }),
    });
  });

  // Mock /api/checkin
  await page.route("**/api/checkin", async (route) => {
    const body = route.request().postDataJSON() as {
      scanId: string;
      locationId: string;
    };
    expect(body.scanId).toBe(TEST_SCAN_ID);
    expect(body.locationId).toBe(TEST_LOCATION_ID);

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        pointsEarned: 10,
        verifiedItemsCount: 1,
        distanceMeters: 50,
      }),
    });
  });

  // 1. Sign in
  await page.goto("/login?next=/");
  await page.getByLabel("Email").fill("tester@ecoscan.test");
  await page.getByLabel("Password").fill("password123");
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: "Scan Waste" })).toBeVisible();

  // 2. Upload test image and scan
  const fileInput = page.locator('input[type="file"]');
  await fileInput.setInputFiles({
    name: "plastic_bottle.png",
    mimeType: "image/png",
    buffer: Buffer.from(TINY_PNG_BASE64, "base64"),
  });

  await page.getByRole("button", { name: "Scan", exact: true }).click();

  // 3. View scan result
  await expect(page.getByText("Plastic Water Bottle")).toBeVisible();
  await expect(page.getByText("92%")).toBeVisible();
  await expect(page.getByText("+10 pts earned")).toBeVisible();

  // 4. Open map pre-filtered to plastic with scanId
  await page.getByRole("link", { name: "Where do I throw this?" }).click();
  await expect(page).toHaveURL(/\/map\?category=plastic&scanId=/);
  await expect(page.getByText("plastic Disposal Tip")).toBeVisible();

  // 5. Open list view and check in at the seeded location
  await page.getByRole("button", { name: /List View/i }).click();
  await expect(page.getByText("Connaught Place Recycling Hub")).toBeVisible();
  await page.getByRole("button", { name: "Check in here" }).click();

  await expect(
    page.getByText("Checked in! Earned +10 points."),
  ).toBeVisible();
});
