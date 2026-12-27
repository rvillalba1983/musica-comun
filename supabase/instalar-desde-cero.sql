-- instalar-desde-cero.sql — TODO el SQL de los metrónomos, las métricas y los enlaces cortos, en el orden en que se ejecutó.
-- Sirve para montar un proyecto de Supabase NUEVO (o comprobar que todo encaja). Es la unión de los archivos de
-- metronomo/, metricas.sql y enlaces-cortos.sql, sin cambiar nada: si cambias uno de ellos, vuelve a generarlo (ver README.md).
-- Se puede repetir sin problema. NO hace falta ejecutarlo en el proyecto actual (ver en README.md qué falta por ejecutar).
--
-- ANTES de ejecutarlo en un proyecto nuevo:
--   · Activar Authentication → Providers → Google y entrar UNA vez con la cuenta de Lito en cualquier metrónomo:
--     el primer paso (jaleos.sql) hace administrador al usuario más antiguo de auth.users.
--     Si el proyecto ya tiene otros usuarios (p. ej. Siguiente Capítulo), comprueba al final que el
--     administrador es Lito (la consulta del primer bloque lo enseña).
--   · Ver docs/CONFIGURACION.md para lo que no es SQL (Redirect URLs, Google, Pages).


-- ============================================================
-- metronomo/jaleos.sql
-- ============================================================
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


-- ============================================================
-- metronomo/marcajes.sql
-- ============================================================
-- Marcajes propios del metrónomo flamenco en Supabase.
-- Requiere haber ejecutado antes supabase/jaleos.sql (usa public.es_admin_metronomo()).
-- Pegar entero en el SQL Editor del dashboard y pulsar Run. Se puede ejecutar más de una vez.
-- Cualquiera puede VER y usar los marcajes; solo el administrador (Lito) puede guardarlos o borrarlos.

create table if not exists public.metronomo_marcajes (
  id uuid primary key default gen_random_uuid(),
  clave text not null unique,        -- id del marcaje en la web (propio-...)
  palo text not null,
  nombre text not null,
  datos jsonb not null,              -- {id, palo, nombre, uso, nivel, descripcion, pulsosPorCompas, subdivision, etiquetas, acentos, pistas, jaleos}
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now()
);
alter table public.metronomo_marcajes enable row level security;

drop policy if exists "marcajes: todos leen" on public.metronomo_marcajes;
create policy "marcajes: todos leen" on public.metronomo_marcajes
  for select to anon, authenticated using (true);
drop policy if exists "marcajes: admin añade" on public.metronomo_marcajes;
create policy "marcajes: admin añade" on public.metronomo_marcajes
  for insert to authenticated with check (public.es_admin_metronomo());
drop policy if exists "marcajes: admin cambia" on public.metronomo_marcajes;
create policy "marcajes: admin cambia" on public.metronomo_marcajes
  for update to authenticated using (public.es_admin_metronomo()) with check (public.es_admin_metronomo());
drop policy if exists "marcajes: admin borra" on public.metronomo_marcajes;
create policy "marcajes: admin borra" on public.metronomo_marcajes
  for delete to authenticated using (public.es_admin_metronomo());

-- Comprobación: debe salir 0 la primera vez
select count(*) as marcajes_guardados from public.metronomo_marcajes;


-- ============================================================
-- metronomo/secuencias.sql
-- ============================================================
-- Secuencias por minutos del metrónomo flamenco en Supabase.
-- Requiere haber ejecutado antes supabase/jaleos.sql (usa public.es_admin_metronomo()).
-- Pegar entero en el SQL Editor del dashboard y pulsar Run. Se puede ejecutar más de una vez.
-- Cualquiera puede VER y usar las secuencias; solo el administrador (Lito) puede guardarlas o borrarlas.

create table if not exists public.metronomo_secuencias (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique,
  tramos jsonb not null,             -- [{nombre, palo, marcaje, bpm, bpmFinal, duracion, unidad}]
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now()
);
alter table public.metronomo_secuencias enable row level security;

drop policy if exists "secuencias: todos leen" on public.metronomo_secuencias;
create policy "secuencias: todos leen" on public.metronomo_secuencias
  for select to anon, authenticated using (true);
drop policy if exists "secuencias: admin añade" on public.metronomo_secuencias;
create policy "secuencias: admin añade" on public.metronomo_secuencias
  for insert to authenticated with check (public.es_admin_metronomo());
drop policy if exists "secuencias: admin cambia" on public.metronomo_secuencias;
create policy "secuencias: admin cambia" on public.metronomo_secuencias
  for update to authenticated using (public.es_admin_metronomo()) with check (public.es_admin_metronomo());
drop policy if exists "secuencias: admin borra" on public.metronomo_secuencias;
create policy "secuencias: admin borra" on public.metronomo_secuencias
  for delete to authenticated using (public.es_admin_metronomo());

-- Comprobación: debe salir 0 la primera vez
select count(*) as secuencias_guardadas from public.metronomo_secuencias;


-- ============================================================
-- metronomo/jaleos-borrar-archivos.sql
-- ============================================================
-- Arreglo (11-dic): al borrar un sonido se quitaba de la lista pero el archivo .wav se quedaba en el almacén.
-- Supabase solo borra archivos que el usuario puede «ver»: esta política deja verlos al autor.
-- Ejecutar una vez en Supabase → SQL Editor. Se puede repetir sin problema.
drop policy if exists "jaleos: admin ve audio" on storage.objects;
create policy "jaleos: admin ve audio" on storage.objects for select to authenticated
  using (bucket_id = 'jaleos' and public.es_admin_metronomo());


-- ============================================================
-- metronomo/audio-250kb.sql
-- ============================================================
-- audio-250kb.sql (11-dic, pedido de Lito): cada audio de la web ocupa como mucho 250 KB.
-- La web ya los pasa a 22 050 Hz y los recorta para que quepan (unos 5,8 s). Ejecutar una vez en el SQL Editor.
update storage.buckets set file_size_limit = 256000 where id = 'jaleos';
select id, file_size_limit from storage.buckets where id = 'jaleos';


-- ============================================================
-- metronomo/comunidad.sql
-- ============================================================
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


