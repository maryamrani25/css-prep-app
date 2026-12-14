-- CSS Prep — private file library (Supabase Storage). Run once in SQL Editor.
-- Creates a PRIVATE bucket "library" (50 MB per file) and rules so each signed-in
-- user can only read/write files inside their own folder (<their user id>/...).

insert into storage.buckets (id, name, public, file_size_limit)
values ('library', 'library', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = 52428800;

drop policy if exists "library own read" on storage.objects;
drop policy if exists "library own insert" on storage.objects;
drop policy if exists "library own update" on storage.objects;
drop policy if exists "library own delete" on storage.objects;

create policy "library own read" on storage.objects for select to authenticated
  using (bucket_id = 'library' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "library own insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'library' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "library own update" on storage.objects for update to authenticated
  using (bucket_id = 'library' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "library own delete" on storage.objects for delete to authenticated
  using (bucket_id = 'library' and (storage.foldername(name))[1] = auth.uid()::text);
