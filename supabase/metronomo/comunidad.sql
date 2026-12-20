-- comunidad.sql (11-dic): cualquiera que entre con Google puede subir marcajes, secuencias y sonidos.
-- Todo el mundo ve todo. Cada uno edita y borra lo suyo; el autor (metronomo_admins) puede borrar lo de todos.
-- Ejecutar una vez en Supabase → SQL Editor, después de jaleos.sql, marcajes.sql y secuencias.sql.
-- Se puede repetir sin problema.

-- 1) Quién es el autor de la web (la lista es pública: sirve para saber qué es «oficial»)
create or replace function public.metronomo_admin_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select user_id from public.metronomo_admins;
$$;
grant execute on function public.metronomo_admin_ids() to anon, authenticated;

-- 2) Columna autor en las tres tablas (lo ya guardado pasa a ser del autor de la web)
alter table public.jaleos               add column if not exists autor uuid default auth.uid() references auth.users on delete set null;
alter table public.jaleos               add column if not exists autor_nombre text;
alter table public.metronomo_marcajes   add column if not exists autor uuid default auth.uid() references auth.users on delete set null;
alter table public.metronomo_marcajes   add column if not exists autor_nombre text;
alter table public.metronomo_secuencias add column if not exists autor uuid default auth.uid() references auth.users on delete set null;
alter table public.metronomo_secuencias add column if not exists autor_nombre text;

update public.jaleos               set autor = (select user_id from public.metronomo_admins limit 1) where autor is null;
update public.metronomo_marcajes   set autor = (select user_id from public.metronomo_admins limit 1) where autor is null;
update public.metronomo_secuencias set autor = (select user_id from public.metronomo_admins limit 1) where autor is null;

-- 3) Secuencias: el nombre ya no es único en toda la web, sino por persona
alter table public.metronomo_secuencias drop constraint if exists metronomo_secuencias_nombre_key;
create unique index if not exists metronomo_secuencias_autor_nombre on public.metronomo_secuencias (autor, nombre);

-- 4) Reglas: todos leen; con sesión se añade (a tu nombre); cada uno cambia/borra lo suyo; el autor, todo
drop policy if exists "jaleos: admin añade" on public.jaleos;
drop policy if exists "jaleos: admin borra" on public.jaleos;
drop policy if exists "jaleos: cada uno añade" on public.jaleos;
create policy "jaleos: cada uno añade" on public.jaleos for insert to authenticated
  with check (autor = auth.uid());
drop policy if exists "jaleos: dueño o autor borra" on public.jaleos;
create policy "jaleos: dueño o autor borra" on public.jaleos for delete to authenticated
  using (autor = auth.uid() or public.es_admin_metronomo());

drop policy if exists "marcajes: admin añade" on public.metronomo_marcajes;
drop policy if exists "marcajes: admin cambia" on public.metronomo_marcajes;
drop policy if exists "marcajes: admin borra" on public.metronomo_marcajes;
drop policy if exists "marcajes: cada uno añade" on public.metronomo_marcajes;
create policy "marcajes: cada uno añade" on public.metronomo_marcajes for insert to authenticated
  with check (autor = auth.uid());
drop policy if exists "marcajes: dueño cambia" on public.metronomo_marcajes;
create policy "marcajes: dueño cambia" on public.metronomo_marcajes for update to authenticated
  using (autor = auth.uid()) with check (autor = auth.uid());
drop policy if exists "marcajes: dueño o autor borra" on public.metronomo_marcajes;
create policy "marcajes: dueño o autor borra" on public.metronomo_marcajes for delete to authenticated
  using (autor = auth.uid() or public.es_admin_metronomo());

drop policy if exists "secuencias: admin añade" on public.metronomo_secuencias;
drop policy if exists "secuencias: admin cambia" on public.metronomo_secuencias;
drop policy if exists "secuencias: admin borra" on public.metronomo_secuencias;
drop policy if exists "secuencias: cada uno añade" on public.metronomo_secuencias;
create policy "secuencias: cada uno añade" on public.metronomo_secuencias for insert to authenticated
  with check (autor = auth.uid());
drop policy if exists "secuencias: dueño cambia" on public.metronomo_secuencias;
create policy "secuencias: dueño cambia" on public.metronomo_secuencias for update to authenticated
  using (autor = auth.uid()) with check (autor = auth.uid());
drop policy if exists "secuencias: dueño o autor borra" on public.metronomo_secuencias;
create policy "secuencias: dueño o autor borra" on public.metronomo_secuencias for delete to authenticated
  using (autor = auth.uid() or public.es_admin_metronomo());

-- 5) Audio: cada usuario sube en su carpeta (<su id>/<instrumento>/archivo.wav); el autor, en cualquiera
drop policy if exists "jaleos: admin sube audio" on storage.objects;
drop policy if exists "jaleos: admin borra audio" on storage.objects;
drop policy if exists "jaleos: admin ve audio" on storage.objects;
drop policy if exists "jaleos: sube audio" on storage.objects;
create policy "jaleos: sube audio" on storage.objects for insert to authenticated
  with check (bucket_id = 'jaleos' and ((storage.foldername(name))[1] = auth.uid()::text or public.es_admin_metronomo()));
drop policy if exists "jaleos: ve audio" on storage.objects;
create policy "jaleos: ve audio" on storage.objects for select to authenticated
  using (bucket_id = 'jaleos' and ((storage.foldername(name))[1] = auth.uid()::text or public.es_admin_metronomo()));
drop policy if exists "jaleos: borra audio" on storage.objects;
create policy "jaleos: borra audio" on storage.objects for delete to authenticated
  using (bucket_id = 'jaleos' and ((storage.foldername(name))[1] = auth.uid()::text or public.es_admin_metronomo()));

-- Comprobación: cuántas cosas hay de cada tipo y de quién
select 'jaleos' as tabla, count(*) as filas, count(autor) as con_autor from public.jaleos
union all select 'marcajes', count(*), count(autor) from public.metronomo_marcajes
union all select 'secuencias', count(*), count(autor) from public.metronomo_secuencias;