-- ============================================================
-- metronomo/limites.sql
-- ============================================================
-- limites.sql (11-dic, pedido de Lito). Ejecutar una vez en Supabase → SQL Editor, después de comunidad.sql.
-- Se puede repetir sin problema.
--
-- OJO: este proyecto de Supabase lo comparte el metrónomo con Siguiente Capítulo. Por eso NO se tocan las
-- cuentas de Google (auth.users): el metrónomo lleva su propia lista de usuarios (metronomo_usuarios).
-- Borrar a alguien del metrónomo quita sus cosas del metrónomo, no su cuenta ni lo que tenga en otra web.
--
-- Límites (el autor de la web, en metronomo_admins, no tiene ninguno y nunca se borra):
--   · 200 usuarios como máximo en el metrónomo
--   · si alguien no entra en el metrónomo en 1 mes, se borran él y lo que subió
--   · por usuario: 2 audios de cada sonido (palma clara, palma sorda, cajón grave, cajón agudo, nudillos, jaleo),
--     20 secuencias y 20 marcajes

-- 1) Usuarios del metrónomo
create table if not exists public.metronomo_usuarios (
  user_id uuid primary key references auth.users on delete cascade,
  nombre text,
  alta timestamptz not null default now(),
  ultimo_acceso timestamptz not null default now()
);
alter table public.metronomo_usuarios enable row level security;
drop policy if exists "usuarios: cada uno se ve" on public.metronomo_usuarios;
create policy "usuarios: cada uno se ve" on public.metronomo_usuarios for select to authenticated
  using (user_id = auth.uid() or public.es_admin_metronomo());

-- Lo llama la web al entrar con Google: da de alta (si cabe) y apunta el último acceso.
-- Devuelve 'ok', o 'lleno' si ya hay 200 usuarios y este no estaba.
create or replace function public.metronomo_entrar(p_nombre text default null)
returns text language plpgsql security definer set search_path = public as $$
declare yo uuid := auth.uid();
begin
  if yo is null then return 'sin-sesion'; end if;
  update metronomo_usuarios set ultimo_acceso = now(), nombre = coalesce(p_nombre, nombre) where user_id = yo;
  if found then return 'ok'; end if;
  if not public.es_admin_metronomo() and (select count(*) from metronomo_usuarios) >= 200 then
    return 'lleno';
  end if;
  insert into metronomo_usuarios (user_id, nombre) values (yo, p_nombre) on conflict (user_id) do update set ultimo_acceso = now();
  return 'ok';
end $$;
grant execute on function public.metronomo_entrar(text) to authenticated;

create or replace function public.metronomo_es_usuario()
returns boolean language sql stable security definer set search_path = public as $$
  select public.es_admin_metronomo() or exists (select 1 from metronomo_usuarios where user_id = auth.uid());
$$;
grant execute on function public.metronomo_es_usuario() to anon, authenticated;

-- Cuánto lleva guardado cada uno (para que la web avise antes de llegar al límite)
create or replace function public.metronomo_mis_cuentas()
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'admin', public.es_admin_metronomo(),
    'usuarios', (select count(*) from metronomo_usuarios),
    'marcajes', (select count(*) from metronomo_marcajes where autor = auth.uid()),
    'secuencias', (select count(*) from metronomo_secuencias where autor = auth.uid()),
    'audios', (select coalesce(json_object_agg(i, n), '{}'::json) from (
       select split_part(ruta, '/', 2) as i, count(*) as n from jaleos
       where autor = auth.uid() and ruta like auth.uid()::text || '/%' group by 1) t)
  );
$$;
grant execute on function public.metronomo_mis_cuentas() to authenticated;

-- 2) Solo los usuarios dados de alta pueden añadir (además de la regla de que sea a su nombre)
drop policy if exists "jaleos: cada uno añade" on public.jaleos;
create policy "jaleos: cada uno añade" on public.jaleos for insert to authenticated
  with check (autor = auth.uid() and public.metronomo_es_usuario());
drop policy if exists "marcajes: cada uno añade" on public.metronomo_marcajes;
create policy "marcajes: cada uno añade" on public.metronomo_marcajes for insert to authenticated
  with check (autor = auth.uid() and public.metronomo_es_usuario());
drop policy if exists "secuencias: cada uno añade" on public.metronomo_secuencias;
create policy "secuencias: cada uno añade" on public.metronomo_secuencias for insert to authenticated
  with check (autor = auth.uid() and public.metronomo_es_usuario());
drop policy if exists "jaleos: sube audio" on storage.objects;
create policy "jaleos: sube audio" on storage.objects for insert to authenticated
  with check (bucket_id = 'jaleos' and (public.es_admin_metronomo()
    or ((storage.foldername(name))[1] = auth.uid()::text and public.metronomo_es_usuario())));

-- 3) Límites por usuario (los mensajes llegan tal cual a la web)
create or replace function public.metronomo_limite_audios()
returns trigger language plpgsql security definer set search_path = public as $$
declare inst text := split_part(new.ruta, '/', 2);
begin
  if public.es_admin_metronomo() then return new; end if;
  if (select count(*) from jaleos where autor = new.autor and split_part(ruta, '/', 2) = inst) >= 2 then
    raise exception 'Límite: puedes tener 2 audios de cada sonido. Borra uno de los tuyos para subir otro.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists metronomo_limite_audios on public.jaleos;
create trigger metronomo_limite_audios before insert on public.jaleos
  for each row execute function public.metronomo_limite_audios();

create or replace function public.metronomo_limite_marcajes()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.es_admin_metronomo() then return new; end if;
  if exists (select 1 from metronomo_marcajes where clave = new.clave) then return new; end if;  -- es un cambio, no uno nuevo
  if (select count(*) from metronomo_marcajes where autor = new.autor) >= 20 then
    raise exception 'Límite: puedes tener 20 marcajes en la web. Borra alguno de los tuyos para guardar otro.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists metronomo_limite_marcajes on public.metronomo_marcajes;
create trigger metronomo_limite_marcajes before insert on public.metronomo_marcajes
  for each row execute function public.metronomo_limite_marcajes();

create or replace function public.metronomo_limite_secuencias()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.es_admin_metronomo() then return new; end if;
  if exists (select 1 from metronomo_secuencias where autor = new.autor and nombre = new.nombre) then return new; end if;
  if (select count(*) from metronomo_secuencias where autor = new.autor) >= 20 then
    raise exception 'Límite: puedes tener 20 secuencias en la web. Borra alguna de las tuyas para guardar otra.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists metronomo_limite_secuencias on public.metronomo_secuencias;
create trigger metronomo_limite_secuencias before insert on public.metronomo_secuencias
  for each row execute function public.metronomo_limite_secuencias();

