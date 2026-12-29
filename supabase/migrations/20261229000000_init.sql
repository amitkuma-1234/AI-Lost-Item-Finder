-- Blifark AI schema. Every table has row-level security; access rules live here, not in the app.
create schema if not exists private;
grant usage on schema private to authenticated;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 60),
  lang text not null default 'auto' check (lang in ('auto','hi','en','hinglish')),
  created_at timestamptz not null default now()
);
create table public.spaces (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  kind text not null default 'other' check (kind in ('bedroom','kitchen','office','car','living','study','bathroom','other')),
  created_at timestamptz not null default now()
);
create table public.space_members (
  space_id uuid not null references public.spaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (space_id, user_id)
);
create table public.space_invites (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null default now() + interval '3 days',
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.photos (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  path text generated always as (space_id::text || '/' || id::text || '.jpg') stored,
  width int not null check (width > 0),
  height int not null check (height > 0),
  taken_at timestamptz not null default now() check (taken_at < now() + interval '1 day'),
  status text not null default 'pending' check (status in ('pending','analyzing','ready','failed')),
  error text,
  claimed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, space_id)
);
create index on public.photos (space_id, taken_at desc);
create table public.detections (
  id uuid primary key default gen_random_uuid(),
  photo_id uuid not null,
  space_id uuid not null,
  label text not null check (char_length(btrim(label)) between 1 and 80),
  label_hi text not null default '',
  synonyms text[] not null default '{}',
  appearance text not null default '',
  x real not null check (x between 0 and 1),
  y real not null check (y between 0 and 1),
  w real not null check (w > 0 and w <= 1),
  h real not null check (h > 0 and h <= 1),
  area jsonb,      -- {en,hi,hinglish}: the furniture or part of the room
  area_box jsonb,  -- {x,y,w,h} or null
  spot jsonb,      -- {en,hi,hinglish}: position next to landmarks
  confidence real not null default 1 check (confidence between 0 and 1),
  source text not null default 'ai' check (source in ('ai','manual')),
  seen_at timestamptz not null,
  created_at timestamptz not null default now(),
  foreign key (photo_id, space_id) references public.photos(id, space_id) on delete cascade
);
create index on public.detections (space_id, seen_at desc);
create index on public.detections (photo_id);
create table public.items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  carry boolean not null default false,  -- part of the "before I leave" check
  created_at timestamptz not null default now(),
  unique (id, owner_id)
);
create unique index items_owner_name on public.items (owner_id, lower(btrim(name)));
create table public.item_sightings (
  item_id uuid not null,
  owner_id uuid not null default auth.uid(),
  detection_id uuid not null references public.detections(id) on delete cascade,
  status text not null default 'confirmed' check (status in ('confirmed','pending','rejected')),
  score real not null default 1,
  created_at timestamptz not null default now(),
  primary key (item_id, detection_id),
  foreign key (item_id, owner_id) references public.items(id, owner_id) on delete cascade
);
create unique index one_item_per_detection on public.item_sightings (owner_id, detection_id) where status = 'confirmed';
create table public.space_links (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  from_space uuid not null references public.spaces(id) on delete cascade,
  to_space uuid not null references public.spaces(id) on delete cascade,
  hint text not null check (char_length(btrim(hint)) between 1 and 160),
  primary key (owner_id, from_space, to_space),
  check (from_space <> to_space)
);
create table public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  created_at timestamptz not null default now()
);
create index on public.ai_usage (user_id, kind, created_at desc);

