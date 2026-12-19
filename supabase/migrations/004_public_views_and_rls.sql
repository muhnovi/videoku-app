-- 004_public_views_and_rls.sql
-- Restrict public (anon) reads to safe public views without user_id, created_by,
-- storage_path, or file_size. Keep base tables accessible only to authenticated
-- users (writes strictly limited to admins via RLS).
-- This migration does NOT modify or delete any existing rows.

create or replace view public.public_folders as
select
  id,
  name,
  slug,
  description,
  thumbnail_path,
  is_published,
  created_at
from public.folders
where is_published = true;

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
  created_at
from public.videos
where visibility = 'public';

comment on view public.public_folders is
  'Publicly readable published folders without created_by or internal timestamps.';
comment on view public.public_videos is
  'Publicly readable public videos without user_id, storage_path, or file_size.';

-- Lock down direct table access for anon; serve public reads strictly via the views above.
revoke all on table public.folders from anon;
revoke all on table public.videos from anon;

grant select on public.public_folders to anon, authenticated;
grant select on public.public_videos to anon, authenticated;

-- Authenticated users retain RLS-filtered access to base tables so admin pages continue working.
grant select, insert, update, delete on table public.folders to authenticated;
grant select, insert, update, delete on table public.videos to authenticated;

-- Verify and tighten RLS policies on folders and videos.
alter table public.folders enable row level security;
alter table public.videos enable row level security;

drop policy if exists "folders_public_read" on public.folders;
drop policy if exists "folders_admin_write" on public.folders;
drop policy if exists "folders_admin_insert" on public.folders;
drop policy if exists "folders_admin_update" on public.folders;
drop policy if exists "folders_admin_delete" on public.folders;

create policy "folders_public_read" on public.folders
  for select to authenticated
  using (is_published = true or public.is_admin());

create policy "folders_admin_insert" on public.folders
  for insert to authenticated
  with check (public.is_admin());

create policy "folders_admin_update" on public.folders
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "folders_admin_delete" on public.folders
  for delete to authenticated
  using (public.is_admin());

drop policy if exists "videos_public_read" on public.videos;
drop policy if exists "videos_admin_write" on public.videos;
drop policy if exists "videos_admin_insert" on public.videos;
drop policy if exists "videos_admin_update" on public.videos;
drop policy if exists "videos_admin_delete" on public.videos;

create policy "videos_public_read" on public.videos
  for select to authenticated
  using (visibility = 'public' or public.is_admin());

create policy "videos_admin_insert" on public.videos
  for insert to authenticated
  with check (public.is_admin());

create policy "videos_admin_update" on public.videos
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "videos_admin_delete" on public.videos
  for delete to authenticated
  using (public.is_admin());

-- Tighten storage policy on the private `videos` bucket so anon cannot probe it directly
-- (playback URLs are signed server-side by /api/videos/playback-url after access checks).
drop policy if exists "public_read_video_assets" on storage.objects;
create policy "public_read_video_assets" on storage.objects
  for select to anon, authenticated
  using (
    bucket_id in ('thumbnails', 'avatars', 'folders')
    or (bucket_id = 'videos' and public.is_admin())
  );