-- 4) Limpieza: quien lleve más de 1 mes sin entrar se borra con sus cosas (nunca el autor).
-- Los archivos .wav que quedan sin fila los borra la web la próxima vez que entra el autor (limpiarHuerfanos).
create or replace function public.metronomo_limpiar_inactivos()
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  with viejos as (
    select user_id from metronomo_usuarios
    where ultimo_acceso < now() - interval '1 month'
      and user_id not in (select user_id from metronomo_admins)
  ), b1 as (delete from jaleos where autor in (select user_id from viejos)),
     b2 as (delete from metronomo_marcajes where autor in (select user_id from viejos)),
     b3 as (delete from metronomo_secuencias where autor in (select user_id from viejos))
  delete from metronomo_usuarios where user_id in (select user_id from viejos);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.metronomo_limpiar_inactivos() from public, anon, authenticated;

-- Los que ya habían subido algo antes de esta regla cuentan como usuarios desde hoy
insert into public.metronomo_usuarios (user_id, nombre)
  select distinct autor, autor_nombre from (
    select autor, autor_nombre from public.jaleos union all
    select autor, autor_nombre from public.metronomo_marcajes union all
    select autor, autor_nombre from public.metronomo_secuencias) t
  where autor is not null
on conflict (user_id) do nothing;

-- 5) Tarea diaria a las 4:00 (hora UTC) con pg_cron
create extension if not exists pg_cron;
select cron.unschedule(jobid) from cron.job where jobname = 'metronomo-limpiar-inactivos';
select cron.schedule('metronomo-limpiar-inactivos', '0 4 * * *', 'select public.metronomo_limpiar_inactivos()');

-- Comprobación
select (select count(*) from public.metronomo_usuarios) as usuarios,
       (select count(*) from cron.job where jobname = 'metronomo-limpiar-inactivos') as tarea_programada;


-- ============================================================
-- metronomo/webs.sql
-- ============================================================
-- webs.sql (11-dic): tres webs del metrónomo en el mismo Supabase, cada una con sus datos.
--   'flamenco' → https://rvillalba1983.github.io/metronomo-flamenco/
--   'latino'   → https://rvillalba1983.github.io/metronomo-latino/
--   'autor'    → https://rvillalba1983.github.io/metronomo-cancion-autor/
-- Ejecutar UNA vez en Supabase → SQL Editor (después de comunidad.sql y limites.sql). Se puede repetir.
--
-- Qué hace:
--   · Columna «web» en jaleos (audios), metronomo_marcajes y metronomo_secuencias. Lo que ya hay es del flamenco.
--   · Cada web solo ve lo suyo (lo filtra la propia web) y los límites cuentan por web:
--     2 audios de cada sonido, 20 marcajes y 20 secuencias por usuario EN CADA WEB.
--   · Usuarios (máx. 200) y administrador (Lito) se comparten: una misma cuenta de Google vale para las tres.
--   · NO se toca auth.users (compartido con Siguiente Capítulo).
--
-- Además, a mano, en Supabase → Authentication → URL Configuration → Redirect URLs, añadir:
--   https://rvillalba1983.github.io/metronomo-latino/**
--   https://rvillalba1983.github.io/metronomo-cancion-autor/**

-- 1) Columna web
alter table public.jaleos               add column if not exists web text not null default 'flamenco';
alter table public.metronomo_marcajes   add column if not exists web text not null default 'flamenco';
alter table public.metronomo_secuencias add column if not exists web text not null default 'flamenco';
do $$ begin
  begin alter table public.jaleos               add constraint jaleos_web_ok check (web in ('flamenco','latino','autor')); exception when duplicate_object then null; end;
  begin alter table public.metronomo_marcajes   add constraint marcajes_web_ok check (web in ('flamenco','latino','autor')); exception when duplicate_object then null; end;
  begin alter table public.metronomo_secuencias add constraint secuencias_web_ok check (web in ('flamenco','latino','autor')); exception when duplicate_object then null; end;
end $$;
create index if not exists jaleos_web on public.jaleos (web);
create index if not exists metronomo_marcajes_web on public.metronomo_marcajes (web);

-- 2) Secuencias: nombre único por persona y web (la misma persona puede tener «Calentamiento» en cada web)
create unique index if not exists metronomo_secuencias_autor_web_nombre on public.metronomo_secuencias (autor, web, nombre);
drop index if exists public.metronomo_secuencias_autor_nombre;

-- 3) Límites por web
create or replace function public.metronomo_limite_audios()
returns trigger language plpgsql security definer set search_path = public as $$
declare inst text := split_part(new.ruta, '/', 2);
begin
  if public.es_admin_metronomo() then return new; end if;
  if (select count(*) from jaleos where autor = new.autor and web = new.web and split_part(ruta, '/', 2) = inst) >= 2 then
    raise exception 'Límite: puedes tener 2 audios de cada sonido. Borra uno de los tuyos para subir otro.' using errcode = 'P0001';
  end if;
  return new;
end $$;

create or replace function public.metronomo_limite_marcajes()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.es_admin_metronomo() then return new; end if;
  if exists (select 1 from metronomo_marcajes where clave = new.clave) then return new; end if;  -- es un cambio, no uno nuevo
  if (select count(*) from metronomo_marcajes where autor = new.autor and web = new.web) >= 20 then
    raise exception 'Límite: puedes tener 20 marcajes en la web. Borra alguno de los tuyos para guardar otro.' using errcode = 'P0001';
  end if;
  return new;
end $$;

create or replace function public.metronomo_limite_secuencias()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.es_admin_metronomo() then return new; end if;
  if exists (select 1 from metronomo_secuencias where autor = new.autor and web = new.web and nombre = new.nombre) then return new; end if;
  if (select count(*) from metronomo_secuencias where autor = new.autor and web = new.web) >= 20 then
    raise exception 'Límite: puedes tener 20 secuencias en la web. Borra alguna de las tuyas para guardar otra.' using errcode = 'P0001';
  end if;
  return new;
end $$;

-- 4) Cuánto lleva guardado cada uno, en una web (sin argumento: flamenco, como antes)
drop function if exists public.metronomo_mis_cuentas();
create or replace function public.metronomo_mis_cuentas(p_web text default 'flamenco')
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'admin', public.es_admin_metronomo(),
    'usuarios', (select count(*) from metronomo_usuarios),
    'marcajes', (select count(*) from metronomo_marcajes where autor = auth.uid() and web = p_web),
    'secuencias', (select count(*) from metronomo_secuencias where autor = auth.uid() and web = p_web),
    'audios', (select coalesce(json_object_agg(i, n), '{}'::json) from (
       select split_part(ruta, '/', 2) as i, count(*) as n from jaleos
       where autor = auth.uid() and web = p_web and ruta like auth.uid()::text || '/%' group by 1) t)
  );