-- Access helpers. SECURITY DEFINER avoids policy recursion; each checks only the caller.
create function private.is_space_owner(s uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.spaces where id = s and owner_id = (select auth.uid())) $$;
create function private.is_space_member(s uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.space_members where space_id = s and user_id = (select auth.uid())) $$;
create function private.can_access_space(s uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select private.is_space_owner(s) or private.is_space_member(s) $$;
create function private.can_access_detection(d uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.detections where id = d and private.can_access_space(space_id)) $$;
create function private.shares_space_with(u uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (
  select 1 from public.spaces s join public.space_members m on m.space_id = s.id
  where (s.owner_id = (select auth.uid()) and m.user_id = u) or (m.user_id = (select auth.uid()) and s.owner_id = u)) $$;
create function private.path_space(p text) returns uuid language sql immutable set search_path = '' as
$$ select case when p ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$' then split_part(p, '/', 1)::uuid end $$;

create function private.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name) values (new.id, left(coalesce(new.raw_user_meta_data->>'display_name', ''), 60));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function private.handle_new_user();

create function public.accept_invite(token text) returns uuid language plpgsql security definer set search_path = '' as $$
declare inv public.space_invites; me uuid := auth.uid();
begin
  if me is null then raise exception 'login required'; end if;
  select * into inv from public.space_invites
    where token_hash = encode(sha256(convert_to(token, 'UTF8')), 'hex') and used_at is null and expires_at > now() for update;
  if not found then raise exception 'invite invalid or expired'; end if;
  if exists (select 1 from public.spaces where id = inv.space_id and owner_id = me) then return inv.space_id; end if;
  insert into public.space_members (space_id, user_id) values (inv.space_id, me) on conflict do nothing;
  update public.space_invites set used_at = now() where id = inv.id;
  return inv.space_id;
end $$;

-- Limits live in the database so no client can raise them.
create function public.consume_ai_quota(p_kind text) returns boolean language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); per_hour int; per_day int;
begin
  if me is null then return false; end if;
  select h, d into per_hour, per_day from (values ('detect',60,200),('compare',60,200),('chat',60,300),('live',240,720)) l(k,h,d) where k = p_kind;
  if per_hour is null then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text || p_kind, 0));
  if (select count(*) from public.ai_usage where user_id = me and kind = p_kind and created_at > now() - interval '1 hour') >= per_hour
  or (select count(*) from public.ai_usage where user_id = me and kind = p_kind and created_at > now() - interval '1 day') >= per_day
  then return false; end if;
  insert into public.ai_usage (user_id, kind) values (me, p_kind);
  return true;
end $$;

alter table public.profiles enable row level security;
alter table public.spaces enable row level security;
alter table public.space_members enable row level security;
alter table public.space_invites enable row level security;
alter table public.photos enable row level security;
alter table public.detections enable row level security;
alter table public.items enable row level security;
alter table public.item_sightings enable row level security;
alter table public.space_links enable row level security;
alter table public.ai_usage enable row level security;

create policy read on public.profiles for select to authenticated using (id = (select auth.uid()) or private.shares_space_with(id));
create policy edit on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy read on public.spaces for select to authenticated using (owner_id = (select auth.uid()) or private.is_space_member(id));
create policy own on public.spaces for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy read on public.space_members for select to authenticated using (user_id = (select auth.uid()) or private.is_space_owner(space_id));
create policy leave_or_remove on public.space_members for delete to authenticated using (user_id = (select auth.uid()) or private.is_space_owner(space_id));
create policy own on public.space_invites for all to authenticated using (private.is_space_owner(space_id)) with check (private.is_space_owner(space_id));
create policy read on public.photos for select to authenticated using (private.can_access_space(space_id));
create policy add on public.photos for insert to authenticated with check (owner_id = (select auth.uid()) and private.can_access_space(space_id));
create policy edit on public.photos for update to authenticated using (private.can_access_space(space_id)) with check (private.can_access_space(space_id));
create policy remove on public.photos for delete to authenticated using ((owner_id = (select auth.uid()) and private.can_access_space(space_id)) or private.is_space_owner(space_id));
create policy shared on public.detections for all to authenticated using (private.can_access_space(space_id)) with check (private.can_access_space(space_id));
create policy own on public.items for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy own on public.item_sightings for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) and private.can_access_detection(detection_id));
create policy own on public.space_links for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) and private.can_access_space(from_space) and private.can_access_space(to_space));
create policy read on public.ai_usage for select to authenticated using (user_id = (select auth.uid()));

revoke all on all tables in schema public from anon, authenticated;
grant select on public.profiles, public.space_members, public.ai_usage to authenticated;
grant update (display_name, lang) on public.profiles to authenticated;
grant delete on public.space_members to authenticated;
grant select, insert, delete on public.spaces, public.photos, public.space_invites to authenticated;
grant update (name, kind) on public.spaces to authenticated;
grant update (status, error, claimed_at) on public.photos to authenticated;
grant select, insert, update, delete on public.detections, public.items, public.item_sightings, public.space_links to authenticated;
grant all on all tables in schema public to service_role;
revoke execute on all functions in schema public from public, anon;
grant execute on function public.accept_invite(text), public.consume_ai_quota(text) to authenticated;
revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 5242880, array['image/jpeg']) on conflict (id) do nothing;
create policy blifark_read on storage.objects for select to authenticated using (bucket_id = 'photos' and private.can_access_space(private.path_space(name)));
create policy blifark_add on storage.objects for insert to authenticated with check (bucket_id = 'photos' and private.can_access_space(private.path_space(name)));
create policy blifark_remove on storage.objects for delete to authenticated using (bucket_id = 'photos' and (
  private.is_space_owner(private.path_space(name)) or (owner_id = (select auth.uid())::text and private.can_access_space(private.path_space(name)))));
