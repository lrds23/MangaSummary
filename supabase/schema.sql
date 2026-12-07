-- Execute este script no SQL Editor do seu projeto Supabase
-- Ele cria a tabela `readings` e configura Row Level Security (RLS)
-- para que cada usuário acesse apenas as próprias leituras.

create table if not exists public.readings (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  chapter text not null default '',
  type text not null default 'Mangá',
  url text not null,
  publisher text not null default '',
  status text not null default 'Lendo',
  site_status text not null default '',
  author text not null default '',
  genres text not null default '',
  cover_url text not null default '',
  notes text not null default '',
  tags text not null default '',
  rating integer not null default 0,
  site_rating numeric(4,2) not null default 0,
  release_day text not null default '',
  alt_urls jsonb not null default '[]'::jsonb,
  alt_titles jsonb not null default '[]'::jsonb,
  relations jsonb not null default '[]'::jsonb,
  is_favorite boolean not null default false,
  history jsonb not null default '[]'::jsonb,
  related_ids jsonb not null default '[]'::jsonb,
  latest_chapter text not null default '',
  latest_chapter_url text not null default '',
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  updated_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  deleted_at bigint not null default 0
);

alter table public.readings add column if not exists tags text not null default '';
alter table public.readings add column if not exists rating integer not null default 0;
alter table public.readings add column if not exists release_day text not null default '';
alter table public.readings add column if not exists alt_urls jsonb not null default '[]'::jsonb;
alter table public.readings add column if not exists is_favorite boolean not null default false;
alter table public.readings add column if not exists history jsonb not null default '[]'::jsonb;
alter table public.readings add column if not exists related_ids jsonb not null default '[]'::jsonb;
alter table public.readings add column if not exists latest_chapter text not null default '';
alter table public.readings add column if not exists latest_chapter_url text not null default '';
alter table public.readings add column if not exists site_status text not null default '';
alter table public.readings add column if not exists site_rating numeric(4,2) not null default 0;
alter table public.readings add column if not exists deleted_at bigint not null default 0;
alter table public.readings add column if not exists alt_titles jsonb not null default '[]'::jsonb;
alter table public.readings add column if not exists relations jsonb not null default '[]'::jsonb;

create index if not exists readings_user_updated_idx
  on public.readings (user_id, updated_at desc);

alter table public.readings enable row level security;

grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.readings to authenticated;

drop policy if exists "Users can view own readings" on public.readings;
create policy "Users can view own readings"
  on public.readings for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own readings" on public.readings;
create policy "Users can insert own readings"
  on public.readings for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own readings" on public.readings;
create policy "Users can update own readings"
  on public.readings for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own readings" on public.readings;
create policy "Users can delete own readings"
  on public.readings for delete
  using (auth.uid() = user_id);

-- Tabela de sites de busca personalizados
create table if not exists public.search_engines (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  host text not null default '',
  template text not null,
  enabled boolean not null default true,
  updated_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

create index if not exists search_engines_user_updated_idx
  on public.search_engines (user_id, updated_at desc);

alter table public.search_engines enable row level security;

grant select, insert, update, delete on table public.search_engines to authenticated;

drop policy if exists "Users can view own search_engines" on public.search_engines;
create policy "Users can view own search_engines"
  on public.search_engines for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own search_engines" on public.search_engines;
create policy "Users can insert own search_engines"
  on public.search_engines for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own search_engines" on public.search_engines;
create policy "Users can update own search_engines"
  on public.search_engines for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own search_engines" on public.search_engines;
create policy "Users can delete own search_engines"
  on public.search_engines for delete
  using (auth.uid() = user_id);

-- Tabela de notificações sincronizadas
create table if not exists public.notifications (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  type text not null default 'chapter',
  title text not null,
  message text not null default '',
  url text not null default '',
  reading_id text not null default '',
  chapter text not null default '',
  is_read boolean not null default false,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  updated_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  deleted_at bigint not null default 0
);

create index if not exists notifications_user_updated_idx
  on public.notifications (user_id, updated_at desc);

alter table public.notifications enable row level security;

grant select, insert, update, delete on table public.notifications to authenticated;

drop policy if exists "Users can view own notifications" on public.notifications;
create policy "Users can view own notifications"
  on public.notifications for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own notifications" on public.notifications;
create policy "Users can insert own notifications"
  on public.notifications for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own notifications" on public.notifications;
create policy "Users can update own notifications"
  on public.notifications for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own notifications" on public.notifications;
create policy "Users can delete own notifications"
  on public.notifications for delete
  using (auth.uid() = user_id);