$$;
grant execute on function public.metronomo_mis_cuentas(text) to authenticated;

-- Comprobación: cuántas filas hay de cada web
select 'audios' as que, web, count(*) from public.jaleos group by web
union all select 'marcajes', web, count(*) from public.metronomo_marcajes group by web
union all select 'secuencias', web, count(*) from public.metronomo_secuencias group by web
order by 1, 2;


-- ============================================================
-- metronomo/estilos.sql
-- ============================================================
-- estilos.sql (13-dic): cuarta web del metrónomo en el mismo Supabase.
--   'estilos' → https://rvillalba1983.github.io/metronomo-estilos/
-- Ejecutar UNA vez en Supabase → SQL Editor (después de webs.sql, que ya está ejecutado). Se puede repetir.
--
-- Qué hace: deja que las filas de audios, marcajes y secuencias lleven web = 'estilos'.
-- Todo lo demás (límites por web, usuarios, administrador, cuentas) ya funciona por web desde webs.sql.
-- NO se toca auth.users (compartido con Siguiente Capítulo).
--
-- Además, a mano, en Supabase → Authentication → URL Configuration → Redirect URLs, añadir:
--   https://rvillalba1983.github.io/metronomo-estilos/**

alter table public.jaleos               drop constraint if exists jaleos_web_ok;
alter table public.metronomo_marcajes   drop constraint if exists marcajes_web_ok;
alter table public.metronomo_secuencias drop constraint if exists secuencias_web_ok;
alter table public.jaleos               add constraint jaleos_web_ok     check (web in ('flamenco','latino','autor','estilos'));
alter table public.metronomo_marcajes   add constraint marcajes_web_ok   check (web in ('flamenco','latino','autor','estilos'));
alter table public.metronomo_secuencias add constraint secuencias_web_ok check (web in ('flamenco','latino','autor','estilos'));

-- Comprobación: debe salir 'estilos' en las tres restricciones
select conname, pg_get_constraintdef(oid) from pg_constraint where conname like '%web_ok';


-- ============================================================
-- metronomo/limites-jaleos.sql
-- ============================================================
-- limites-jaleos.sql (14-dic, pedido de Lito). Ejecutar una vez en Supabase → SQL Editor. Se puede repetir.
-- Va después de limites.sql y webs.sql (ya ejecutados).
--
-- Límite de audios por usuario y web (el autor, en metronomo_admins, no tiene ninguno):
--   · 2 audios de cada sonido (palma clara, cajón grave, clave, conga…)
--   · EXCEPTO jaleos (coros en el latino): 2 audios de cada frase («¡Olé!», «¡Arsa!»…), no 2 en total.
-- Antes los jaleos contaban todos juntos como un solo sonido: solo se podían subir 2 en total.
-- La web (grabador.js de musica-comun) avisa con la misma regla antes de subir.
-- NO toca auth.users (compartido con Siguiente Capítulo).

create or replace function public.metronomo_limite_audios()
returns trigger language plpgsql security definer set search_path = public as $$
declare inst text := split_part(new.ruta, '/', 2);
begin
  if public.es_admin_metronomo() then return new; end if;
  if inst = 'jaleo' then
    if (select count(*) from jaleos where autor = new.autor and web = new.web
          and split_part(ruta, '/', 2) = 'jaleo' and texto is not distinct from new.texto) >= 2 then
      raise exception 'Límite: puedes tener 2 audios de cada frase de jaleo. Borra uno de los tuyos o elige otra frase.' using errcode = 'P0001';
    end if;
  elsif (select count(*) from jaleos where autor = new.autor and web = new.web and split_part(ruta, '/', 2) = inst) >= 2 then
    raise exception 'Límite: puedes tener 2 audios de cada sonido. Borra uno de los tuyos para subir otro.' using errcode = 'P0001';
  end if;
  return new;
end $$;

-- El disparador ya existe (limites.sql); se vuelve a crear por si acaso
drop trigger if exists metronomo_limite_audios on public.jaleos;
create trigger metronomo_limite_audios before insert on public.jaleos
  for each row execute function public.metronomo_limite_audios();

-- Comprobación: debe salir «jaleo» en la definición
select position('jaleo' in pg_get_functiondef('public.metronomo_limite_audios()'::regprocedure)) > 0 as regla_jaleos_puesta;


-- ============================================================
-- metronomo/privacidad.sql
-- ============================================================
-- privacidad.sql (14-dic, revisión legal). Ejecutar una vez en Supabase → SQL Editor, después de limites.sql y
-- webs.sql. Se puede repetir sin problema.
--
-- 1) Lo que se sube es público (cualquiera puede leer estas tablas), así que solo se guarda el nombre de pila:
--    se recortan los nombres completos que ya había. Desde ahora la web solo manda el nombre de pila.
-- 2) «Borrar mis datos»: cada persona puede borrar de golpe todo lo suyo de los metrónomos (sonidos, marcajes,
--    secuencias y su alta). No toca la cuenta de Google (auth.users), que comparte Siguiente Capítulo.
--    Los archivos .wav los borra la web antes de llamar a la función (y limpiarHuerfanos recoge los restos).

-- 1) Solo nombre de pila
update public.jaleos               set autor_nombre = split_part(btrim(autor_nombre), ' ', 1) where autor_nombre like '% %';
update public.metronomo_marcajes   set autor_nombre = split_part(btrim(autor_nombre), ' ', 1) where autor_nombre like '% %';
update public.metronomo_secuencias set autor_nombre = split_part(btrim(autor_nombre), ' ', 1) where autor_nombre like '% %';
update public.metronomo_usuarios   set nombre       = split_part(btrim(nombre), ' ', 1)       where nombre like '% %';

-- Por si una versión antigua de la web manda aún el nombre completo: se recorta al guardar.
create or replace function public.metronomo_solo_nombre_pila()
returns trigger language plpgsql as $$
begin
  if new.autor_nombre is not null then new.autor_nombre := left(split_part(btrim(new.autor_nombre), ' ', 1), 40); end if;
  return new;
end $$;
drop trigger if exists metronomo_nombre_pila on public.jaleos;
create trigger metronomo_nombre_pila before insert or update on public.jaleos
  for each row execute function public.metronomo_solo_nombre_pila();
