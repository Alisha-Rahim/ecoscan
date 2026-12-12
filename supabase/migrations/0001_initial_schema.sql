-- EcoScan initial database schema and Row Level Security (RLS) policies

-- 1. Profiles: stores user display info linked 1-to-1 with Supabase auth.users
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);

-- 2. Scans: stores waste classification results submitted by users
create table if not exists public.scans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  result_json jsonb not null,
  image_hash text,
  created_at timestamptz not null default now()
);

create index if not exists scans_user_id_idx on public.scans (user_id);

-- 3. Locations: stores recycling and waste disposal drop-off points
create table if not exists public.locations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text not null,
  latitude double precision not null,
  longitude double precision not null,
  accepted_categories text[] not null default '{}',
  opening_hours text not null,
  last_verified timestamptz not null default now(),
  approved boolean not null default false
);

-- 4. Points Ledger: append-only log of points earned or redeemed by users
create table if not exists public.points_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  points integer not null,
  reason text not null,
  scan_id uuid references public.scans (id) on delete set null,
  location_id uuid references public.locations (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists points_ledger_user_id_idx on public.points_ledger (user_id);

-- 5. Rewards: catalog of rewards users can redeem with their points
create table if not exists public.rewards (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null,
  points_required integer not null check (points_required >= 0)
);

-- 6. Material Rules: disposal guidance and bin rules per waste category
create table if not exists public.material_rules (
  category text primary key,
  recyclable boolean not null,
  biodegradable boolean not null,
  bin_color text not null,
  disposal_tip text not null
);

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.scans enable row level security;
alter table public.locations enable row level security;
alter table public.points_ledger enable row level security;
alter table public.rewards enable row level security;
alter table public.material_rules enable row level security;

-- Profiles policies:
-- Allow authenticated users to read only their own profile row.
create policy "Users can read own profile"
  on public.profiles
  for select
  using (auth.uid() = id);

-- Allow authenticated users to create their own profile row on signup.
create policy "Users can insert own profile"
  on public.profiles
  for insert
  with check (auth.uid() = id);

-- Allow authenticated users to update only their own profile row.
create policy "Users can update own profile"
  on public.profiles
  for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Scans policies:
-- Allow users to read only the scans they created.
create policy "Users can read own scans"
  on public.scans
  for select
  using (auth.uid() = user_id);

-- Allow users to insert scans only for their own user_id.
create policy "Users can insert own scans"
  on public.scans
  for insert
  with check (auth.uid() = user_id);

-- Points Ledger policies:
-- Allow users to read only their own points ledger history; writes are restricted to the service role.
create policy "Users can read own points ledger"
  on public.points_ledger
  for select
  using (auth.uid() = user_id);

-- Locations policies:
-- Allow anyone (including unauthenticated visitors) to read disposal locations.
create policy "Locations are readable by everyone"
  on public.locations
  for select
  using (true);

-- Rewards policies:
-- Allow anyone (including unauthenticated visitors) to read the rewards catalog.
create policy "Rewards are readable by everyone"
  on public.rewards
  for select
  using (true);

-- Material Rules policies:
-- Allow anyone (including unauthenticated visitors) to read waste disposal rules.
create policy "Material rules are readable by everyone"
  on public.material_rules
  for select
  using (true);
