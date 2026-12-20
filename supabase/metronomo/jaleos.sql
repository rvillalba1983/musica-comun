-- Jaleos del metrónomo flamenco en Supabase (mismo proyecto que Siguiente Capítulo).
-- Pegar entero en el SQL Editor del dashboard y pulsar Run. Se puede ejecutar más de una vez.
-- Cualquiera puede OÍR los jaleos; solo el administrador (el primer usuario del proyecto, Lito) puede subir o borrar.

-- 1) Quién administra los jaleos
create table if not exists public.metronomo_admins (
  user_id uuid primary key references auth.users on delete cascade
);
alter table public.metronomo_admins enable row level security;
insert into public.metronomo_admins (user_id)
  select id from auth.users order by created_at limit 1
  on conflict do nothing;

create or replace function public.es_admin_metronomo()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.metronomo_admins where user_id = auth.uid());
$$;
grant execute on function public.es_admin_metronomo() to anon, authenticated;

-- 2) Lista de jaleos
create table if not exists public.jaleos (
  id uuid primary key default gen_random_uuid(),
  texto text not null,
  ruta text not null unique,          -- nombre del archivo en el bucket "jaleos"
  duracion real,
  creado timestamptz not null default now()
);
alter table public.jaleos enable row level security;
drop policy if exists "jaleos: todos leen" on public.jaleos;
create policy "jaleos: todos leen" on public.jaleos for select to anon, authenticated using (true);
drop policy if exists "jaleos: admin añade" on public.jaleos;
create policy "jaleos: admin añade" on public.jaleos for insert to authenticated with check (public.es_admin_metronomo());
drop policy if exists "jaleos: admin borra" on public.jaleos;
create policy "jaleos: admin borra" on public.jaleos for delete to authenticated using (public.es_admin_metronomo());

-- 3) Archivos de audio (bucket público de solo lectura, WAV de hasta 250 KB)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('jaleos', 'jaleos', true, 256000, array['audio/wav'])
on conflict (id) do update set public = true, file_size_limit = 256000, allowed_mime_types = array['audio/wav'];

drop policy if exists "jaleos: admin sube audio" on storage.objects;
create policy "jaleos: admin sube audio" on storage.objects for insert to authenticated
  with check (bucket_id = 'jaleos' and public.es_admin_metronomo());
drop policy if exists "jaleos: admin borra audio" on storage.objects;
create policy "jaleos: admin borra audio" on storage.objects for delete to authenticated
  using (bucket_id = 'jaleos' and public.es_admin_metronomo());

drop policy if exists "jaleos: admin ve audio" on storage.objects;
-- Sin esta política, borrar un archivo desde la web no hace nada (Supabase necesita poder «verlo» para borrarlo)
create policy "jaleos: admin ve audio" on storage.objects for select to authenticated
  using (bucket_id = 'jaleos' and public.es_admin_metronomo());

-- Comprobación: debe salir una fila con tu correo
select u.email as administrador from public.metronomo_admins a join auth.users u on u.id = a.user_id;