drop trigger if exists metronomo_nombre_pila on public.metronomo_marcajes;
create trigger metronomo_nombre_pila before insert or update on public.metronomo_marcajes
  for each row execute function public.metronomo_solo_nombre_pila();
drop trigger if exists metronomo_nombre_pila on public.metronomo_secuencias;
create trigger metronomo_nombre_pila before insert or update on public.metronomo_secuencias
  for each row execute function public.metronomo_solo_nombre_pila();

create or replace function public.metronomo_solo_nombre_pila_usuario()
returns trigger language plpgsql as $$
begin
  if new.nombre is not null then new.nombre := left(split_part(btrim(new.nombre), ' ', 1), 40); end if;
  return new;
end $$;
drop trigger if exists metronomo_nombre_pila on public.metronomo_usuarios;
create trigger metronomo_nombre_pila before insert or update on public.metronomo_usuarios
  for each row execute function public.metronomo_solo_nombre_pila_usuario();

-- 2) Borrar mis datos (lo llama la web con la sesión de la persona; el autor de la web no puede usarlo)
create or replace function public.metronomo_borrar_mis_datos()
returns json language plpgsql security definer set search_path = public as $$
declare yo uuid := auth.uid(); a int; m int; s int;
begin
  if yo is null then raise exception 'No has entrado' using errcode = 'P0001'; end if;
  if public.es_admin_metronomo() then raise exception 'La cuenta del autor no se borra desde aquí' using errcode = 'P0001'; end if;
  delete from jaleos where autor = yo;               get diagnostics a = row_count;
  delete from metronomo_marcajes where autor = yo;   get diagnostics m = row_count;
  delete from metronomo_secuencias where autor = yo; get diagnostics s = row_count;
  delete from metronomo_usuarios where user_id = yo;
  return json_build_object('audios', a, 'marcajes', m, 'secuencias', s);
end $$;
revoke execute on function public.metronomo_borrar_mis_datos() from public, anon;
grant execute on function public.metronomo_borrar_mis_datos() to authenticated;

-- Comprobación: no debe quedar ningún nombre con espacios
select 'jaleos' as tabla, count(*) filter (where autor_nombre like '% %') as con_apellidos from public.jaleos
union all select 'marcajes', count(*) filter (where autor_nombre like '% %') from public.metronomo_marcajes
union all select 'secuencias', count(*) filter (where autor_nombre like '% %') from public.metronomo_secuencias
union all select 'usuarios', count(*) filter (where nombre like '% %') from public.metronomo_usuarios;


-- ============================================================
-- metricas.sql
-- ============================================================
-- metricas.sql (14-dic) — Métricas de uso anónimas de todas las apps (metricas.js) y resumen para Lito.
-- Ejecutar una vez en Supabase → SQL Editor (proyecto de Siguiente Capítulo). Se puede repetir sin problema.
-- Necesita es_admin_metronomo() (jaleos.sql del metrónomo flamenco), que ya existe.
--
-- Qué se guarda: por día, app, herramienta y un número al azar del navegador (no la IP, no la cuenta):
-- segundos de uso activo, usos y visitas. Nadie puede leer la tabla directamente; la web solo puede SUMAR
-- con metricas_sumar, y solo el administrador puede ver el resumen con metricas_resumen.
-- Se borra solo lo que tenga más de 25 meses.

create table if not exists public.metricas_uso (
  dia         date    not null,
  app         text    not null,
  herramienta text    not null,
  visitante   uuid    not null,
  segundos    integer not null default 0,
  usos        integer not null default 0,
  visitas     integer not null default 0,
  primary key (dia, app, herramienta, visitante)
);
create index if not exists metricas_uso_visitante on public.metricas_uso (visitante, dia);
alter table public.metricas_uso enable row level security;
revoke all on public.metricas_uso from anon, authenticated;

-- La web suma lo de los últimos minutos. p_filas = [[herramienta, segundos, usos, visitas], …]
create or replace function public.metricas_sumar(p_v uuid, p_app text, p_filas jsonb)
returns void language plpgsql volatile security definer set search_path = public as $$
declare
  hoy date := (now() at time zone 'Europe/Madrid')::date;
  f jsonb; n int := 0; h text;
begin
  if p_v is null or p_app is null or p_app !~ '^[a-z0-9-]{2,30}$' or jsonb_typeof(p_filas) is distinct from 'array' then
    return;
  end if;
  for f in select value from jsonb_array_elements(p_filas) loop
    n := n + 1;
    exit when n > 60;
    continue when jsonb_typeof(f) <> 'array' or jsonb_array_length(f) < 4;
    h := f->>0;
    continue when h is null or length(h) > 80 or h ~ '[<>"''\\[:cntrl:]]';
    begin
      insert into public.metricas_uso as m (dia, app, herramienta, visitante, segundos, usos, visitas)
      values (hoy, p_app, h, p_v,
              least(greatest((f->>1)::int, 0), 3600),
              least(greatest((f->>2)::int, 0), 500),
              least(greatest((f->>3)::int, 0), 5))
      on conflict (dia, app, herramienta, visitante) do update set
        segundos = least(m.segundos + excluded.segundos, 86400),
        usos     = least(m.usos + excluded.usos, 100000),
        visitas  = least(m.visitas + excluded.visitas, 1000);
    exception when invalid_text_representation or numeric_value_out_of_range then
      null;   -- fila mal formada: se ignora
    end;
  end loop;
  if random() < 0.01 then
    delete from public.metricas_uso where dia < hoy - interval '25 months';
  end if;
end $$;
revoke all on function public.metricas_sumar(uuid, text, jsonb) from public;
grant execute on function public.metricas_sumar(uuid, text, jsonb) to anon, authenticated;

