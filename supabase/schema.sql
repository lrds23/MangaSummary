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
  author text not null default '',
  genres text not null default '',
  cover_url text not null default '',
  notes text not null default '',
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  updated_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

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
