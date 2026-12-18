update storage.buckets
set public = case when id = 'videos' then false else true end,
    file_size_limit = 52428800
where id in ('videos','thumbnails','avatars','folders');

drop policy if exists "public_read_video_assets" on storage.objects;
create policy "public_read_video_assets" on storage.objects for select to anon, authenticated
using (
  bucket_id in ('thumbnails','avatars','folders')
  or (
    bucket_id = 'videos'
    and (
      public.is_admin()
      or exists (
        select 1 from public.videos v
        where v.storage_path = name and v.visibility = 'public'
      )
    )
  )
);

drop policy if exists "admin_manage_video_assets" on storage.objects;
create policy "admin_manage_video_assets" on storage.objects for all to authenticated
using (bucket_id in ('videos','thumbnails','folders','avatars') and public.is_admin())
with check (bucket_id in ('videos','thumbnails','folders','avatars') and public.is_admin());