-- Resumen para la página /musica-comun/metricas/ (solo el administrador).
-- p_por: 'dia' o 'mes'. Las filas de la app 'prueba' (pruebas de desarrollo) no cuentan.
create or replace function public.metricas_resumen(p_desde date, p_hasta date, p_por text default 'dia')
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.es_admin_metronomo() then
    raise exception 'Solo el administrador puede ver las métricas' using errcode = '42501';
  end if;
  with
  primera as (
    select visitante, min(dia) as dia0 from public.metricas_uso where app <> 'prueba' group by visitante
  ),
  base as (
    select m.*, p.dia0,
           case when p_por = 'mes' then date_trunc('month', m.dia)::date else m.dia end as periodo,
           (p.dia0 between p_desde and p_hasta) as nuevo_rango,
           (case when p_por = 'mes' then date_trunc('month', p.dia0)::date else p.dia0 end)
             = (case when p_por = 'mes' then date_trunc('month', m.dia)::date else m.dia end) as nuevo_periodo
    from public.metricas_uso m join primera p using (visitante)
    where m.dia between p_desde and p_hasta and m.app <> 'prueba'
  ),
  serie as (
    select periodo,
           case when grouping(app) = 1 then '*' else app end as app,
           count(distinct visitante) as usuarios,
           count(distinct visitante) filter (where nuevo_periodo) as nuevos,
           coalesce(sum(visitas)  filter (where herramienta = ''), 0) as visitas,
           coalesce(sum(segundos) filter (where herramienta = ''), 0) as segundos
    from base group by grouping sets ((periodo, app), (periodo))
  ),
  totales as (
    select case when grouping(app) = 1 then '*' else app end as app,
           count(distinct visitante) as usuarios,
           count(distinct visitante) filter (where nuevo_rango) as nuevos,
           coalesce(sum(visitas)  filter (where herramienta = ''), 0) as visitas,
           coalesce(sum(segundos) filter (where herramienta = ''), 0) as segundos
    from base group by grouping sets ((app), ())
  ),
  herramientas as (
    select case when grouping(app) = 1 then '*' else app end as app, herramienta,
           count(distinct visitante) as usuarios, sum(usos) as usos, sum(segundos) as segundos
    from base where herramienta <> '' group by grouping sets ((app, herramienta), (herramienta))
  )
  select jsonb_build_object(
    'desde', p_desde, 'hasta', p_hasta, 'por', p_por,
    'siempre', (select count(*) from primera),
    'totales', coalesce((select jsonb_agg(to_jsonb(t)) from totales t), '[]'::jsonb),
    'serie', coalesce((select jsonb_agg(to_jsonb(s) order by s.periodo) from serie s), '[]'::jsonb),
    'herramientas', coalesce((select jsonb_agg(to_jsonb(h) order by h.segundos desc, h.usos desc) from herramientas h), '[]'::jsonb)
  ) into r;
  return r;
end $$;
revoke all on function public.metricas_resumen(date, date, text) from public;
grant execute on function public.metricas_resumen(date, date, text) to authenticated;


-- ============================================================
-- enlaces-cortos.sql
-- ============================================================
-- enlaces-cortos.sql (20-dic) — Enlaces cortos de todas las apps (Enlaces.acortar en v1/base/enlaces.js).
-- Ejecutar una vez en Supabase → SQL Editor (proyecto de Siguiente Capítulo). Se puede repetir sin problema.
-- No necesita nada de antes (no usa cuentas ni otras tablas).
--
-- Para qué: un enlace con datos (un concierto de Directo con muchas letras, una rutina larga…) puede tener
-- decenas de miles de caracteres y no cabe en un código QR ni en algunos mensajes. Entonces la app guarda aquí
-- la dirección entera y comparte una corta: /directo/?e=Ab3xK9Qm. Al abrirla, la app pide la dirección
-- entera y salta a ella.
--
-- Qué se guarda: solo la dirección (ruta de la app + datos del enlace: tempo, palo, setlist, letras…), nunca
-- audio, ni quién la creó, ni la IP. Nadie puede leer la tabla ni listarla: solo crear con enlace_crear y
-- leer UNO sabiendo su código con enlace_leer. La misma dirección da siempre el mismo código.
-- Límites contra abusos: 100 000 caracteres por enlace, 300 enlaces nuevos por hora entre todos y 20 000
-- en total. Se borra solo lo que lleva más de un año sin abrirse.

create table if not exists public.enlaces_cortos (
  id      text        primary key,
  huella  text        not null unique,          -- md5 de la dirección (para no repetir)
  dir     text        not null,
  creado  timestamptz not null default now(),
  abierto timestamptz,
  veces   integer     not null default 0,
  constraint enlaces_cortos_dir_ok check (length(dir) <= 100000 and dir ~ '^/[a-z0-9-]{2,40}/')
);
create index if not exists enlaces_cortos_uso on public.enlaces_cortos (coalesce(abierto, creado));
create index if not exists enlaces_cortos_creado on public.enlaces_cortos (creado);
alter table public.enlaces_cortos enable row level security;
revoke all on public.enlaces_cortos from anon, authenticated;

-- Crea (o reutiliza) el código de una dirección. p_dir = '/app/…' (misma web, sin dominio).
create or replace function public.enlace_crear(p_dir text)
returns text language plpgsql volatile security definer set search_path = public as $$
declare
  h text := md5(coalesce(p_dir, ''));
  abc constant text := 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';   -- sin l, I, O, 0, 1
  nuevo text; b bytea; i int; intento int := 0;
begin
  if p_dir is null or length(p_dir) > 100000 or p_dir !~ '^/[a-z0-9-]{2,40}/' or p_dir ~ '[[:cntrl:]]' then
    raise exception 'Enlace no válido' using errcode = '22023';
  end if;
  select id into nuevo from public.enlaces_cortos where huella = h;
  if found then return nuevo; end if;
  if (select count(*) from public.enlaces_cortos where creado > now() - interval '1 hour') >= 300
     or (select count(*) from public.enlaces_cortos) >= 20000 then
    raise exception 'Demasiados enlaces cortos ahora; prueba más tarde' using errcode = '54000';
  end if;
  loop
    intento := intento + 1;
    b := uuid_send(gen_random_uuid());
    nuevo := '';
    for i in 0..7 loop
      nuevo := nuevo || substr(abc, 1 + get_byte(b, i) % length(abc), 1);
    end loop;
    begin
      insert into public.enlaces_cortos (id, huella, dir) values (nuevo, h, p_dir);
      exit;
    exception when unique_violation then
      -- otra pestaña creó la misma dirección a la vez: se devuelve la suya
      select id into nuevo from public.enlaces_cortos where huella = h;
      if found then return nuevo; end if;
      if intento >= 5 then raise; end if;   -- código repetido (muy raro): se prueba otro
    end;
  end loop;
  if random() < 0.02 then
    delete from public.enlaces_cortos where coalesce(abierto, creado) < now() - interval '1 year';
  end if;
  return nuevo;
end $$;
revoke all on function public.enlace_crear(text) from public;
grant execute on function public.enlace_crear(text) to anon, authenticated;

-- Devuelve la dirección de un código (o null si no existe o ya se borró) y apunta que se ha abierto.
create or replace function public.enlace_leer(p_id text)
returns text language plpgsql volatile security definer set search_path = public as $$
declare d text;
begin
  if p_id is null or p_id !~ '^[a-zA-Z0-9]{6,16}$' then return null; end if;
  update public.enlaces_cortos set abierto = now(), veces = least(veces + 1, 1000000000)
   where id = p_id returning dir into d;
  return d;
