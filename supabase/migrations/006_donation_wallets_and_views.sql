-- 006_donation_wallets_and_views.sql
-- 1. Adds public.donation_wallets (admin-managed crypto donation addresses) and
--    safe public view public.public_donation_wallets (only active wallets, no created_by).
-- 2. Adds view_count column to public.videos, exposes view_count in public.public_videos
--    and aggregated folder view_count in public.public_folders.
-- 3. Adds atomic public.increment_video_view(uuid) RPC callable only by service_role
--    for public videos inside published folders.
-- Does NOT modify or delete any existing rows.

create table if not exists public.donation_wallets (
  id uuid primary key default gen_random_uuid(),
  label text not null check (char_length(trim(label)) between 1 and 60),
  network text not null check (char_length(trim(network)) between 1 and 40),
  address text not null check (char_length(trim(address)) between 16 and 160),
  note text check (note is null or char_length(note) <= 240),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.donation_wallets enable row level security;

revoke all on table public.donation_wallets from anon;
grant select, insert, update, delete on table public.donation_wallets to authenticated;

drop policy if exists "donation_wallets_admin_select" on public.donation_wallets;
drop policy if exists "donation_wallets_admin_insert" on public.donation_wallets;
drop policy if exists "donation_wallets_admin_update" on public.donation_wallets;
drop policy if exists "donation_wallets_admin_delete" on public.donation_wallets;

create policy "donation_wallets_admin_select" on public.donation_wallets
  for select to authenticated
  using (public.is_admin());

create policy "donation_wallets_admin_insert" on public.donation_wallets
  for insert to authenticated
  with check (public.is_admin());

create policy "donation_wallets_admin_update" on public.donation_wallets
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "donation_wallets_admin_delete" on public.donation_wallets
  for delete to authenticated
  using (public.is_admin());

create or replace view public.public_donation_wallets as
select
  id,
  label,
  network,
  address,
  note,
  sort_order
from public.donation_wallets
where is_active = true
order by sort_order asc, created_at asc;

comment on view public.public_donation_wallets is
  'Publicly readable active crypto donation wallet addresses without created_by or internal timestamps.';

grant select on public.public_donation_wallets to anon, authenticated;

-- Video view counts
alter table public.videos
  add column if not exists view_count bigint not null default 0
  check (view_count >= 0);

comment on column public.videos.view_count is
  'Public view count incremented atomically via public.increment_video_view.';

-- Keep existing column order intact when replacing views
create or replace view public.public_videos as
select
  id,
  folder_id,
  title,
  description,
  thumbnail_path,
  duration,
  category,
  visibility,
  created_at,
  view_count
from public.videos
where visibility = 'public';

comment on view public.public_videos is
  'Publicly readable public videos including view_count, without user_id, storage_path, or file_size.';

grant select on public.public_videos to anon, authenticated;

create or replace view public.public_folders as
select
  f.id,
  f.name,
  f.slug,
  f.description,
  f.thumbnail_path,
  f.is_published,
  f.created_at,
  f.completion_status,
  coalesce(
    (
      select sum(v.view_count)::bigint
      from public.videos v
      where v.folder_id = f.id
        and v.visibility = 'public'
    ),
    0::bigint
  ) as view_count
from public.folders f
where f.is_published = true;

comment on view public.public_folders is
  'Publicly readable published folders including completion_status and aggregated public view_count.';

grant select on public.public_folders to anon, authenticated;

create or replace function public.increment_video_view(p_video_id uuid)
returns bigint
language sql
security definer
set search_path = public
as $$
  update public.videos v
  set view_count = v.view_count + 1
  from public.folders f
  where v.id = p_video_id
    and v.visibility = 'public'
    and f.id = v.folder_id
    and f.is_published = true
  returning v.view_count;
$$;

revoke all on function public.increment_video_view(uuid) from public;
grant execute on function public.increment_video_view(uuid) to service_role;
