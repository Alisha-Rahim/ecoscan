-- 1. Tighten corrections RLS: prevent unauthenticated direct inserts via anon key
drop policy if exists "Users can insert own corrections" on public.corrections;

create policy "Users can insert own corrections"
  on public.corrections
  for insert
  with check (auth.uid() = user_id);

-- 2. Tighten locations RLS: public visitors can only read approved locations
drop policy if exists "Locations are readable by everyone" on public.locations;

create policy "Approved locations are readable by everyone"
  on public.locations
  for select
  using (approved = true);

-- 3. Prevent concurrent duplicate check-ins for the same user and scan
create unique index if not exists points_ledger_unique_checkin_idx
  on public.points_ledger (user_id, scan_id)
  where location_id is not null and scan_id is not null;

-- 4. Atomic reward redemption function to prevent race-condition double spending
create or replace function public.redeem_reward(p_user_id uuid, p_reward_id uuid)
returns table (
  new_balance integer,
  reward_name text,
  entry_id uuid,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reward_name text;
  v_points_required integer;
  v_current_balance integer;
  v_entry_id uuid;
  v_created_at timestamptz;
begin
  perform pg_advisory_xact_lock(hashtext(p_user_id::text));

  select r.name, r.points_required
  into v_reward_name, v_points_required
  from public.rewards r
  where r.id = p_reward_id;

  if not found then
    raise exception 'REWARD_NOT_FOUND';
  end if;

  select coalesce(sum(pl.points), 0)::integer
  into v_current_balance
  from public.points_ledger pl
  where pl.user_id = p_user_id;

  if v_current_balance < v_points_required then
    raise exception 'INSUFFICIENT_POINTS:%', (v_points_required - v_current_balance);
  end if;

  insert into public.points_ledger (user_id, points, reason)
  values (p_user_id, -v_points_required, 'Redeemed: ' || v_reward_name)
  returning id, public.points_ledger.created_at
  into v_entry_id, v_created_at;

  return query
  select
    (v_current_balance - v_points_required)::integer,
    v_reward_name,
    v_entry_id,
    v_created_at;
end;
$$;

revoke execute on function public.redeem_reward(uuid, uuid) from anon, authenticated;
