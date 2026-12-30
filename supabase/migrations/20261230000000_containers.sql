-- Containers hold rooms: Home > Kitchen > photos. A room in this schema is a "space".
create table public.containers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  created_at timestamptz not null default now(),
  unique (id, owner_id)
);
create index on public.containers (owner_id);
alter table public.containers enable row level security;
-- Private to the owner. People who share one room see that room, never the container or its other rooms.
create policy own on public.containers for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
revoke all on public.containers from anon, authenticated;
grant select, insert, delete on public.containers to authenticated;
grant update (name) on public.containers to authenticated;
grant all on public.containers to service_role;

-- Rooms that exist already move into a container called Home.
alter table public.spaces add column container_id uuid;
insert into public.containers (owner_id, name) select distinct owner_id, 'Home' from public.spaces;
update public.spaces s set container_id = c.id from public.containers c where c.owner_id = s.owner_id;
create function private.default_container() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.container_id is null then
    select id into new.container_id from public.containers where owner_id = new.owner_id order by created_at, id limit 1;
    if new.container_id is null then insert into public.containers (owner_id, name) values (new.owner_id, 'Home') returning id into new.container_id; end if;
  end if;
  return new;
end $$;
create trigger default_container before insert on public.spaces for each row execute function private.default_container();
alter table public.spaces alter column container_id set not null;
-- The pair makes sure that nobody can put a room into somebody else's container. A container with rooms cannot be deleted by accident.
alter table public.spaces add constraint spaces_container foreign key (container_id, owner_id) references public.containers (id, owner_id);
create index on public.spaces (container_id);
grant update (container_id) on public.spaces to authenticated;

-- Which side of the room a photo shows, as chosen by the user.
alter table public.photos add column angle text check (angle in ('front','left','right','up','down'));
