-- CSS Prep — cloud sync table for Supabase (free tier).
-- Paste this whole file into Supabase > SQL Editor > New query, then press RUN.

create table if not exists public.records (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  store      text not null,
  id         text not null,
  data       jsonb not null,
  updated_at timestamptz not null default now(),
  synced_at  timestamptz not null default now(),
  primary key (user_id, store, id)
);

create index if not exists records_user_synced on public.records (user_id, synced_at);

-- Server stamps every upload, so devices with wrong clocks still sync correctly.
create or replace function public.records_stamp() returns trigger
language plpgsql as $$
begin
  new.synced_at := clock_timestamp();
  return new;
end $$;

drop trigger if exists records_stamp on public.records;
create trigger records_stamp before insert or update on public.records
for each row execute function public.records_stamp();

-- Security: each user can only see and change their own rows.
alter table public.records enable row level security;

drop policy if exists "own rows" on public.records;
create policy "own rows" on public.records
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Allow signed-in users to use the table through the app's API.
grant select, insert, update, delete on public.records to authenticated;
