-- Visual editor: layout overrides, dynamic elements, assets, locks.
-- Scoped per room_id so each shared session has its own layout.

create table if not exists editor_overrides (
  id          uuid primary key default gen_random_uuid(),
  room_id     text not null,
  element_id  text not null,
  patch       jsonb not null default '{}'::jsonb,
  version     int  not null default 1,
  updated_by  text,
  updated_at  timestamptz not null default now(),
  unique (room_id, element_id)
);
create index if not exists editor_overrides_room_idx on editor_overrides(room_id);

create table if not exists editor_dynamic_elements (
  id          uuid primary key default gen_random_uuid(),
  room_id     text not null,
  element_id  text not null,
  kind        text not null check (kind in ('image','text','button','panel','monitor-widget')),
  props       jsonb not null default '{}'::jsonb,
  z_index     int not null default 100,
  created_by  text,
  created_at  timestamptz not null default now(),
  unique (room_id, element_id)
);
create index if not exists editor_dynamic_room_idx on editor_dynamic_elements(room_id);

create table if not exists editor_assets (
  id          uuid primary key default gen_random_uuid(),
  room_id     text,
  name        text,
  url         text not null,
  mime        text,
  width       int,
  height      int,
  uploaded_by text,
  created_at  timestamptz not null default now()
);

create table if not exists editor_locks (
  room_id     text not null,
  element_id  text not null,
  holder      text not null,
  locked_at   timestamptz not null default now(),
  primary key (room_id, element_id)
);

alter table editor_overrides         enable row level security;
alter table editor_dynamic_elements  enable row level security;
alter table editor_assets            enable row level security;
alter table editor_locks             enable row level security;

create policy "editor_overrides read"  on editor_overrides         for select using (true);
create policy "editor_overrides write" on editor_overrides         for all    using (true) with check (true);
create policy "editor_dynamic read"    on editor_dynamic_elements  for select using (true);
create policy "editor_dynamic write"   on editor_dynamic_elements  for all    using (true) with check (true);
create policy "editor_assets read"     on editor_assets            for select using (true);
create policy "editor_assets write"    on editor_assets            for all    using (true) with check (true);
create policy "editor_locks read"      on editor_locks             for select using (true);
create policy "editor_locks write"     on editor_locks             for all    using (true) with check (true);
