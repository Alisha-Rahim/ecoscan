-- Corrections table: stores user-submitted category corrections for detected waste items
create table if not exists public.corrections (
  id uuid primary key default gen_random_uuid(),
  scan_id uuid references public.scans (id) on delete set null,
  user_id uuid references auth.users (id) on delete set null,
  original_category text not null,
  corrected_category text not null,
  created_at timestamptz not null default now()
);

create index if not exists corrections_scan_id_idx on public.corrections (scan_id);
create index if not exists corrections_user_id_idx on public.corrections (user_id);

-- Enable Row Level Security
alter table public.corrections enable row level security;

-- Allow authenticated users to read only their own submitted corrections.
create policy "Users can read own corrections"
  on public.corrections
  for select
  using (auth.uid() = user_id);

-- Allow authenticated users to insert corrections linked to their own user_id (or anonymous corrections before auth is added).
create policy "Users can insert own corrections"
  on public.corrections
  for insert
  with check (auth.uid() = user_id or user_id is null);
