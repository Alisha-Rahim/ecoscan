# EcoScan — 3-Minute Demo Script

## Preparation (Before Starting)
- Ensure `.env.local` is configured and `npm run dev` is running at `http://localhost:3000`.
- Have 1–2 sample waste photos ready on your device (e.g., a plastic bottle or cardboard box).
- Open the browser at mobile width (`375px` DevTools device mode) for the best mobile-first presentation.

---

## 0:00 – 0:30 | Intro & Public AI Waste Scan
- **Show:** Home screen (`/` — **Scan** tab).
- **Say:** "This is EcoScan, a mobile-first waste sorting assistant built with Next.js, TypeScript, Tailwind CSS, Gemini Vision, and Supabase. Anyone can scan waste right away without signing in."
- **Action:** Tap **Upload from Device** (or **Use Camera**), select a photo, and point out that the browser resizes it to max 1024px JPEG before sending. Tap **Scan**.

## 0:30 – 1:15 | Disposal Verdict, Confidence Guard & Corrections
- **Show:** Detected item cards on the **Scan** tab.
- **Say:** "Gemini detects multiple items and classifies each into one of 7 categories—plastic, paper, metal, glass, biodegradable, electronic, or hazardous—enriched from our `material_rules` table in Supabase with bin color, recyclability, biodegradability, and a disposal tip."
- **Highlight:** Point out the confidence percentage (items below 60% show a yellow **Not sure** badge with a lighting tip instead of a confident verdict).
- **Action:** Tap **Wrong? Fix it** on an item, select a category, and show the verdict updating immediately while logging the correction.

## 1:15 – 2:00 | Map Tab, Geolocation & Verified Check-In
- **Action:** Tap **Where do I throw this?** on a detected item.
- **Show:** `/map?category=...` opens pre-filtered with the category's disposal tip banner at the top.
- **Say:** "We never track location in the background. Location is only requested when the user taps **Find disposal point**—and if permission is denied, they can pick a city or type an area name."
- **Action:** Tap **List View** below the map to show distance-sorted drop-off points (computed via Haversine) and **Get directions** links. (If signed in and within 100m of a location, tap **Check in here** to earn +10 points per item.)

## 2:00 – 2:35 | Rewards, Levels & Badges
- **Action:** Tap **Rewards** in the bottom navigation (if logged out, sign in on `/login`).
- **Show:** Points balance at the top, level progress bar (`Seedling` → `Sprout` → `Tree` → `Forest`), and badges (`First Scan`, `10 Scans`, `First Check-in`, `7 Day Streak`).
- **Say:** "Points are append-only in `points_ledger` and can only be written by the server—never directly by the browser. Redeeming a reward runs an atomic database check and appends a negative ledger entry."

## 2:35 – 3:00 | Profile Impact, Admin Metrics & Privacy
- **Action:** Tap **Profile** in the bottom navigation.
- **Show:** Display name, total points, **Impact Summary** (items sorted, per-category counts, estimated kg diverted), and **Scan History**.
- **Action:** Tap **Privacy Policy** (`/privacy`) and note **Delete my account** on Profile.
- **Say:** "Photos are never stored, location is strictly on-demand, users can permanently delete their account and data in two taps, and `/admin` gives admins daily scan counts and estimated API cost."
