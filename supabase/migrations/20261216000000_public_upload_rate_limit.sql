create table if not exists public.public_upload_rate_limits (
  ip_hash text primary key,
  window_started_at timestamptz not null default now(),
  upload_count integer not null default 0
);
alter table public.public_upload_rate_limits enable row level security;
revoke all on table public.public_upload_rate_limits from public, anon, authenticated;
grant all on table public.public_upload_rate_limits to service_role;
create or replace function public.consume_public_upload_slot(p_ip_hash text)
returns boolean language plpgsql security definer set search_path = pg_catalog, public
as $$
declare allowed boolean;
begin
  insert into public.public_upload_rate_limits as limits (ip_hash, window_started_at, upload_count)
  values (p_ip_hash, now(), 1)
  on conflict (ip_hash) do update
    set window_started_at = case when limits.window_started_at <= now() - interval '1 hour' then now() else limits.window_started_at end,
        upload_count = case when limits.window_started_at <= now() - interval '1 hour' then 1 else limits.upload_count + 1 end
  returning upload_count <= 8 into allowed;
  return allowed;
end;
$$;
revoke all on function public.consume_public_upload_slot(text) from public, anon, authenticated;
grant execute on function public.consume_public_upload_slot(text) to service_role;
