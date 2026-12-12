-- Abuse flags table: logs rejected scan and check-in attempts for moderation and auditing
create table if not exists public.abuse_flags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  route text not null,
  reason text not null,
  metadata jsonb,
  created_at timestamptz not null default now()
);

create index if not exists abuse_flags_user_id_idx on public.abuse_flags (user_id, created_at desc);
create index if not exists scans_user_created_idx on public.scans (user_id, created_at desc);
create index if not exists points_ledger_user_created_idx on public.points_ledger (user_id, created_at desc);

-- Enable RLS and block direct client writes; only server code using service_role may insert
alter table public.abuse_flags enable row level security;

revoke insert, update, delete on public.abuse_flags from anon, authenticated;

-- Allow users to read only their own abuse flag records if needed
create policy "Users can read own abuse flags"
  on public.abuse_flags
  for select
  using (auth.uid() = user_id);
