-- Add optional address and note columns to locations for user-submitted suggestions
alter table public.locations
  add column if not exists address text,
  add column if not exists note text;
