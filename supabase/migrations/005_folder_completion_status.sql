-- 005_folder_completion_status.sql
-- Adds completion_status ('ongoing' | 'complete') to public.folders and exposes it
-- through public.public_folders so both admins and visitors can see whether a
-- folder's videos are complete or still ongoing.
-- Does NOT modify or delete any existing rows; existing folders default to 'ongoing'.

alter table public.folders
  add column if not exists completion_status text not null default 'ongoing'
  check (completion_status in ('ongoing', 'complete'));

comment on column public.folders.completion_status is
  'Indicates whether the folder video collection is ongoing or complete.';

create or replace view public.public_folders as
select
  id,
  name,
  slug,
  description,
  thumbnail_path,
  is_published,
  created_at,
  completion_status
from public.folders
where is_published = true;

comment on view public.public_folders is
  'Publicly readable published folders including completion_status, without created_by or internal timestamps.';

grant select on public.public_folders to anon, authenticated;
