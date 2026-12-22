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
