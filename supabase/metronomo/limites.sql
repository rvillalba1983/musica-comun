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
