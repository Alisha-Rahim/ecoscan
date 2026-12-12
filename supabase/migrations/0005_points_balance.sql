-- Ensure RLS is enabled on points_ledger and block direct client writes.
-- Only server-side code using the service_role key may insert into points_ledger.
alter table public.points_ledger enable row level security;

revoke insert, update, delete on public.points_ledger from anon, authenticated;

-- Computed view of each user's points balance (never stored directly).
-- security_invoker = true ensures RLS on points_ledger is respected for callers.
create or replace view public.user_points_balance
with (security_invoker = true) as
select
  user_id,
  coalesce(sum(points), 0)::integer as balance
from public.points_ledger
group by user_id;

-- Helper function returning a user's current points balance as the sum of their ledger entries.
create or replace function public.get_user_points_balance(p_user_id uuid)
returns integer
language sql
stable
security invoker
as $$
  select coalesce(sum(points), 0)::integer
  from public.points_ledger
  where user_id = p_user_id;
$$;