end $$;
revoke all on function public.enlace_leer(text) from public;
grant execute on function public.enlace_leer(text) to anon, authenticated;


-- ============================================================
-- avisos.sql
-- ============================================================
-- avisos.sql (22-dic) — Avisos para practicar (v1/base/avisos.js): notificaciones aunque la app esté cerrada.
-- Ejecutar una vez en Supabase → SQL Editor (proyecto de Siguiente Capítulo). Se puede repetir sin problema.
-- Después hay que publicar la función supabase/functions/avisos-practica (pasos en docs/CONFIGURACION.md, sección 3).
-- Mientras falte cualquiera de las dos cosas, las apps no ofrecen el aviso: solo el recordatorio en el calendario.
--
-- Qué se guarda: la dirección de envío que da el navegador (un código al azar de Google, Apple, Mozilla o Microsoft),
-- la app, los días, la hora y la zona horaria. Ni nombre, ni cuenta, ni IP, ni lo que se practica. El mensaje va
-- vacío: el texto lo pone el propio aparato. Nadie puede leer la tabla; cada aparato solo pone o quita lo suyo.
-- Se borra al quitarlo, si el navegador lo anula o tras 60 días sin abrir la app.
--
-- Cómo funciona: cada 5 minutos pg_cron mira si toca avisar a alguien y, solo entonces, llama a la función, que coge
-- los pendientes con avisos_tomar() y los manda. La clave con la que se firman los envíos la crea la propia función
-- la primera vez y no sale de aquí (avisos_clave). Llamar a la función desde fuera no hace nada de más: solo manda lo que ya toca.

create extension if not exists pg_cron;
create extension if not exists pg_net;

create table if not exists public.avisos_practica (
  punto   text        primary key,
  app     text        not null,
  dias    smallint[]  not null,                  -- 1 = lunes … 7 = domingo
  hora    time        not null,
  zona    text        not null,
  proximo timestamptz not null,
  creado  timestamptz not null default now(),
  visto   timestamptz not null default now(),    -- última vez que se abrió la app
  constraint avisos_punto_ok check (length(punto) <= 1000 and
    punto ~ '^https://([a-z0-9-]+\.)*(google\.com|googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)/'),
  constraint avisos_app_ok check (app ~ '^[a-z0-9-]{2,40}$'),
  constraint avisos_dias_ok check (cardinality(dias) between 1 and 7 and dias <@ '{1,2,3,4,5,6,7}'::smallint[])
);
create index if not exists avisos_practica_proximo on public.avisos_practica (proximo);
create index if not exists avisos_practica_creado on public.avisos_practica (creado);
alter table public.avisos_practica enable row level security;
revoke all on public.avisos_practica from anon, authenticated;

create table if not exists public.avisos_clave (
  id      smallint primary key default 1 check (id = 1),
  publica text     not null,
  privada jsonb    not null,
  fichas  jsonb    not null default '{}'          -- firmas ya hechas, para no repetirlas en cada envío
);
alter table public.avisos_clave enable row level security;
revoke all on public.avisos_clave from anon, authenticated;
grant select, insert, update on public.avisos_clave to service_role;

-- El siguiente momento que toca, contando los cambios de hora de cada país
create or replace function public.avisos_siguiente(p_dias smallint[], p_hora time, p_zona text, p_desde timestamptz)
returns timestamptz language sql stable set search_path = public as $$
  select min(t) from (
    select ((p_desde at time zone p_zona)::date + i + p_hora) at time zone p_zona as t,
           extract(isodow from (p_desde at time zone p_zona)::date + i)::smallint as d
      from generate_series(0, 7) i) x
   where d = any(p_dias) and t > p_desde
$$;
revoke all on function public.avisos_siguiente(smallint[], time, text, timestamptz) from public, anon, authenticated;

-- La clave pública (null si la función aún no está publicada)
create or replace function public.avisos_publica()
returns text language sql stable security definer set search_path = public as $$
  select publica from public.avisos_clave where id = 1
$$;
revoke all on function public.avisos_publica() from public;
grant execute on function public.avisos_publica() to anon, authenticated;

create or replace function public.avisos_poner(p_punto text, p_app text, p_dias smallint[], p_hora text, p_zona text)
returns timestamptz language plpgsql volatile security definer set search_path = public as $$
declare h time; sig timestamptz;
begin
  begin
    h := p_hora::time;
    sig := public.avisos_siguiente(p_dias, h, p_zona, now());
  exception when others then
    sig := null;
  end;
  if sig is null then raise exception 'Aviso no válido' using errcode = '22023'; end if;
  if not exists (select 1 from public.avisos_practica where punto = p_punto)
     and ((select count(*) from public.avisos_practica where creado > now() - interval '1 hour') >= 300
          or (select count(*) from public.avisos_practica) >= 20000) then
    raise exception 'Demasiados avisos ahora; prueba más tarde' using errcode = '54000';
  end if;
  insert into public.avisos_practica as a (punto, app, dias, hora, zona, proximo)
  values (p_punto, p_app, p_dias, h, p_zona, sig)
  on conflict (punto) do update set
    -- si no cambia nada (la app se ha abierto y ya está), no se pierde un aviso que esté a punto de salir
    proximo = case when (a.dias, a.hora, a.zona) = (excluded.dias, excluded.hora, excluded.zona) then a.proximo else excluded.proximo end,
    app = excluded.app, dias = excluded.dias, hora = excluded.hora, zona = excluded.zona, visto = now()
  returning proximo into sig;
  return sig;
end $$;
revoke all on function public.avisos_poner(text, text, smallint[], text, text) from public;
grant execute on function public.avisos_poner(text, text, smallint[], text, text) to anon, authenticated;

create or replace function public.avisos_quitar(p_punto text)
returns void language sql volatile security definer set search_path = public as $$
  delete from public.avisos_practica where punto = p_punto
$$;
revoke all on function public.avisos_quitar(text) from public;
grant execute on function public.avisos_quitar(text) to anon, authenticated, service_role;

