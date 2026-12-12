# EcoScan

A mobile-first waste classification, disposal-point finder, and sustainability rewards web application built with Next.js (App Router), TypeScript, Tailwind CSS, Gemini Vision, and Supabase.

## Setup Steps

1. **Install dependencies:**

   ```bash
   npm install
   ```

2. **Configure environment variables:**

   Copy `.env.local.example` to `.env.local` and fill in your values:

   ```bash
   cp .env.local.example .env.local
   ```

3. **Run Supabase SQL migrations and seed data:**

   In your Supabase project's **SQL Editor**, run the files in order:
   1. `supabase/migrations/0001_initial_schema.sql`
   2. `supabase/migrations/0002_corrections.sql`
   3. `supabase/migrations/0003_location_suggestions.sql`
   4. `supabase/migrations/0004_profile_trigger.sql`
   5. `supabase/migrations/0005_points_balance.sql`
   6. `supabase/migrations/0006_abuse_flags.sql`
   7. `supabase/migrations/0007_security_hardening.sql`
   8. `supabase/seed.sql` (seeds `material_rules` and `rewards`)

4. **Seed disposal locations:**

   ```bash
   node scripts/seed-locations.ts
   ```

5. **Start the development server:**

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Yes | Base URL (`https://ecoscan` in local Caddy dev, or your Vercel URL in production) |
| `GEMINI_API_KEY` | Yes | Google Gemini API key (server-only) |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL (`https://<ref>.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase public `anon` key |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Supabase `service_role` key (server-only) |
| `ADMIN_EMAIL` | For `/admin` | Email address authorized to access `/admin` |
| `PER_USER_DAILY_SCAN_LIMIT` | Optional | Max scans per user per UTC day (default: `20`) |
| `GLOBAL_DAILY_SCAN_LIMIT` | Optional | Max total scans per UTC day (default: `500`) |

---

## Local HTTPS Development (`https://ecoscan` via Caddy)

1. **Add `ecoscan` to your hosts file** (run Notepad/editor as Administrator on Windows):
   - File: `C:\Windows\System32\drivers\etc\hosts` (macOS/Linux: `/etc/hosts`)
   - Add this line:
     ```text
     127.0.0.1 ecoscan
     ```

2. **Add Supabase Redirect URL:**
   - In **Supabase → Authentication → URL Configuration → Redirect URLs**, add:
     ```text
     https://ecoscan/**
     ```

3. **Run Next.js and Caddy:**
   - Terminal 1: `npm run dev`
   - Terminal 2 (in the project root where `Caddyfile` lives):
     ```bash
     caddy run
     ```
   - Open [https://ecoscan](https://ecoscan) in your browser.

---

## How to Run Tests

- **Unit & API route tests (Vitest):**

  ```bash
  npm test
  ```

- **End-to-end test (Playwright):**

  ```bash
  npm run build
  npm run test:e2e
  ```

- **Lint, typecheck, and production build:**

  ```bash
  npm run lint
  npx tsc --noEmit
  npm run build
  ```

- **Classification accuracy check (optional):**

  Add labeled images (e.g. `plastic_bottle1.jpg`) to `test-photos/` and run while the dev server is running:

  ```bash
  node scripts/test-accuracy.ts
  ```

---

## Folder Structure

```text
.
├── scripts/                  # Location seeder and accuracy benchmark scripts
├── src/
│   ├── app/                  # App Router pages (/, /map, /rewards, /profile, /login, /signup, /admin, /privacy)
│   │   └── api/              # Server route handlers (classify, checkin, corrections, locations, rewards, account, admin, health)
│   ├── components/           # UI components (ScanView, MapView, LocationsMap, RewardsView, ProfileView, etc.)
│   ├── data/                 # Seed JSON and typed seed constants
│   ├── lib/                  # Server/browser Supabase clients, Gemini Vision client, abuse protection, points, logger, helpers
│   └── types/                # Shared TypeScript types and Zod schemas
├── supabase/
│   ├── migrations/           # Ordered PostgreSQL + RLS migrations (0001–0007)
│   └── seed.sql              # Seed data for material_rules and rewards
└── tests/
    ├── unit/                 # Vitest unit and API validation tests
    └── e2e/                  # Playwright end-to-end test
```
