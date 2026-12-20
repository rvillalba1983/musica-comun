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