-- Los que tocan ahora, apuntando ya el siguiente: aunque se llame dos veces a la vez, cada aviso sale una sola vez.
-- Los que se han pasado más de media hora (por un corte) no se mandan: se espera al siguiente.
create or replace function public.avisos_tomar(p_max integer default 200)
returns setof text language plpgsql volatile security definer set search_path = public as $$
begin
  delete from public.avisos_practica where visto < now() - interval '60 days';
  return query
  with toca as (
    select punto, proximo as era from public.avisos_practica where proximo <= now()
     order by proximo limit p_max for update skip locked
  ), pasa as (
    update public.avisos_practica a set proximo = public.avisos_siguiente(a.dias, a.hora, a.zona, now())
      from toca where a.punto = toca.punto returning a.punto, toca.era
  )
  select pasa.punto from pasa where pasa.era > now() - interval '30 minutes';
end $$;
revoke all on function public.avisos_tomar(integer) from public, anon, authenticated;
grant execute on function public.avisos_tomar(integer) to service_role;

-- Cada 5 minutos, solo si toca avisar a alguien (o si la función aún no ha creado su clave).
-- La clave que va aquí es la pública «anon», la misma que llevan las apps en su código.
select cron.schedule('avisos-practica', '*/5 * * * *', $cron$
  select net.http_post(
    url := 'https://dfxnudfolvtlbkoypxav.supabase.co/functions/v1/avisos-practica',
    headers := '{"Content-Type": "application/json", "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRmeG51ZGZvbHZ0bGJrb3lweGF2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI5NTk0NDAsImV4cCI6MjEwODUzNTQ0MH0.hdorCO3yrXRBRZ-B-P_caZwDVW1gW1-5QJ0a7C_rvig"}'::jsonb,
    body := '{}'::jsonb)
  where exists (select 1 from public.avisos_practica where proximo <= now())
     or not exists (select 1 from public.avisos_clave)
$cron$);


-- ============================================================
-- metricas-personas.sql
-- ============================================================
-- metricas-personas.sql (27-dic, pedido de Lito) — Cuántas personas entran con su cuenta y quién es asiduo.
-- Ejecutar una vez en Supabase → SQL Editor, después de limites.sql, privacidad.sql y metricas.sql.
-- Se puede repetir sin problema. No toca auth.users (las cuentas las comparte Siguiente Capítulo).
--
-- Qué se guarda: un apunte por persona y día en que entra con su cuenta en un metrónomo (solo la fecha, sin hora,
-- sin app y sin lo que hace). Se borra con la persona («Borrar mis datos» o un mes sin entrar) y, si no, al año.
-- Solo el administrador lo ve, con metricas_personas(). Las métricas anónimas (metricas_uso) NO se cruzan con esto.

create table if not exists public.metronomo_accesos (
  user_id uuid not null references public.metronomo_usuarios (user_id) on delete cascade,
  dia     date not null,
  primary key (user_id, dia)
);
create index if not exists metronomo_accesos_dia on public.metronomo_accesos (dia);
alter table public.metronomo_accesos enable row level security;
revoke all on public.metronomo_accesos from anon, authenticated;

-- metronomo_entrar() ya apunta el último acceso cada vez que alguien abre un metrónomo con su cuenta: de ahí sale el día.
create or replace function public.metronomo_apuntar_acceso()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into metronomo_accesos (user_id, dia)
    values (new.user_id, (new.ultimo_acceso at time zone 'Europe/Madrid')::date) on conflict do nothing;
  delete from metronomo_accesos where user_id = new.user_id and dia < current_date - interval '1 year';
  return null;
end $$;
revoke execute on function public.metronomo_apuntar_acceso() from public, anon, authenticated;
drop trigger if exists metronomo_apuntar_acceso on public.metronomo_usuarios;
create trigger metronomo_apuntar_acceso after insert or update of ultimo_acceso on public.metronomo_usuarios
  for each row execute function public.metronomo_apuntar_acceso();

-- Lo que ya se sabe de antes: el día de alta y el del último acceso
insert into public.metronomo_accesos (user_id, dia)
  select user_id, (alta at time zone 'Europe/Madrid')::date from public.metronomo_usuarios
  union select user_id, (ultimo_acceso at time zone 'Europe/Madrid')::date from public.metronomo_usuarios
on conflict do nothing;

-- Para la página /musica-comun/metricas/ (solo el administrador).
-- «Asiduo» = 4 días distintos o más en los 30 días que acaban en p_hasta. El autor no cuenta entre las cuentas.
create or replace function public.metricas_personas(p_desde date, p_hasta date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.es_admin_metronomo() then
    raise exception 'Solo el administrador puede ver las métricas' using errcode = '42501';
  end if;
  with
  personas as (
    select u.user_id, u.nombre,
           (u.alta at time zone 'Europe/Madrid')::date as alta,
           (u.ultimo_acceso at time zone 'Europe/Madrid')::date as ultimo,
           (select count(*) from metronomo_accesos a where a.user_id = u.user_id and a.dia between p_desde and p_hasta) as dias_rango,
           (select count(*) from metronomo_accesos a where a.user_id = u.user_id and a.dia between p_hasta - 29 and p_hasta) as dias30
    from metronomo_usuarios u where u.user_id not in (select user_id from metronomo_admins)
  ),
  dias_app as (
    select case when grouping(app) = 1 then '*' else app end as app, visitante, count(distinct dia) as dias
    from metricas_uso where dia between p_hasta - 29 and p_hasta and app <> 'prueba'
    group by grouping sets ((app, visitante), (visitante))
  ),
  navegadores as (
    select app, count(*) as usuarios,
           count(*) filter (where dias = 1) as d1, count(*) filter (where dias between 2 and 3) as d2,
           count(*) filter (where dias between 4 and 9) as d4, count(*) filter (where dias >= 10) as d10
    from dias_app group by app
  )
  select jsonb_build_object(
    'cuentas', (select jsonb_build_object(
        'total', count(*), 'entraron', count(*) filter (where dias_rango > 0),
        'nuevas', count(*) filter (where alta between p_desde and p_hasta),
        'asiduas', count(*) filter (where dias30 >= 4)) from personas),
    'lista', coalesce((select jsonb_agg(jsonb_build_object('nombre', nombre, 'dias', dias30, 'ultimo', ultimo, 'alta', alta)
        order by dias30 desc, ultimo desc, alta) from (select * from personas where dias30 > 0 order by dias30 desc, ultimo desc, alta limit 50) t), '[]'::jsonb),
    'navegadores', coalesce((select jsonb_agg(to_jsonb(n)) from navegadores n), '[]'::jsonb)
  ) into r;
  return r;
end $$;
revoke all on function public.metricas_personas(date, date) from public, anon;
grant execute on function public.metricas_personas(date, date) to authenticated;
