create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text,
  avatar_url text,
  role text not null default 'user' check (role in ('admin','user')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.folders (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  description text,
  thumbnail_path text,
  is_published boolean not null default true,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.videos (
  id uuid primary key default gen_random_uuid(),
  folder_id uuid references public.folders(id) on delete set null,
  user_id uuid references public.profiles(id),
  title text not null,
  description text,
  storage_path text not null,
  thumbnail_path text,
  duration integer,
  file_size bigint,
  category text,
  visibility text not null default 'public',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null
);

create table if not exists public.saved_videos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  video_id uuid not null references public.videos(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(user_id,video_id)
);

create table if not exists public.watch_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  video_id uuid not null references public.videos(id) on delete cascade,
  progress_seconds integer not null default 0,
  watched_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path=public as $$
  select exists (select 1 from public.profiles where id=auth.uid() and role='admin');
$$;

alter table public.profiles enable row level security;
alter table public.folders enable row level security;
alter table public.videos enable row level security;
alter table public.categories enable row level security;
alter table public.saved_videos enable row level security;
alter table public.watch_history enable row level security;

create policy "profiles_read_own" on public.profiles for select using (id=auth.uid() or is_admin());
create policy "profiles_update_own" on public.profiles for update using (id=auth.uid()) with check (id=auth.uid());
revoke update on table public.profiles from authenticated;
grant update (full_name, avatar_url, updated_at) on table public.profiles to authenticated;
create policy "folders_public_read" on public.folders for select using (is_published=true or is_admin());
create policy "folders_admin_write" on public.folders for all using (is_admin()) with check (is_admin());
create policy "videos_public_read" on public.videos for select using (visibility='public' or is_admin());
create policy "videos_admin_write" on public.videos for all using (is_admin()) with check (is_admin());
create policy "categories_read" on public.categories for select using (true);
create policy "categories_admin_write" on public.categories for all using (is_admin()) with check (is_admin());
create policy "saved_owner" on public.saved_videos for all using (user_id=auth.uid()) with check (user_id=auth.uid());
create policy "history_owner" on public.watch_history for all using (user_id=auth.uid()) with check (user_id=auth.uid());

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.profiles(id,full_name,email,role)
  values(new.id,coalesce(new.raw_user_meta_data->>'full_name',''),new.email,'user')
  on conflict(id) do update set email=excluded.email,full_name=coalesce(excluded.full_name,profiles.full_name);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

insert into storage.buckets(id,name,public,file_size_limit) values
('videos','videos',false,52428800),('thumbnails','thumbnails',true,52428800),('avatars','avatars',true,52428800),('folders','folders',true,52428800)
on conflict(id) do nothing;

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
create policy "admin_manage_video_assets" on storage.objects for all to authenticated
using (bucket_id in ('videos','thumbnails','folders','avatars') and public.is_admin())
with check (bucket_id in ('videos','thumbnails','folders','avatars') and public.is_admin());
