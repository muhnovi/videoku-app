-- Permanent unique view identities. Existing view_count values are retained.
create table if not exists public.video_views (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null references public.videos(id) on delete cascade,
  viewer_key text not null,
  user_id uuid references public.profiles(id) on delete set null,
  ip_hash text,
  created_at timestamptz not null default now()
);

create unique index if not exists video_views_video_viewer_unique
  on public.video_views(video_id, viewer_key);

create index if not exists video_views_video_id_idx
  on public.video_views(video_id);

alter table public.video_views enable row level security;

-- No public or authenticated table grants/policies. video_views may only be
-- modified by server code through record_video_view.
revoke all on table public.video_views from anon, authenticated;

create or replace function public.record_video_view(
  p_video_id uuid,
  p_viewer_key text,
  p_user_id uuid default null,
  p_ip_hash text default null
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_viewer_key text;
  v_inserted boolean := false;
  v_view_count bigint;
begin
  if p_video_id is null then
    return null;
  end if;

  if p_user_id is not null then
    v_viewer_key := 'user:' || p_user_id::text;
  else
    if p_viewer_key is null
      or length(p_viewer_key) <> 64
      or p_viewer_key !~ '^[0-9a-f]{64}$'
    then
      raise exception 'invalid viewer key';
    end if;
    v_viewer_key := 'guest:' || p_viewer_key;
  end if;

  if p_ip_hash is not null
    and (length(p_ip_hash) <> 64 or p_ip_hash !~ '^[0-9a-f]{64}$')
  then
    raise exception 'invalid IP hash';
  end if;

  if not exists (
    select 1
    from public.videos v
    join public.folders f on f.id = v.folder_id
    where v.id = p_video_id
      and v.visibility = 'public'
      and f.is_published = true
  ) then
    return null;
  end if;

  insert into public.video_views(video_id, viewer_key, user_id, ip_hash)
  values (p_video_id, v_viewer_key, p_user_id, p_ip_hash)
  on conflict (video_id, viewer_key) do nothing;

  v_inserted := found;

  if v_inserted then
    update public.videos
    set view_count = view_count + 1,
        updated_at = now()
    where id = p_video_id;
  end if;

  select view_count
  into v_view_count
  from public.videos
  where id = p_video_id;

  return v_view_count;
end;
$$;

revoke all on function public.record_video_view(uuid, text, uuid, text) from public, anon, authenticated;
grant execute on function public.record_video_view(uuid, text, uuid, text) to service_role;

comment on table public.video_views is
  'Permanent unique video views. Public and authenticated clients have no direct access.';
